import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, poller, problem } from '../core/api';
import { Cart } from '../core/cart';
import { Menu, OrderDetail, OrderStatus, STATUS_TEXT } from '../core/models';
import { picture } from '../core/picture';
import { RupeesPipe } from '../core/rupees.pipe';
import { Toast } from '../core/toast';

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'CREATED', label: 'Ordered' },
  { status: 'PAID', label: 'Paid' },
  { status: 'ACCEPTED', label: 'Cooking' },
  { status: 'READY', label: 'Ready' },
  { status: 'PICKED_UP', label: 'On the way' },
  { status: 'DELIVERED', label: 'Delivered' },
];

const SENTENCE: Record<OrderStatus, string> = {
  CREATED: 'Confirming your payment. This usually takes a moment.',
  PAID: 'Payment received. The restaurant has 5 minutes to accept, or you get a full refund.',
  ACCEPTED: 'The kitchen is cooking your food.',
  READY: 'Your food is packed and waiting for the delivery partner.',
  PICKED_UP: 'Your food has left the restaurant.',
  DELIVERED: 'Enjoy your meal.',
  CANCELLED: '',
};

@Component({
  selector: 'app-order',
  imports: [DatePipe, FormsModule, RupeesPipe],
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
          <p class="now">{{ sentence[d.order.status] }}
            @if (d.order.status !== 'DELIVERED') { <small>Expected by about {{ arrival() | date: 'h:mm a' }}</small> }</p>
          <div class="road" aria-hidden="true"><i [style.width.%]="progress() + (d.order.status === 'DELIVERED' ? 16.6 : 8)"></i><img src="rider.svg" alt="" [style.left.%]="progress()"></div>
          <ol class="track">
            @for (s of steps(); track s.status) {
              <li [class.done]="s.at"><b>{{ s.label }}</b><small>{{ s.at | date: 'h:mm a' }}</small></li>
            }
          </ol>
        }
        @if (d.order.status === 'DELIVERED') {
          @if (d.order.stars) { <p class="notice">You rated this order {{ d.order.stars }} ★. Thank you!</p> }
          @else {
            <form class="card rate" ngNativeValidate (ngSubmit)="rate()">
              <h2>How was your food?</h2>
              <div class="star-row" role="radiogroup" aria-label="Your rating">
                @for (n of [1, 2, 3, 4, 5]; track n) {
                  <button type="button" role="radio" [class.on]="n <= stars()" [attr.aria-checked]="n === stars()"
                    [attr.aria-label]="n + (n === 1 ? ' star' : ' stars')" (click)="stars.set(n)">★</button>
                }
              </div>
              @if (stars()) {
                <label>Tell others about it (optional)<input name="comment" maxlength="500" [(ngModel)]="comment"></label>
                <button class="primary" [disabled]="busy()">Send rating</button>
                <small>Your first name appears with your review.</small>
              }
            </form>
          }
        }
        <div class="columns">
          <ul class="menu">
            @for (i of d.items; track $index) {
              <li><img [src]="picture(i.name)" alt="" width="64" height="64"><h2>{{ i.quantity }} × {{ i.name }}</h2><strong>{{ i.quantity * i.pricePaise | rupees }}</strong></li>
            }
          </ul>
          <div class="card">
            <dl>
              <div><dt>Food</dt><dd>{{ d.order.itemsPaise | rupees }}</dd></div>
              @if (d.order.discountPaise) { <div class="saving"><dt>{{ d.order.offerCode }}</dt><dd>− {{ d.order.discountPaise | rupees }}</dd></div> }
              <div><dt>Delivery</dt><dd>{{ d.order.deliveryFeePaise | rupees }}</dd></div>
              <div class="sum"><dt>Total</dt><dd>{{ d.order.totalPaise | rupees }}</dd></div>
            </dl>
            <p>{{ d.order.address }}</p>
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            @if (d.order.status === 'CREATED' || d.order.status === 'PAID') {
              @if (sure()) {
                <p>Cancel this order?</p>
                <button (click)="cancel()">Yes, cancel it</button><button (click)="sure.set(false)">Keep my order</button>
              } @else { <button (click)="sure.set(true)">Cancel order</button> }
            } @else if (d.order.status === 'DELIVERED' || d.order.status === 'CANCELLED') {
              <button class="primary" [disabled]="busy()" (click)="again(d)">Order again</button>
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
  private readonly cart = inject(Cart);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  private readonly poll = poller();
  protected readonly picture = picture;
  protected readonly sentence = SENTENCE;
  protected readonly sure = signal(false);
  protected readonly busy = signal(false);
  protected readonly stars = signal(0);
  protected readonly comment = signal('');
  protected readonly arrival = computed(() => {
    const order = this.detail()?.order;
    return order ? Date.parse(order.createdAt) + order.etaMinutes * 60_000 : null;
  });
  protected readonly progress = computed(() =>
    Math.max(0, STEPS.findIndex((s) => s.status === this.detail()?.order.status)) * (100 / STEPS.length));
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
    this.sure.set(false);
    this.error.set('');
    try {
      await this.api.post('/orders/' + this.id() + '/cancel');
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
  }

  protected async rate() {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.post('/orders/' + this.id() + '/rating', { stars: this.stars(), comment: this.comment() });
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
    this.busy.set(false);
  }

  /** Uses today's menu and prices, because the old ones may have changed. */
  protected async again(detail: OrderDetail) {
    this.busy.set(true);
    this.error.set('');
    try {
      const menu = await this.api.get<Menu>('/restaurants/' + detail.order.restaurantId);
      const skipped = this.cart.refill(menu.restaurant, menu.items, detail.items);
      if (this.cart.count() === 0) {
        this.error.set('None of these dishes are available right now.');
      } else {
        if (skipped) this.toast.show(skipped + ' of the dishes are no longer available, so they were left out.');
        await this.router.navigateByUrl('/checkout');
      }
    } catch (e) {
      this.error.set(problem(e));
    } finally {
      this.busy.set(false);
    }
  }
}
