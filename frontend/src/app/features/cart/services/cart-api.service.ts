import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ApiResponse } from '../../../core/models/api.model';
import { Cart } from '../../../core/models/commerce.model';

@Injectable({ providedIn: 'root' })
export class CartApiService {
  private readonly http = inject(HttpClient);
  private readonly root = `${environment.apiUrl}/cart`;

  getCart(): Promise<ApiResponse<Cart>> {
    return firstValueFrom(this.http.get<ApiResponse<Cart>>(this.root));
  }
  addItem(ticketTypeId: string, quantity: number, key: string): Promise<ApiResponse<Cart>> {
    return firstValueFrom(this.http.post<ApiResponse<Cart>>(`${this.root}/items`, { ticketTypeId, quantity }, { headers: { 'Idempotency-Key': key } }));
  }
  updateItem(itemId: string, quantity: number, expectedQuantity: number, key: string): Promise<ApiResponse<Cart>> {
    return firstValueFrom(this.http.patch<ApiResponse<Cart>>(`${this.root}/items/${encodeURIComponent(itemId)}`, { quantity, expectedQuantity }, { headers: { 'Idempotency-Key': key } }));
  }
  removeItem(itemId: string, key: string): Promise<ApiResponse<Cart>> {
    return firstValueFrom(this.http.delete<ApiResponse<Cart>>(`${this.root}/items/${encodeURIComponent(itemId)}`, { headers: { 'Idempotency-Key': key } }));
  }
  clear(key: string): Promise<ApiResponse<Cart>> {
    return firstValueFrom(this.http.delete<ApiResponse<Cart>>(`${this.root}/items`, { headers: { 'Idempotency-Key': key } }));
  }
}
