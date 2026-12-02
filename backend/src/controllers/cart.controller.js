import { z } from 'zod';
import { AppError } from '../utils/AppError.js';
import { cartService } from '../services/cart.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function operationKey(req) {
  const key = req.get('idempotency-key');
  if (key !== undefined && !z.uuid().safeParse(key).success)
    throw new AppError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key must be a UUID');
  return key;
}

export const cartController = {
  getCart: asyncHandler(async (req, res) => res.json({ data: await cartService.getCart(req.user.id) })),
  addItem: asyncHandler(async (req, res) =>
    res.status(201).json({ data: await cartService.addItem(req.user.id, req.validated.body, operationKey(req)) })),
  updateItem: asyncHandler(async (req, res) =>
    res.json({ data: await cartService.updateItem(req.user.id, req.params.id, req.validated.body.quantity, operationKey(req), req.validated.body.expectedQuantity) })),
  removeItem: asyncHandler(async (req, res) =>
    res.json({ data: await cartService.removeItem(req.user.id, req.params.id, operationKey(req)) })),
  clear: asyncHandler(async (req, res) => res.json({ data: await cartService.clear(req.user.id, operationKey(req)) }))
};
