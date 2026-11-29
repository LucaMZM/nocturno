import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { Cart } from '../../../core/models/commerce.model';
import { toApiProblem } from '../../../shared/utils/api-error';
import { CartApiService } from '../services/cart-api.service';

interface CartState {
  cart: Cart | null;
  loading: boolean;
  pending: boolean;
  error: string | null;
  message: string | null;
}
const initialState: CartState = { cart: null, loading: false, pending: false, error: null, message: null };

export const CartStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ cart }) => ({ itemCount: computed(() => cart()?.items.reduce(
    (sum, item) => sum + item.quantity, 0) ?? 0),
    canCheckout: computed(() => !!cart()?.items.length && cart()!.items.every(item => item.purchasable))
  })),
  withMethods((store, api = inject(CartApiService)) => {
    let version = 0;
    let retry: { intent: string; key: string } | null = null;
    async function change(intent: string, operation: (key: string) => Promise<{ data: Cart }>,
      successMessage: string, preview?: Cart) {
      if (store.pending()) return false;
      const previous = store.cart();
      const key = retry?.intent === intent ? retry.key : crypto.randomUUID();
      retry = null;
      const requestVersion = ++version;
      patchState(store, { cart: preview ?? previous, loading: false, pending: true, error: null, message: null });
      try {
        const response = await operation(key);
        if (requestVersion !== version) return false;
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('nocturno_checkout_key');
          sessionStorage.removeItem('nocturno_checkout_user');
        }
        patchState(store, { cart: response.data, pending: false, message: successMessage ?? null });
        return true;
      } catch (error) {
        if (requestVersion !== version) return false;
        if (error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500))
          retry = { intent, key };
        const problem = toApiProblem(error, 'No hemos podido actualizar el carrito.');
        let restored = previous;
        const stale = ['CART_CHANGED', 'CART_ITEM_NOT_FOUND'].includes(problem.code);
        if (stale) {
          try { restored = (await api.getCart()).data; } catch { /* Permitir recarga manual. */ }
          if (requestVersion !== version) return false;
        }
        patchState(store, { cart: restored, pending: false, error: stale
          ? 'Tu selección cambió en otra sesión. Revisa el carrito antes de continuar.' : problem.message });
        return false;
      }
    }
    return {
      async load(force = false) {
        if (store.loading() || store.pending() || (!force && store.cart())) return;
        const requestVersion = version;
        patchState(store, { loading: true, error: null });
        try { const response = await api.getCart();
          if (requestVersion === version) patchState(store, { cart: response.data, loading: false }); }
        catch (error) { if (requestVersion === version) patchState(store, { loading: false,
          error: toApiProblem(error, 'No hemos podido cargar el carrito.').message }); }
      },
      addItem: (ticketTypeId: string, quantity = 1) =>
        change(`add:${ticketTypeId}:${quantity}`, key => api.addItem(ticketTypeId, quantity, key), 'Entrada añadida al carrito.'),
      updateItem(itemId: string, quantity: number) {
        const cart = store.cart();
        const item = cart?.items.find(row => row.id === itemId);
        if (!cart || !item) return Promise.resolve(false);
        const preview = { ...cart, items: cart.items.map(row => row.id === itemId ? { ...row, quantity } : row),
          totalCents: cart.totalCents + (quantity - item.quantity) * item.unitPriceCents };
        return change(`set:${itemId}:${item.quantity}:${quantity}`,
          key => api.updateItem(itemId, quantity, item.quantity, key), 'Cantidad actualizada.', preview);
      },
      removeItem: (itemId: string) => change('remove:' + itemId, key => api.removeItem(itemId, key), 'Entrada retirada del carrito.'),
      clear: () => change('clear', key => api.clear(key), 'Carrito vaciado.'),
      clearMessage() { patchState(store, { message: null, error: null }); },
      reset(preserveCheckoutKey = false) {
        version++;
        retry = null;
        if (!preserveCheckoutKey && typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem('nocturno_checkout_key');
          sessionStorage.removeItem('nocturno_checkout_user');
        }
        patchState(store, initialState);
      }
    };
  })
);
