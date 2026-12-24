import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Api, poller, problem } from '../core/api';
import { MapView, Pin } from '../core/map';
import { Delivery, Earnings } from '../core/models';
import { Point, position } from '../core/place';
import { RupeesPipe } from '../core/rupees.pipe';

/** The simulated ride takes this many reports, one every REPORT_SECONDS. */
const DEMO_STEPS = 20;
const REPORT_SECONDS = 3;

@Component({
  selector: 'app-deliveries',
  imports: [DatePipe, MapView, RupeesPipe],
  template: `
    <section class="wrap page">
      <h1>Deliveries</h1>
      @if (earnings(); as e) {
        <dl class="figures">
          <div><dt>Earned today</dt><dd>{{ e.todayPaise | rupees }}</dd></div>
          <div><dt>Earned in total</dt><dd>{{ e.totalPaise | rupees }}</dd></div>
          <div><dt>Completed</dt><dd>{{ e.deliveries }}</dd></div>
        </dl>
      }
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (current(); as d) {
        <article class="panel current">
          <h2>{{ d.restaurantName }}</h2>
          <p>Deliver to: {{ d.address }}</p>
          @if (pins().length) {
            <app-map [pins]="pins()" />
            @if (sharing()) {
              <p role="status">{{ sharing() === 'demo' ? 'Simulated ride: the customer sees this pin move.' : 'The customer can see where you are.' }} Keep this page open.</p>
              <button (click)="stop()">Stop sharing</button>
            } @else {
              <p class="actions">
                <button (click)="share('phone')">Share my live location</button>
                <button (click)="share('demo')">Demo: simulate the ride</button>
              </p>
            }
            <p><a [href]="directions()" target="_blank" rel="noopener">{{ d.status === 'PICKED_UP' ? 'Directions to the customer' : 'Directions to the restaurant' }}</a></p>
          }
          @if (d.status === 'PICKED_UP') {
            <button class="primary" [disabled]="busy()" (click)="act(d, 'deliver')">Mark as delivered</button>
          } @else if (d.foodReady) {
            <button class="primary" [disabled]="busy()" (click)="act(d, 'pick-up')">I have the food</button>
          } @else { <p><span class="tag">The kitchen is still cooking</span></p> }
        </article>
      } @else {
        <h2>Waiting for a partner</h2>
        <div class="grid">
          @for (d of open(); track d.orderId) {
            <article class="ticket">
              <h3>{{ d.restaurantName }}</h3>
              <p>{{ d.address }}</p>
              <p><strong>{{ d.feePaise | rupees }}</strong> @if (d.foodReady) { <span class="tag good">Food is ready</span> }</p>
              <button class="primary" [disabled]="busy()" (click)="act(d, 'accept')">Take this delivery</button>
            </article>
          } @empty { <p class="empty">No deliveries right now. New ones appear by themselves.</p> }
        </div>
      }
      <h2>Your past deliveries</h2>
      <ul class="rows">
        @for (d of past(); track d.orderId) {
          <li><span><strong>{{ d.restaurantName }}</strong><small>{{ d.createdAt | date: 'd MMM, h:mm a' }}</small></span>
            <span class="tag" [class.good]="d.status === 'DELIVERED'" [class.bad]="d.status === 'CANCELLED'">{{ d.status === 'DELIVERED' ? 'Delivered' : 'Cancelled' }}</span>
            <span>{{ (d.status === 'DELIVERED' ? d.feePaise : 0) | rupees }}</span></li>
        } @empty { <li>None yet.</li> }
      </ul>
    </section>
  `,
})
export class Deliveries {
  private readonly api = inject(Api);
  private readonly mine = signal<Delivery[]>([]);
  protected readonly open = signal<Delivery[]>([]);
  protected readonly earnings = signal<Earnings | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly current = computed(() =>
    this.mine().find((d) => d.status === 'ASSIGNED' || d.status === 'PICKED_UP') ?? null);
  protected readonly past = computed(() =>
    this.mine().filter((d) => d.status === 'DELIVERED' || d.status === 'CANCELLED'));

  protected readonly sharing = signal<'' | 'phone' | 'demo'>('');
  private readonly me = signal<Point | null>(null);
  private watch = 0;
  private leg = '';
  private step = 0;

  private readonly pickup = computed(() => {
    const d = this.current();
    return d && position({ lat: d.pickupLat, lng: d.pickupLng });
  });
  private readonly drop = computed(() => {
    const d = this.current();
    return d && position({ lat: d.dropLat, lng: d.dropLng });
  });
  protected readonly pins = computed((): Pin[] => {
    const [d, shop, home, me] = [this.current(), this.pickup(), this.drop(), this.me()];
    if (!d || !shop || !home) return [];
    const pins: Pin[] = [
      { id: 'shop', kind: 'shop', name: d.restaurantName, ...shop }, { id: 'home', kind: 'home', name: 'Customer', ...home }];
    return me ? [...pins, { id: 'rider', kind: 'rider', name: 'You', ...me }] : pins;
  });
  protected readonly directions = computed(() => {
    const to = this.current()?.status === 'PICKED_UP' ? this.drop() : this.pickup();
    return to ? 'https://www.google.com/maps/dir/?api=1&destination=' + to.lat + ',' + to.lng : '';
  });

  constructor() {
    poller()(() => this.load());
    // Not the poller: sharing must go on while the partner looks at another tab.
    const timer = setInterval(() => void this.report(), REPORT_SECONDS * 1000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      this.stop();
    });
  }

  protected share(how: 'phone' | 'demo') {
    this.error.set('');
    this.leg = '';
    if (how === 'phone') {
      if (!navigator.geolocation) {
        this.error.set("This browser can't share its location.");
        return;
      }
      this.watch = navigator.geolocation.watchPosition(
        ({ coords }) => this.me.set({ lat: coords.latitude, lng: coords.longitude }),
        (e) => {
          if (e.code !== e.PERMISSION_DENIED) return; // A weak signal usually comes back.
          this.stop();
          this.error.set('Location is blocked for this site. Allow it in the browser and try again.');
        },
        { enableHighAccuracy: true });
    }
    this.sharing.set(how);
    void this.report();
  }

  protected stop() {
    if (this.watch) navigator.geolocation.clearWatch(this.watch);
    this.watch = 0;
    this.sharing.set('');
    this.me.set(null);
  }

  private async report() {
    const [delivery, shop, home] = [this.current(), this.pickup(), this.drop()];
    if (!delivery || !this.sharing()) return;
    if (this.sharing() === 'demo' && shop && home) this.me.set(this.simulate(delivery, shop, home));
    const me = this.me();
    // One lost report doesn't matter, because the next one replaces it.
    if (me) await this.api.post('/deliveries/' + delivery.orderId + '/location', me).catch(() => undefined);
  }

  /** Rides to the restaurant from about a kilometre away, waits there, then rides to the customer. */
  private simulate(delivery: Delivery, shop: Point, home: Point): Point {
    const riding = delivery.status === 'PICKED_UP';
    const leg = delivery.orderId + riding;
    if (this.leg !== leg) {
      this.leg = leg;
      this.step = 0;
    }
    const from = riding ? shop : { lat: shop.lat + 0.007, lng: shop.lng + 0.004 };
    const to = riding ? home : shop;
    const part = Math.min(1, this.step++ / DEMO_STEPS);
    return { lat: from.lat + (to.lat - from.lat) * part, lng: from.lng + (to.lng - from.lng) * part };
  }

  private async load() {
    try {
      const [open, mine, earnings] = await Promise.all([
        this.api.get<Delivery[]>('/deliveries/open'),
        this.api.get<Delivery[]>('/deliveries/mine'),
        this.api.get<Earnings>('/deliveries/earnings'),
      ]);
      this.open.set(open);
      this.mine.set(mine);
      this.earnings.set(earnings);
      if (!this.current() && this.sharing()) this.stop();
    } catch (e) {
      this.error.set(problem(e));
    }
  }

  protected async act(delivery: Delivery, action: 'accept' | 'pick-up' | 'deliver') {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.post('/deliveries/' + delivery.orderId + '/' + action);
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
    this.busy.set(false);
  }
}
