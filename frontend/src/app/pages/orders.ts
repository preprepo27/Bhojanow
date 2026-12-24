import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, poller, problem } from '../core/api';
import { OrderSummary, STATUS_TEXT } from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-orders',
  imports: [DatePipe, RouterLink, RupeesPipe],
  template: `
    <section class="wrap page">
      <h1>My orders</h1>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <ul class="rows">
        @for (o of orders(); track o.id) {
          <li><a [routerLink]="['/orders', o.id]">
            <span><strong>{{ o.restaurantName }}</strong><small>{{ o.createdAt | date: 'd MMM, h:mm a' }}</small></span>
            <span class="tag" [class.good]="o.status === 'DELIVERED'" [class.bad]="o.status === 'CANCELLED'">{{ o.stars ? 'You gave ' + o.stars + ' ★' : o.status === 'DELIVERED' ? 'Rate your food' : text[o.status] }}</span>
            <span>{{ o.totalPaise | rupees }}</span>
          </a></li>
        }
      </ul>
      @if (loaded() && !orders().length && !error()) {
        <div class="empty big"><img src="food/meals.svg" alt="" width="150" height="150"><h2>No orders yet</h2>
          <a class="button primary" routerLink="/">Find something to eat</a></div>
      }
    </section>
  `,
})
export class OrdersPage {
  private readonly api = inject(Api);
  protected readonly text = STATUS_TEXT;
  protected readonly orders = signal<OrderSummary[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');

  constructor() {
    poller()(async () => {
      try {
        this.orders.set(await this.api.get<OrderSummary[]>('/orders'));
        this.error.set('');
      } catch (e) {
        this.error.set(problem(e));
      }
      this.loaded.set(true);
    }, 5);
  }
}
