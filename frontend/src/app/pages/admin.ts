import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, poller, problem } from '../core/api';
import {
  DeadLetter, LedgerEntry, LedgerTotals, Offer, OrderStatus, OrderSummary, Restaurant, STATUS_TEXT, User,
} from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

type Tab = 'orders' | 'restaurants' | 'users' | 'offers' | 'payments' | 'messages';

@Component({
  selector: 'app-admin',
  imports: [DatePipe, FormsModule, RupeesPipe],
  template: `
    <section class="wrap page">
      <h1>Admin</h1>
      <div class="tabs">
        @for (t of tabs; track t.id) {
          <button [class.on]="tab() === t.id" [attr.aria-pressed]="tab() === t.id" (click)="show(t.id)">{{ t.label }}</button>
        }
      </div>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

      @switch (tab()) {
        @case ('orders') {
          <dl class="figures">
            <div><dt>In progress</dt><dd>{{ active() }}</dd></div>
            <div><dt>Delivered</dt><dd>{{ counts()['DELIVERED'] ?? 0 }}</dd></div>
            <div><dt>Cancelled</dt><dd>{{ counts()['CANCELLED'] ?? 0 }}</dd></div>
          </dl>
          <ul class="rows">
            @for (o of orders(); track o.id) {
              <li>
                <span><strong>{{ o.restaurantName }}</strong><small>{{ o.createdAt | date: 'd MMM, h:mm a' }}, {{ o.totalPaise | rupees }}</small></span>
                <span class="tag" [class.good]="o.status === 'DELIVERED'" [class.bad]="o.status === 'CANCELLED' || o.needsAttention">
                  {{ o.needsAttention ? 'Needs a partner' : text[o.status] }}</span>
                @if (o.status !== 'PICKED_UP' && o.status !== 'DELIVERED' && o.status !== 'CANCELLED') {
                  <button (click)="act('/orders/admin/' + o.id + '/cancel')">Cancel and refund</button>
                } @else { <span>{{ o.refundStatus === 'DONE' ? 'Refunded' : o.refundStatus === 'PENDING' ? 'Refund pending' : '' }}</span> }
              </li>
            } @empty { <li>No orders yet.</li> }
          </ul>
        }
        @case ('restaurants') {
          <ul class="rows">
            @for (r of restaurants(); track r.id) {
              <li><span><strong>{{ r.name }}</strong><small>{{ r.cuisine }}, {{ r.area }}</small></span>
                <span class="tag" [class.good]="r.approved">{{ r.approved ? 'Approved' : 'Waiting for approval' }}</span>
                <button [class.primary]="!r.approved" (click)="act('/restaurants/admin/' + r.id + '/approval', { approved: !r.approved })">
                  {{ r.approved ? 'Hide from customers' : 'Approve' }}</button></li>
            } @empty { <li>No restaurants have signed up yet.</li> }
          </ul>
        }
        @case ('users') {
          <ul class="rows">
            @for (u of users(); track u.id) {
              <li><span><strong>{{ u.name }}</strong><small>{{ u.email }}</small></span>
                <span class="tag" [class.bad]="!u.enabled">{{ u.enabled ? roles[u.role] : 'Disabled' }}</span>
                @if (u.role !== 'ADMIN') {
                  <button (click)="act('/users/' + u.id + '/enabled', { enabled: !u.enabled })">{{ u.enabled ? 'Disable' : 'Enable' }}</button>
                } @else { <span></span> }</li>
            }
          </ul>
        }
        @case ('offers') {
          <div class="columns">
            <ul class="rows">
              @for (o of offers(); track o.code) {
                <li><span><strong>{{ o.code }}</strong><small>{{ o.percent }}% off, up to {{ o.maxDiscountPaise | rupees }}, on {{ o.minItemsPaise | rupees }} or more{{ o.firstOrderOnly ? ', first order only' : '' }}</small></span>
                  <span class="tag" [class.good]="o.active">{{ o.active ? 'Active' : 'Stopped' }}</span>
                  <button (click)="saveOffer(o, !o.active)">{{ o.active ? 'Stop' : 'Start' }}</button></li>
              } @empty { <li>No offers yet.</li> }
            </ul>
            <form class="panel" ngNativeValidate (ngSubmit)="addOffer()">
              <h2>New offer</h2>
              <label>Code <input name="code" required pattern="[A-Za-z0-9]{3,20}" title="3 to 20 letters or numbers" [(ngModel)]="code"></label>
              <label>Percent off <input name="percent" type="number" required min="1" max="100" [(ngModel)]="percent"></label>
              <label>Largest discount in rupees <input name="max" type="number" required min="1" [(ngModel)]="most"></label>
              <label>Smallest food total in rupees <input name="min" type="number" required min="0" [(ngModel)]="least"></label>
              <label class="check"><input name="first" type="checkbox" [(ngModel)]="first"> First order only</label>
              <button class="primary">Add offer</button>
            </form>
          </div>
        }
        @case ('payments') {
          @if (totals(); as t) {
            <dl class="figures">
              <div><dt>Collected</dt><dd>{{ t.collectedPaise | rupees }}</dd></div>
              <div><dt>Refunded</dt><dd>{{ t.refundedPaise | rupees }}</dd></div>
              <div><dt>Ledger check, should be zero</dt><dd>{{ t.ledgerSumPaise | rupees }}</dd></div>
            </dl>
          }
          <ul class="rows">
            @for (e of ledger(); track e.id) {
              <li><span><strong>{{ e.account === 'PLATFORM' ? 'Platform' : 'Customer' }}</strong><small>Order {{ e.orderId.slice(0, 8) }}</small></span>
                <small>{{ e.createdAt | date: 'd MMM, h:mm a' }}</small><span>{{ e.amountPaise | rupees }}</span></li>
            } @empty { <li>No payments yet.</li> }
          </ul>
        }
        @case ('messages') {
          <p>Messages that failed four times. Fix the cause, then send one again.</p>
          <ul class="rows">
            @for (l of letters(); track l.id) {
              <li><span><strong>{{ l.type }}</strong><small>{{ l.queue }}, {{ l.receivedAt | date: 'd MMM, h:mm a' }}</small>
                <details><summary>Show message</summary><pre>{{ l.body }}</pre></details></span>
                @if (l.replayedAt) { <span class="tag good">Sent again</span> }
                @else { <button (click)="act('/notifications/dead-letters/' + l.id + '/replay')">Send again</button> }</li>
            } @empty { <li>No failed messages.</li> }
          </ul>
        }
      }
    </section>
  `,
})
export class Admin {
  private readonly api = inject(Api);
  protected readonly text = STATUS_TEXT;
  protected readonly roles = { CUSTOMER: 'Customer', RESTAURANT: 'Restaurant', PARTNER: 'Delivery partner', ADMIN: 'Admin' };
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'orders', label: 'Orders' }, { id: 'restaurants', label: 'Restaurants' }, { id: 'users', label: 'Users' },
    { id: 'offers', label: 'Offers' }, { id: 'payments', label: 'Payments' }, { id: 'messages', label: 'Failed messages' },
  ];
  protected readonly tab = signal<Tab>('orders');
  protected readonly error = signal('');
  protected readonly orders = signal<OrderSummary[]>([]);
  protected readonly counts = signal<Partial<Record<OrderStatus, number>>>({});
  protected readonly restaurants = signal<Restaurant[]>([]);
  protected readonly users = signal<User[]>([]);
  protected readonly ledger = signal<LedgerEntry[]>([]);
  protected readonly totals = signal<LedgerTotals | null>(null);
  protected readonly offers = signal<Offer[]>([]);
  protected readonly code = signal('');
  protected readonly percent = signal(20);
  protected readonly most = signal(100);
  protected readonly least = signal(200);
  protected readonly first = signal(false);
  protected readonly letters = signal<DeadLetter[]>([]);
  protected readonly active = computed(() => {
    const c = this.counts();
    return (c.CREATED ?? 0) + (c.PAID ?? 0) + (c.ACCEPTED ?? 0) + (c.READY ?? 0) + (c.PICKED_UP ?? 0);
  });

  constructor() {
    poller()(() => this.load(), 5);
  }

  protected show(tab: Tab) {
    this.tab.set(tab);
    this.error.set('');
    void this.load();
  }

  private async load() {
    try {
      switch (this.tab()) {
        case 'orders': {
          const [orders, counts] = await Promise.all([
            this.api.get<OrderSummary[]>('/orders/admin/latest'),
            this.api.get<{ status: OrderStatus; total: number }[]>('/orders/admin/counts'),
          ]);
          this.orders.set(orders);
          this.counts.set(Object.fromEntries(counts.map((c) => [c.status, c.total])));
          break;
        }
        case 'restaurants': this.restaurants.set(await this.api.get<Restaurant[]>('/restaurants/admin/all')); break;
        case 'users': this.users.set(await this.api.get<User[]>('/users')); break;
        case 'offers': this.offers.set(await this.api.get<Offer[]>('/orders/admin/offers')); break;
        case 'payments': {
          const [ledger, totals] = await Promise.all([
            this.api.get<LedgerEntry[]>('/payments/ledger'), this.api.get<LedgerTotals>('/payments/totals'),
          ]);
          this.ledger.set(ledger);
          this.totals.set(totals);
          break;
        }
        case 'messages': this.letters.set(await this.api.get<DeadLetter[]>('/notifications/dead-letters')); break;
      }
    } catch (e) {
      this.error.set(problem(e));
    }
  }

  protected saveOffer(offer: Offer, active: boolean) {
    return this.act('/orders/admin/offers', { ...offer, active });
  }

  protected async addOffer() {
    await this.saveOffer({
      code: this.code().trim().toUpperCase(), percent: this.percent(), maxDiscountPaise: Math.round(this.most() * 100),
      minItemsPaise: Math.round(this.least() * 100), firstOrderOnly: this.first(), active: true,
    }, true);
    if (!this.error()) this.code.set('');
  }

  protected async act(path: string, body: unknown = {}) {
    this.error.set('');
    try {
      await this.api.post(path, body);
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
  }
}
