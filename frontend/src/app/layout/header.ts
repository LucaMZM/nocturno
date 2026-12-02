import { Component, inject, input, output } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { LocationSelectorComponent } from '../shared/components/location-selector';
import { AuthStore } from '../features/auth/store/auth.store';
import { CartStore } from '../features/cart/store/cart.store';
import { FavoritesStore } from '../features/favorites/store/favorites.store';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, LocationSelectorComponent],
  styles: [`.header-user-name{display:inline-block;max-width:8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle}`],
  template: `
    <header class="site-header">
      <div class="header-inner page-width">
        <a class="wordmark" routerLink="/" aria-label="Nocturno, ir a descubrir"
          >NOCTURNO<span>.</span></a
        >
        <nav class="primary-nav" aria-label="Navegación principal">
          <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }"
            >Descubrir</a
          >
          <button type="button" class="header-action" aria-haspopup="dialog" (click)="chatRequested.emit()">Yomogan</button>
          <a routerLink="/favorites" routerLinkActive="active">Favoritos</a>
          <a routerLink="/cart" routerLinkActive="active" class="cart-nav"
            [attr.aria-label]="'Carrito, ' + cart.itemCount() + ' entradas'">
            <span aria-hidden="true">🛒</span> Carrito
            <span class="cart-count" aria-hidden="true">{{ cart.itemCount() }}</span>
          </a><span class="sr-only" role="status" aria-live="polite">{{ cart.itemCount() }} entradas en tu carrito</span>
        </nav>
        <div class="header-right">
          <app-location-selector
            [municipality]="municipality()"
            [municipalities]="municipalities()"
            (changed)="locationChanged.emit($event)"
          />
          @if (auth.user(); as user) {
            @if (user.role === 'ADMIN' || user.role === 'PROMOTER') {
              <a class="header-action" routerLink="/dashboard">Gestión</a>
            }
            <a class="header-action" routerLink="/account" [attr.aria-label]="user.displayName + ' — Mi cuenta'"> <span class="header-user-name">{{ user.displayName }}</span></a>
            <button class="header-action" type="button" (click)="logout()">Salir</button>
          } @else if (auth.initialized()) {
            <a class="header-action" routerLink="/auth/login">Entrar</a>
          }
        </div>
      </div>
    </header>
  `,
})
export class HeaderComponent {
  readonly auth = inject(AuthStore);
  readonly cart = inject(CartStore);
  private readonly favorites = inject(FavoritesStore);
  private readonly router = inject(Router);
  readonly municipality = input.required<string>();
  readonly municipalities = input.required<string[]>();
  readonly locationChanged = output<string>();
  readonly chatRequested = output<void>();

  async logout() {
    try { await this.auth.logout(); }
    finally { this.favorites.reset(); await this.router.navigateByUrl('/'); }
  }
}
