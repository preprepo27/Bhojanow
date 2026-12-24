import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, problem } from '../core/api';
import { Cart, CartLine } from '../core/cart';
import { Bill, NewOrder, Offer, OrderDetail } from '../core/models';
import { MapView, Pin } from '../core/map';
import { photo } from '../core/photo';
import { Places, Point, position } from '../core/place';
import { RupeesPipe } from '../core/rupees.pipe';

/** An address and its pin travel together, so choosing an old address can't leave the pin somewhere else. */
interface Saved extends Point { address: string }
const ADDRESSES = 'bhojanow.places';

@Component({
  selector: 'app-checkout',
  imports: [FormsModule, MapView, RouterLink, RupeesPipe],
  template: `
    <section class="wrap page">
      @if (cart.restaurant(); as r) {
        <h1>Checkout</h1><p class="dim">{{ r.name }}, {{ r.area }}</p>
        <div class="columns">
          <div>
            <ul class="menu">
              @for (line of cart.lines(); track line.item.id) {
                <li>
                  <img [src]="photo(line.item.photoId)" alt="" width="64" height="64">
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
          <form class="panel" ngNativeValidate (ngSubmit)="place()">
            <app-map [pins]="pins()" [pick]="true" (moved)="places.set($event)" />
            <p class="dim">{{ places.here() ? 'Drag the pin to your door.' : 'Tap the map to show us your door.' }}</p>
            <label>Address
              <textarea name="address" rows="3" required maxlength="300" autocomplete="street-address" [(ngModel)]="address"></textarea>
            </label>
            @if (saved().length) {
              <div class="chips" role="group" aria-label="Addresses you used before">
                @for (a of saved(); track a.address) { <button type="button" [class.on]="address() === a.address" (click)="reuse(a)">{{ a.address }}</button> }
              </div>
            }
            <fieldset class="pay"><legend>Pay with</legend>
              @for (m of methods; track m.id) {
                <button type="button" [class.on]="method() === m.id" [attr.aria-pressed]="method() === m.id" (click)="method.set(m.id)">
                  <strong>{{ m.name }}</strong><small>{{ m.note }}</small></button>
              }
            </fieldset>
            <div class="offer-box">
              <strong>Offers</strong>
              @for (o of offers(); track o.code) {
                <button type="button" [class.on]="offer() === o.code" [attr.aria-pressed]="offer() === o.code" (click)="pick(o.code)">
                  <b>{{ o.code }}</b><small>{{ o.percent }}% off, up to {{ o.maxDiscountPaise | rupees }}</small></button>
              }
              @if (bill()?.offerProblem) { <p class="error" role="status">{{ bill()?.offerProblem }}</p> }
            </div>
            @if (bill(); as b) {
              <dl>
                <div><dt>Food</dt><dd>{{ b.itemsPaise | rupees }}</dd></div>
                @if (b.discountPaise) { <div class="saving"><dt>{{ b.offerCode }}</dt><dd>− {{ b.discountPaise | rupees }}</dd></div> }
                <div><dt>Delivery{{ b.distanceKm === null ? '' : ', ' + b.distanceKm.toFixed(1) + ' km' }}</dt><dd>{{ b.deliveryFeePaise | rupees }}</dd></div>
                <div class="sum"><dt>Total</dt><dd>{{ b.totalPaise | rupees }}</dd></div>
              </dl>
              <p>Arrives in about {{ b.etaMinutes }} minutes{{ b.discountPaise ? '. You save on this order.' : '.' }}</p>
            }
            @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
            <button class="primary" [disabled]="busy() || !address().trim() || !places.here() || !bill()">@if (busy()) { Placing your order } @else { @if (bill(); as b) { Place order, {{ b.totalPaise | rupees }} } @else { Place order } }</button>
            <small>No real money moves in this project.</small>
          </form>
        </div>
      } @else {
        <div class="nothing"><h1>Your cart is empty</h1><p>Pick a restaurant and add something you like.</p>
          <a class="button primary" routerLink="/">Choose a restaurant</a></div>
      }
    </section>
  `,
})
export class Checkout {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  protected readonly cart = inject(Cart);
  protected readonly places = inject(Places);
  protected readonly pins = computed((): Pin[] => {
    const here = this.places.here();
    const restaurant = this.cart.restaurant();
    const shop = restaurant && position(restaurant);
    return [
      ...(here ? [{ id: 'home', kind: 'home', name: 'Your door', lat: here.lat, lng: here.lng, movable: true } as const] : []),
      ...(restaurant && shop ? [{ id: 'shop', kind: 'shop', name: restaurant.name, ...shop } as const] : []),
    ];
  });
  protected readonly offers = signal<Offer[]>([]);
  protected readonly offer = signal(sessionStorage.getItem('bhojanow.offer') ?? '');
  /** From the order service, so the total shown is the total charged. */
  protected readonly bill = signal<Bill | null>(null);
  private asked = 0;
  protected readonly photo = photo;
  protected readonly methods = [
    { id: 'UPI', name: 'UPI', note: 'Simulated' },
    { id: 'CARD', name: 'Card', note: 'Simulated' },
    { id: 'TEST_DECLINE', name: 'Declined', note: 'Test a failure' },
  ];
  protected readonly saved = signal(addresses());
  protected readonly address = signal('');
  protected readonly method = signal('UPI');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  private attempt = { key: '', body: '' };

  constructor() {
    void this.api.get<Offer[]>('/orders/offers').then((offers) => this.offers.set(offers)).catch(() => undefined);
    effect(() => {
      const restaurant = this.cart.restaurant();
      const lines = this.cart.lines();
      const offer = this.offer();
      const here = this.places.here();
      if (restaurant) untracked(() => void this.price(restaurant.id, lines, offer, here));
    });
  }

  private async price(restaurantId: string, lines: CartLine[], offerCode: string, here: Point | null) {
    const mine = ++this.asked; // Taps can overtake each other; only the newest answer counts.
    try {
      const items = lines.map((l) => ({ itemId: l.item.id, quantity: l.quantity }));
      const bill = await this.api.post<Bill>('/orders/quote', { restaurantId, place: here && { lat: here.lat, lng: here.lng }, offerCode: offerCode || null, items });
      if (mine === this.asked) {
        this.bill.set(bill);
        this.error.set('');
      }
    } catch (e) {
      if (mine === this.asked) {
        this.bill.set(null);
        this.error.set(problem(e));
      }
    }
  }

  protected pick(code: string) {
    this.offer.set(this.offer() === code ? '' : code);
    sessionStorage.setItem('bhojanow.offer', this.offer());
  }

  protected reuse(saved: Saved) {
    this.address.set(saved.address);
    this.places.set(saved);
  }

  protected change(line: CartLine, by: number) {
    this.cart.change(this.cart.restaurant()!, line.item, by);
  }

  protected async place() {
    const restaurant = this.cart.restaurant();
    const here = this.places.here();
    if (!restaurant || !here || this.busy()) return;
    const place = { lat: here.lat, lng: here.lng };
    const order: NewOrder = {
      restaurantId: restaurant.id,
      address: this.address().trim(),
      place,
      paymentMethod: this.method(),
      offerCode: this.bill()?.discountPaise ? this.offer() : null,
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
      sessionStorage.removeItem('bhojanow.offer');
      localStorage.setItem(ADDRESSES,
        JSON.stringify([{ address: order.address, ...place }, ...this.saved().filter((a) => a.address !== order.address)].slice(0, 3)));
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

/** The last few addresses, kept only in this browser. */
function addresses(): Saved[] {
  try {
    return JSON.parse(localStorage.getItem(ADDRESSES) ?? '[]') as Saved[];
  } catch {
    return [];
  }
}
