import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, poller, problem } from '../core/api';
import { Favourites } from '../core/favourites';
import { Category, Dish, Offer, OrderSummary, Restaurant, STATUS_TEXT, isActive } from '../core/models';
import { MapView, Pin } from '../core/map';
import { photo } from '../core/photo';
import { Places, position } from '../core/place';
import { RupeesPipe } from '../core/rupees.pipe';
import { Session } from '../core/session';
import { Toast } from '../core/toast';

type Sort = 'suggested' | 'near' | 'rating' | 'fast' | 'price';

@Component({
  selector: 'app-browse',
  imports: [FormsModule, MapView, RouterLink, RupeesPipe],
  template: `
    <section class="wrap intro">
      <h1>{{ searched() ? 'Results for “' + searched() + '”' : 'Order food online' }}</h1>
      <form role="search" ngNativeValidate (ngSubmit)="search()">
        <input name="q" type="search" aria-label="Search by dish, restaurant or area"
          placeholder="Search for a dish, restaurant or area" [(ngModel)]="text">
        <button class="primary">Search</button>
      </form>
      @if (!places.here()) { <p class="dim"><a routerLink="/location">Set your location</a> to see who delivers to you, and how fast.</p> }
    </section>
    @if (active(); as o) {
      <div class="wrap"><a class="live" [routerLink]="['/orders', o.id]">
        <span><strong>{{ status[o.status] }}</strong><small>Your order from {{ o.restaurantName }}</small></span><b>Track order</b>
      </a></div>
    }
    <div class="wrap page">
      @if (!searched()) {
        @if (categories().length) {
          <section><h2>Browse by category</h2>
            <div class="rail kinds">
              @for (k of categories(); track k.name) {
                <button type="button" (click)="look(k.name)"><img [src]="photo(k.photoId)" alt="" width="104" height="104" loading="lazy">{{ k.name }}</button>
              }
            </div>
          </section>
        }
        @if (offers().length) {
          <section><h2>Offers for you</h2>
            <div class="rail offers">
              @for (o of offers(); track o.code) {
                <button type="button" class="coupon" (click)="copy(o)">
                  <strong>{{ o.percent }}% off up to {{ o.maxDiscountPaise | rupees }}</strong>
                  <small>{{ o.firstOrderOnly ? 'First order. ' : '' }}Minimum {{ o.minItemsPaise | rupees }}</small>
                  <span>Use {{ o.code }}</span>
                </button>
              }
            </div>
          </section>
        }
        @if (nearby().length) {
          <section><h2>Dishes to try</h2>
            <div class="rail">
              @for (d of nearby(); track d.id) {
                <a class="dish-card" [routerLink]="['/restaurants', d.restaurantId]">
                  <img [src]="photo(d.photoId)" alt="" width="200" height="150" loading="lazy">
                  <strong>{{ d.name }}</strong><small>{{ d.restaurantName }}</small><span>{{ d.pricePaise | rupees }}</span>
                </a>
              }
            </div>
          </section>
        }
      }
      <section>
        <div class="heading">
          <h2>{{ loaded() ? shown().length + (shown().length === 1 ? ' restaurant' : ' restaurants') : 'Restaurants' }}</h2>
          <span class="tabs">
            @if (searched()) { <button (click)="look('')">Clear search</button> }
            <button [attr.aria-pressed]="onMap()" (click)="onMap.set(!onMap())">{{ onMap() ? 'Hide map' : 'Show map' }}</button>
          </span>
        </div>
        <div class="filters-bar">
          <select name="sort" aria-label="Sort by" [(ngModel)]="sort">
            <option value="suggested">Sort: suggested</option>
            @if (places.here()) { <option value="near">Sort: distance</option> }
            <option value="rating">Sort: rating</option>
            <option value="fast">Sort: delivery time</option>
            <option value="price">Sort: price, low to high</option>
          </select>
          <div class="chips" role="group" aria-label="Filters">
            <button [class.on]="top()" [attr.aria-pressed]="top()" (click)="top.set(!top())">Rated 4.0+</button>
            <button [class.on]="veg()" [attr.aria-pressed]="veg()" (click)="veg.set(!veg())">Pure veg</button>
            <button [class.on]="quick()" [attr.aria-pressed]="quick()" (click)="quick.set(!quick())">Within 30 min</button>
            <button [class.on]="loved()" [attr.aria-pressed]="loved()" (click)="loved.set(!loved())">Favourites</button>
            @for (c of cuisines(); track c) {
              <button [class.on]="cuisine() === c" [attr.aria-pressed]="cuisine() === c" (click)="cuisine.set(cuisine() === c ? '' : c)">{{ c }}</button>
            }
          </div>
        </div>
        @if (error()) { <p class="error" role="alert">{{ error() }} <button (click)="search()">Try again</button></p> }
        @if (onMap()) {
          <app-map [pins]="pins()" (chosen)="spot.set($event)" />
          @if (spotted(); as r) {
            <a class="live" [routerLink]="['/restaurants', r.id]"><span><strong>{{ r.name }}</strong><small>{{ r.cuisine }}, {{ r.open ? places.minutes(r) + ' min' : 'closed' }}</small></span><b>See menu</b></a>
          } @else { <p class="dim">Tap a restaurant on the map.</p> }
        }
        <div class="grid">
          @if (!loaded()) {
            @for (n of [1, 2, 3, 4]; track n) { <div class="place" aria-hidden="true"><span class="frame wait"></span><span class="line wait"></span></div> }
          }
          @for (r of shown(); track r.id) {
            <article class="place" [class.closed]="!r.open">
              <a [routerLink]="['/restaurants', r.id]">
                <img class="frame" [src]="photo(r.photoId)" alt="" width="400" height="250" loading="lazy">
                <span class="heading"><h3>{{ r.name }}</h3>
                  @if (r.ratingCount) { <b class="stars" [class.low]="r.rating < 3.5">★ {{ r.rating }}</b> } @else { <small>New</small> }</span>
                <p>{{ r.cuisine }}, {{ r.area }}</p>
                <p>{{ r.open ? places.minutes(r) + ' min' : 'Closed' }} · @if (places.km(r); as km) { {{ km.toFixed(1) }} km · } From {{ r.fromPaise | rupees }}{{ r.pureVeg ? ' · Pure veg' : '' }}</p>
              </a>
              <button class="heart" [class.on]="hearts.ids().includes(r.id)" [attr.aria-pressed]="hearts.ids().includes(r.id)"
                [attr.aria-label]="'Favourite ' + r.name" (click)="hearts.toggle(r.id)">{{ hearts.ids().includes(r.id) ? '♥' : '♡' }}</button>
            </article>
          }
        </div>
        @if (far(); as n) {
          <p class="dim">{{ n === 1 ? '1 more restaurant is' : n + ' more restaurants are' }} too far from your location. <a routerLink="/location">Change location</a></p>
        }
        @if (loaded() && !shown().length && !error()) {
          <div class="nothing"><h3>Nothing matches</h3><p>Try fewer filters, or search for something else.</p>
            <button class="primary" (click)="reset()">Show all restaurants</button></div>
        }
      </section>
    </div>
  `,
})
export class Browse {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly toast = inject(Toast);
  protected readonly hearts = inject(Favourites);
  protected readonly places = inject(Places);
  protected readonly photo = photo;
  protected readonly status = STATUS_TEXT;

  private readonly restaurants = signal<Restaurant[]>([]);
  protected readonly offers = signal<Offer[]>([]);
  protected readonly categories = signal<Category[]>([]);
  protected readonly dishes = signal<Dish[]>([]);
  protected readonly active = signal<OrderSummary | null>(null);
  protected readonly text = signal('');
  protected readonly searched = signal('');
  protected readonly loaded = signal(false);
  protected readonly error = signal('');

  protected readonly sort = signal<Sort>('suggested');
  protected readonly cuisine = signal('');
  protected readonly top = signal(false);
  protected readonly veg = signal(false);
  protected readonly quick = signal(false);
  protected readonly loved = signal(false);
  protected readonly cuisines = computed(() => [...new Set(this.restaurants().map((r) => r.cuisine))].sort());
  protected readonly onMap = signal(false);
  protected readonly spot = signal('');
  protected readonly far = computed(() => this.restaurants().filter((r) => this.places.tooFar(r)).length);
  protected readonly nearby = computed(() =>
    this.dishes().filter((d) => !this.restaurants().some((r) => r.id === d.restaurantId && this.places.tooFar(r))));
  protected readonly spotted = computed(() => this.shown().find((r) => r.id === this.spot()) ?? null);
  protected readonly pins = computed((): Pin[] => {
    const here = this.places.here();
    const shops = this.shown().flatMap((r): Pin[] => {
      const at = position(r);
      return at ? [{ id: r.id, kind: 'dot', name: r.name, ...at }] : [];
    });
    return here ? [{ id: 'home', kind: 'home', name: 'You', lat: here.lat, lng: here.lng }, ...shops] : shops;
  });
  protected readonly shown = computed(() => {
    const kept = this.restaurants().filter((r) => !this.places.tooFar(r) &&
      (!this.cuisine() || r.cuisine === this.cuisine()) && (!this.top() || r.rating >= 4) && (!this.veg() || r.pureVeg)
      && (!this.quick() || this.places.minutes(r) <= 30) && (!this.loved() || this.hearts.ids().includes(r.id)));
    const by: Record<Sort, (a: Restaurant, b: Restaurant) => number> = {
      suggested: () => 0,
      near: (a, b) => (this.places.km(a) ?? Infinity) - (this.places.km(b) ?? Infinity) || 0,
      rating: (a, b) => b.rating - a.rating,
      fast: (a, b) => this.places.minutes(a) - this.places.minutes(b),
      price: (a, b) => a.fromPaise - b.fromPaise,
    };
    // Closed places always go last, whatever the order.
    return kept.sort((a, b) => Number(b.open) - Number(a.open) || by[this.sort()](a, b));
  });

  constructor() {
    void this.search();
    void this.extras();
    poller()(async () => {
      if (this.session.role() !== 'CUSTOMER') {
        this.active.set(null);
        return;
      }
      try {
        const orders = await this.api.get<OrderSummary[]>('/orders');
        this.active.set(orders.find((o) => isActive(o.status)) ?? null);
      } catch {
        // Only a shortcut, so a failure here stays quiet.
      }
    }, 5);
  }

  /** Offers, dishes and categories are a bonus. The page works without them. */
  private async extras() {
    const [offers, dishes, categories] = await Promise.allSettled([
      this.api.get<Offer[]>('/orders/offers'), this.api.get<Dish[]>('/restaurants/dishes'),
      this.api.get<Category[]>('/restaurants/categories'),
    ]);
    if (offers.status === 'fulfilled') this.offers.set(offers.value);
    if (dishes.status === 'fulfilled') this.dishes.set(dishes.value);
    if (categories.status === 'fulfilled') this.categories.set(categories.value);
  }

  protected copy(offer: Offer) {
    sessionStorage.setItem('bhojanow.offer', offer.code);
    this.toast.show(offer.code + ' will be applied at checkout.');
  }

  protected look(text: string) {
    this.text.set(text);
    window.scrollTo({ top: 0 });
    void this.search();
  }

  protected reset() {
    this.cuisine.set('');
    [this.top, this.veg, this.quick, this.loved].forEach((filter) => filter.set(false));
    this.look('');
  }

  protected async search() {
    const q = this.text().trim();
    try {
      this.restaurants.set(await this.api.get<Restaurant[]>('/restaurants', { q }));
      this.searched.set(q);
      this.cuisine.set('');
      this.error.set('');
    } catch (e) {
      this.error.set(problem(e));
    } finally {
      this.loaded.set(true);
    }
  }
}
