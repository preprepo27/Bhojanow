import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { problem } from '../core/api';
import { Cart } from '../core/cart';
import { Role } from '../core/models';
import { HOME, Session } from '../core/session';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <section class="auth">
      <form class="panel" ngNativeValidate (ngSubmit)="submit()">
        <div>
          <h1>{{ joining() ? 'Create your account' : 'Log in' }}</h1>
          @if (cart.count()) { <p class="dim">Log in or sign up to place your order from {{ cart.restaurant()?.name }}. Your cart is saved.</p> }
        </div>
        @if (joining()) {
          <label>Name <input name="name" autocomplete="name" required maxlength="80" [(ngModel)]="name"></label>
          @if (!cart.count()) {
            <label>I want to
              <select name="role" [(ngModel)]="role">
                <option value="CUSTOMER">Order food</option>
                <option value="RESTAURANT">Run a restaurant</option>
                <option value="PARTNER">Deliver orders</option>
              </select>
            </label>
          }
        }
        <label>Email <input name="email" type="email" autocomplete="email" required [(ngModel)]="email"></label>
        <label>Password
          <input name="password" [type]="visible() ? 'text' : 'password'" required maxlength="72" [attr.minlength]="joining() ? 10 : null"
            [attr.autocomplete]="joining() ? 'new-password' : 'current-password'" [(ngModel)]="password">
          @if (joining()) { <small>At least 10 characters</small> }
        </label>
        <label class="check"><input name="visible" type="checkbox" [(ngModel)]="visible"> Show password</label>
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
        <button class="primary" [disabled]="busy()">{{ joining() ? 'Create account' : 'Log in' }}</button>
        <p class="dim">{{ joining() ? 'Already have an account?' : 'New to Bhojanow?' }}
          <button type="button" class="link" (click)="swap()">{{ joining() ? 'Log in' : 'Create an account' }}</button></p>
      </form>
    </section>
  `,
})
export class Login {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  protected readonly cart = inject(Cart);

  /** Someone with a full cart who has never logged in here is most likely new. */
  protected readonly joining = signal(this.cart.count() > 0 && !this.session.knownHere());
  protected readonly visible = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly name = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly role = signal<Role>('CUSTOMER');

  protected swap() {
    this.joining.update((v) => !v);
    this.error.set('');
  }

  protected async submit() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.joining()) {
        await this.session.register(this.name(), this.email(), this.password(), this.cart.count() ? 'CUSTOMER' : this.role());
      } else {
        await this.session.login(this.email(), this.password());
      }
      const role = this.session.role() ?? 'CUSTOMER';
      await this.router.navigateByUrl(role === 'CUSTOMER' && this.cart.count() ? '/checkout' : HOME[role]);
    } catch (e) {
      this.error.set(problem(e));
    } finally {
      this.busy.set(false);
    }
  }
}
