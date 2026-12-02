import { getPool } from '../config/db.js';
import { cartRepository } from '../repositories/cart.repository.js';
import { AppError } from '../utils/AppError.js';

function validateSelection(ticket, quantity) {
  if (!ticket || !ticket.active || !ticket.event_active || ticket.event_deleted_at ||
      ticket.event_status !== 'PUBLISHED' ||
      new Date(ticket.event_ends_at) <= new Date())
    throw new AppError(404, 'TICKET_TYPE_NOT_FOUND', 'Ticket type is not available');
  if (ticket.sales_start && new Date(ticket.sales_start) > new Date())
    throw new AppError(409, 'SALES_NOT_STARTED', 'Ticket sales have not started');
  if (ticket.sales_end && new Date(ticket.sales_end) <= new Date())
    throw new AppError(409, 'SALES_ENDED', 'Ticket sales have ended');
  if (ticket.max_per_user && quantity > ticket.max_per_user)
    throw new AppError(409, 'TICKET_LIMIT', 'Quantity exceeds the per-user limit');
  if (quantity > ticket.quantity - ticket.sold - ticket.reserved)
    throw new AppError(409, 'OUT_OF_STOCK', 'Not enough tickets remain');
}

async function mutate(userId, key, intent, apply) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const cartId = await cartRepository.ensureCart(userId, client);
    await cartRepository.lockCart(client, cartId);
    const claim = key ? await cartRepository.claimOperation(client, cartId, key, intent) : 'new';
    if (claim === 'conflict')
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Key already used for another cart operation');
    if (claim === 'new') await apply(client, cartId);
    const cart = await readCart(cartId, client);
    await client.query('COMMIT');
    return cart;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

async function saveQuantity(client, cartId, ticketTypeId, quantity) {
  if (quantity > 10) throw new AppError(409, 'TICKET_LIMIT', 'Maximum 10 tickets per type');
  const ticket = await cartRepository.getTicketForCart(client, ticketTypeId);
  validateSelection(ticket, quantity);
  await cartRepository.setQuantity(client, cartId, ticketTypeId, quantity);
}

async function readCart(cartId, client) {
  const items = (await cartRepository.listItems(cartId, client)).map(item => {
    let unavailableReason = null;
    try {
      validateSelection({ active: item.active, event_active: item.eventActive,
        event_deleted_at: item.eventDeletedAt, event_status: item.eventStatus,
        event_ends_at: item.eventEndsAt, sales_start: item.salesStart, sales_end: item.salesEnd,
        max_per_user: item.maxPerUser, quantity: item.available, sold: 0, reserved: 0 }, item.quantity);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      unavailableReason = error.code;
    }
    return { ...item, purchasable: unavailableReason === null, unavailableReason };
  });
  return {
    id: cartId,
    items,
    totalCents: items.reduce((sum, item) => sum + item.unitPriceCents * item.quantity, 0)
  };
}

export const cartService = {
  async getCart(userId) {
    return readCart(await cartRepository.ensureCart(userId));
  },
  addItem(userId, { ticketTypeId, quantity }, key) {
    return mutate(userId, key, ['add', ticketTypeId, quantity], async (client, cartId) => {
      const current = await cartRepository.getItemByTicketType(client, cartId, ticketTypeId);
      await saveQuantity(client, cartId, ticketTypeId, (current?.quantity ?? 0) + quantity);
    });
  },
  updateItem(userId, itemId, quantity, key, expectedQuantity) {
    return mutate(userId, key, ['set', itemId, quantity, expectedQuantity], async (client, cartId) => {
      const item = await cartRepository.getItem(client, cartId, itemId);
      if (!item) throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
      if (expectedQuantity !== undefined && item.quantity !== expectedQuantity)
        throw new AppError(409, 'CART_CHANGED', 'Cart quantity has changed');
      await saveQuantity(client, cartId, item.ticket_type_id, quantity);
    });
  },
  removeItem(userId, itemId, key) {
    return mutate(userId, key, ['remove', itemId], async (client, cartId) => {
      if (!await cartRepository.removeItem(cartId, itemId, client))
        throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found');
    });
  },
  clear(userId, key) {
    return mutate(userId, key, ['clear'], (client, cartId) => cartRepository.clear(cartId, client));
  }
};
