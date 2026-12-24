import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, problem } from '../core/api';
import { Cart, CartLine } from '../core/cart';
import { NewOrder, OrderDetail } from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

const DELIVERY_FEE_PAISE = 3000; // For display. The order service decides the real fee.

@Component({
  selector: 'app-checkout',
  imports: [FormsModule, RouterLink, RupeesPipe],
  template: `
    <section class="wrap page">
      @if (cart.restaurant(); as r) {
        <h1>Your order from {{ r.name }}</h1>
        <div class="columns">
          <div>
            <ul class="menu">
              @for (line of cart.lines(); track line.item.id) {
                <li>
                  <h2>{{ line.item.name }}</h2>
                  <strong>{{ line.item.pricePaise * line.quantity | rupees }}</strong>
                  <span class="stepper">
                    <button type="button" (click)="change(line, -1)" [attr.aria-label]="'One less ' + line.item.name">−</button>
                    <b>{{ line.quantity }}</b>
                    <button type="button" (click)="change(line, 1)" [attr.aria-label]="'One more ' + line.item.name">+</button>
                  </span>
                </li>
              }
            </ul>
            <p><a [routerLink]="['/restaurants', r.id]">Add more from {{ r.name }}</a></p>
          </div>
          <form class="card" ngNativeValidate (ngSubmit)="place()">
            <label>Deliver to
              <textarea name="address" rows="3" required maxlength="300" autocomplete="street-address" [(ngModel)]="address"></textarea>
            </label>
            <label>Pay with
              <select name="method" [(ngModel)]="method">
                <option value="UPI">UPI (simulated)</option>
                <option value="CARD">Card (simulated)</option>
                <option value="TEST_DECLINE">Test a declined payment</option>
              </select>
            </label>
            <dl>
              <div><dt>Food</dt><dd>{{ cart.itemsPaise() | rupees }}</dd></div>
              <div><dt>Delivery</dt><dd>{{ fee | rupees }}</dd></div>
              <div class="sum"><dt>Total</dt><dd>{{ cart.itemsPaise() + fee | rupees }}</dd></div>
            </dl>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button class="primary" [disabled]="busy() || !address().trim()">{{ busy() ? 'Placing your order' : 'Place order' }}</button>
            <small>No real money moves in this project.</small>
          </form>
        </div>
      } @else {
        <h1>Your cart is empty</h1>
        <p><a routerLink="/">Choose a restaurant</a></p>
      }
    </section>
  `,
})
export class Checkout {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly cart = inject(Cart);
  protected readonly fee = DELIVERY_FEE_PAISE;
  protected readonly address = signal('');
  protected readonly method = signal('UPI');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private attempt = { key: '', body: '' };

  protected change(line: CartLine, by: number) {
    this.cart.change(this.cart.restaurant()!, line.item, by);
  }

  protected async place() {
    const restaurant = this.cart.restaurant();
    if (!restaurant || this.busy()) return;
    const order: NewOrder = {
      restaurantId: restaurant.id,
      address: this.address().trim(),
      paymentMethod: this.method(),
      items: this.cart.lines().map((l) => ({ itemId: l.item.id, quantity: l.quantity })),
    };
    // If the answer was lost and the customer tries again unchanged, the same key finds the first order.
    const body = JSON.stringify(order);
    if (this.attempt.body !== body) this.attempt = { key: randomKey(), body };
    this.busy.set(true);
    this.error.set('');
    try {
      const placed = await this.api.post<OrderDetail>('/orders', order, { 'Idempotency-Key': this.attempt.key });
      this.cart.clear();
      await this.router.navigate(['/orders', placed.order.id]);
    } catch (e) {
      this.error.set(problem(e));
    } finally {
      this.busy.set(false);
    }
  }
}

function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}
