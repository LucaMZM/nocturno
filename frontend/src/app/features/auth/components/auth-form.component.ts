import { Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
  selector: 'app-auth-form',
  imports: [ReactiveFormsModule],
  styles: [`
    .password-field { display: grid; gap: 8px; }
    .password-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
    .password-row button { padding-inline: 12px; color: inherit; background: transparent; border: 1px solid currentColor; border-radius: 4px; cursor: pointer; }
  `],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      @if (register()) { <label>Nombre
        <input autocomplete="name" formControlName="displayName" maxlength="120" />
      </label> }
      <label>Correo electrónico
        <input type="email" autocomplete="email" formControlName="email" required />
      </label>
      <div class="password-field">
        <label for="auth-password">Contraseña</label>
        @if (register()) { <small id="password-hint">Al menos 4 caracteres.</small> }
        <div class="password-row">
          <input id="auth-password" [type]="showPassword() ? 'text' : 'password'"
            [attr.autocomplete]="register() ? 'new-password' : 'current-password'"
            [attr.aria-describedby]="register() ? 'password-hint' : null"
            formControlName="password" [minlength]="register() ? 4 : 1" maxlength="128" required />
          <button type="button" aria-controls="auth-password"
            [attr.aria-label]="showPassword() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
            (click)="showPassword.set(!showPassword())">{{ showPassword() ? 'Ocultar' : 'Mostrar' }}</button>
        </div>
      </div>
      @if (register()) {
        <div class="password-field">
          <label for="auth-confirm">Repite tu contraseña</label>
          <div class="password-row">
            <input id="auth-confirm" [type]="showConfirmation() ? 'text' : 'password'"
              autocomplete="new-password" formControlName="confirmation" maxlength="128" required
              [attr.aria-invalid]="mismatch() && form.controls.confirmation.touched"
              [attr.aria-describedby]="mismatch() && form.controls.confirmation.touched ? 'confirm-error' : null" />
            <button type="button" aria-controls="auth-confirm"
              [attr.aria-label]="showConfirmation() ? 'Ocultar confirmación' : 'Mostrar confirmación'"
              (click)="showConfirmation.set(!showConfirmation())">{{ showConfirmation() ? 'Ocultar' : 'Mostrar' }}</button>
          </div>
        </div>
      }
      @if (register() && mismatch() && form.controls.confirmation.touched) {
        <p class="inline-alert" id="confirm-error" role="alert">Las contraseñas no coinciden.</p>
      } @else if (invalid()) {
        <p class="inline-alert" role="alert">{{ register() ? 'Revisa el nombre, el correo y los dos campos de contraseña.' : 'Revisa el correo y la contraseña.' }}</p>
      }
      @if (error()) { <p class="inline-alert" role="alert">{{ error() }}</p> }
      <button class="button-primary" type="submit" [disabled]="loading()">
        {{ loading() ? 'Un momento…' : register() ? 'Crear cuenta' : 'Entrar' }} <span>↗</span>
      </button>
    </form>
  `,
})
export class AuthFormComponent {
  readonly register = input(false);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly submitted = output<{ email: string; password: string; displayName: string }>();
  readonly showPassword = signal(false);
  readonly showConfirmation = signal(false);
  readonly form = inject(FormBuilder).nonNullable.group({
    displayName: ['', Validators.maxLength(120)],
    confirmation: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });
  mismatch() {
    return this.form.controls.password.value !== this.form.controls.confirmation.value;
  }
  invalid() {
    return this.form.touched && (this.form.invalid || (this.register() &&
      (!this.form.controls.displayName.value.trim() || this.mismatch())));
  }
  submit() {
    if (this.loading()) return;
    this.form.markAllAsTouched();
    if (this.invalid()) return;
    const { email, password, displayName } = this.form.getRawValue();
    this.submitted.emit({ email, password, displayName: displayName.trim() });
  }
}
