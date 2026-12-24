import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, poller, problem } from '../core/api';
import { Ticket } from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-kitchen',
  imports: [DatePipe, RouterLink, RupeesPipe],
  template: `
    <section class="wrap page">
      <h1>Kitchen orders</h1>
      <p>New orders appear by themselves. Answer within 5 minutes, or the customer is refunded.</p>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <div class="board">
        @for (column of board(); track column.status) {
          <section>
            <h2>{{ column.title }} <b>{{ column.tickets.length }}</b></h2>
            @for (t of column.tickets; track t.orderId) {
              <article class="ticket">
                <h3>{{ t.items }}</h3>
                <p>{{ t.totalPaise | rupees }}, {{ t.createdAt | date: 'h:mm a' }}</p>
                @if (t.status === 'NEW') {
                  <button class="primary" [disabled]="busy()" (click)="act(t, 'accept')">Accept</button>
                  <button [disabled]="busy()" (click)="act(t, 'reject')">Reject</button>
                } @else if (t.status === 'ACCEPTED') {
                  <button class="primary" [disabled]="busy()" (click)="act(t, 'ready')">Food is ready</button>
                }
              </article>
            } @empty { <p class="empty">{{ column.empty }}</p> }
          </section>
        }
      </div>
      <h2>Rejected and cancelled</h2>
      <ul class="rows">
        @for (t of closed(); track t.orderId) {
          <li><span><strong>{{ t.items }}</strong><small>{{ t.createdAt | date: 'd MMM, h:mm a' }}</small></span>
            <span class="tag bad">{{ t.status === 'REJECTED' ? 'Rejected' : 'Cancelled' }}</span><span>{{ t.totalPaise | rupees }}</span></li>
        } @empty { <li>None so far.</li> }
      </ul>
      <p><a routerLink="/menu">Edit your menu or opening status</a></p>
    </section>
  `,
})
export class Kitchen {
  private readonly api = inject(Api);
  private readonly tickets = signal<Ticket[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly board = computed(() => [
    { status: 'NEW', title: 'New', empty: 'Waiting for orders.' },
    { status: 'ACCEPTED', title: 'Cooking', empty: 'Nothing on the stove.' },
    { status: 'READY', title: 'Ready', empty: 'No food waiting.' },
  ].map((c) => ({ ...c, tickets: this.tickets().filter((t) => t.status === c.status).slice(0, 20) })));
  protected readonly closed = computed(() =>
    this.tickets().filter((t) => t.status === 'REJECTED' || t.status === 'CANCELLED').slice(0, 10));

  constructor() {
    poller()(() => this.load());
  }

  private async load() {
    try {
      this.tickets.set(await this.api.get<Ticket[]>('/restaurants/mine/orders'));
    } catch (e) {
      this.error.set(problem(e));
    }
  }

  protected async act(ticket: Ticket, action: 'accept' | 'reject' | 'ready') {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.post('/restaurants/mine/orders/' + ticket.orderId + '/' + action);
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
    this.busy.set(false);
  }
}
