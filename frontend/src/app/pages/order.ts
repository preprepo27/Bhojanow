import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Api, poller, problem } from '../core/api';
import { OrderDetail, OrderStatus, STATUS_TEXT } from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'CREATED', label: 'Ordered' },
  { status: 'PAID', label: 'Paid' },
  { status: 'ACCEPTED', label: 'Cooking' },
  { status: 'READY', label: 'Ready' },
  { status: 'PICKED_UP', label: 'On the way' },
  { status: 'DELIVERED', label: 'Delivered' },
];

@Component({
  selector: 'app-order',
  imports: [DatePipe, RupeesPipe],
  template: `
    @if (detail(); as d) {
      <section class="hero small"><div class="wrap">
        <h1 aria-live="polite">{{ text[d.order.status] }}</h1>
        <p>{{ d.order.restaurantName }}{{ d.order.partnerName ? ', delivered by ' + d.order.partnerName : '' }}</p>
      </div></section>
      <section class="wrap page">
        @if (d.order.status === 'CANCELLED') {
          <div class="notice">
            <p>{{ d.order.cancelReason }}.
              @switch (d.order.refundStatus) {
                @case ('PENDING') { Your refund is on its way. }
                @case ('DONE') { {{ d.order.totalPaise | rupees }} has been refunded. }
                @default { You were not charged. }
              }
            </p>
          </div>
        } @else {
          <ol class="track">
            @for (s of steps(); track s.status) {
              <li [class.done]="s.at"><b>{{ s.label }}</b><small>{{ s.at | date: 'h:mm a' }}</small></li>
            }
          </ol>
        }
        <div class="columns">
          <ul class="menu">
            @for (i of d.items; track $index) {
              <li><h2>{{ i.quantity }} × {{ i.name }}</h2><strong>{{ i.quantity * i.pricePaise | rupees }}</strong></li>
            }
          </ul>
          <div class="card">
            <dl>
              <div><dt>Food</dt><dd>{{ d.order.itemsPaise | rupees }}</dd></div>
              <div><dt>Delivery</dt><dd>{{ d.order.deliveryFeePaise | rupees }}</dd></div>
              <div class="sum"><dt>Total</dt><dd>{{ d.order.totalPaise | rupees }}</dd></div>
            </dl>
            <p>{{ d.order.address }}</p>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            @if (d.order.status === 'CREATED' || d.order.status === 'PAID') {
              <button (click)="cancel()">Cancel order</button>
            }
          </div>
        </div>
      </section>
    } @else if (error()) { <p class="wrap page error" role="alert">{{ error() }}</p> }
  `,
})
export class OrderPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  private readonly poll = poller();
  protected readonly text = STATUS_TEXT;
  protected readonly detail = signal<OrderDetail | null>(null);
  protected readonly error = signal('');
  protected readonly steps = computed(() =>
    STEPS.map((s) => ({ ...s, at: this.detail()?.history.find((h) => h.status === s.status)?.at ?? null })));

  ngOnInit() {
    this.poll(() => this.load());
  }

  private async load() {
    try {
      this.detail.set(await this.api.get<OrderDetail>('/orders/' + this.id()));
    } catch (e) {
      if (!this.detail()) this.error.set(problem(e));
    }
  }

  protected async cancel() {
    this.error.set('');
    try {
      await this.api.post('/orders/' + this.id() + '/cancel');
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
  }
}
