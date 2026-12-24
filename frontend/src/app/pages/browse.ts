import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, poller, problem } from '../core/api';
import { Favourites } from '../core/favourites';
import { Dish, Offer, OrderSummary, Restaurant, STATUS_TEXT, isActive } from '../core/models';
import { picture } from '../core/picture';
import { RupeesPipe } from '../core/rupees.pipe';
import { Session } from '../core/session';
import { Toast } from '../core/toast';

type Sort = 'suggested' | 'rating' | 'fast' | 'price';

@Component({
  selector: 'app-browse',
  imports: [FormsModule, RouterLink, RupeesPipe],
  template: `
    <section class="hero home">
      <div class="wrap">
        <div>
          <h1>What will you eat today?</h1>
          <form role="search" ngNativeValidate (ngSubmit)="search()">
            <input name="q" type="search" aria-label="Search by dish, restaurant or area"
              placeholder="Dosa, biryani, Velachery" [(ngModel)]="text">
            <button class="turmeric">Search</button>
          </form>
        </div>
        <img src="food/meals.svg" alt="" width="520" height="520">
      </div>
    </section>
    @if (active(); as o) {
      <a class="live" [routerLink]="['/orders', o.id]">
        <span class="wrap"><img src="rider.svg" alt="" width="56" height="45">
          <span><strong>{{ status[o.status] }}</strong> Your order from {{ o.restaurantName }}</span><b>Track order</b></span>
      </a>
    }
    <section class="wrap page">
      @if (!searched()) {
        <div class="rail kinds" role="group" aria-label="Popular searches">
          @for (k of kinds; track k) {
            <button type="button" (click)="look(k)"><img [src]="picture(k)" alt="" width="92" height="92">{{ k }}</button>
          }
        </div>
        @if (offers().length) {
          <div class="rail offers">
            @for (o of offers(); track o.code) {
              <button type="button" class="ticket-offer" (click)="copy(o)">
                <strong>{{ o.percent }}% off</strong>
                <span>Up to {{ o.maxDiscountPaise | rupees }}{{ o.firstOrderOnly ? ' on your first order' : '' }}</span>
                <small>On food worth {{ o.minItemsPaise | rupees }} or more</small>
                <b>{{ o.code }}</b>
              </button>
            }
          </div>
        }
        @if (dishes().length) {
          <h2>Dishes to try</h2>
          <div class="rail">
            @for (d of dishes(); track d.id; let i = $index) {
              <a class="dish-card" [routerLink]="['/restaurants', d.restaurantId]">
                <span class="plate" [attr.data-tone]="i % 4"><img [src]="picture(d.name)" alt=""></span>
                <strong>{{ d.name }}</strong><small>{{ d.restaurantName }}</small><span>{{ d.pricePaise | rupees }}</span>
              </a>
            }
          </div>
        }
      }
      <div class="heading">
        <h2>{{ searched() ? 'Results for ' + searched() : 'Restaurants' }}</h2>
        @if (searched()) { <button (click)="look('')">Clear search</button> }
      </div>
      <div class="filters-bar">
        <label>Sort by
          <select name="sort" [(ngModel)]="sort">
            <option value="suggested">Suggested</option>
            <option value="rating">Rating, high to low</option>
            <option value="fast">Delivery time</option>
            <option value="price">Price, low to high</option>
          </select>
        </label>
        <div class="chips" role="group" aria-label="Filters">
          <button [class.on]="top()" [attr.aria-pressed]="top()" (click)="top.set(!top())">Rated 4 and up</button>
          <button [class.on]="veg()" [attr.aria-pressed]="veg()" (click)="veg.set(!veg())">Pure veg</button>
          <button [class.on]="quick()" [attr.aria-pressed]="quick()" (click)="quick.set(!quick())">Within 30 min</button>
          <button [class.on]="loved()" [attr.aria-pressed]="loved()" (click)="loved.set(!loved())">Favourites</button>
          @for (c of cuisines(); track c) {
            <button [class.on]="cuisine() === c" [attr.aria-pressed]="cuisine() === c" (click)="cuisine.set(cuisine() === c ? '' : c)">{{ c }}</button>
          }
        </div>
      </div>
      @if (error()) { <p class="error" role="alert">{{ error() }} <button (click)="search()">Try again</button></p> }
      <div class="grid">
        @if (!loaded()) {
          @for (n of [1, 2, 3, 4]; track n) { <div class="place" aria-hidden="true"><span class="plate wait"></span><span class="line wait"></span></div> }
        }
        @for (r of shown(); track r.id; let i = $index) {
          <article class="place" [class.closed]="!r.open">
            <a [routerLink]="['/restaurants', r.id]">
              <span class="plate" [attr.data-tone]="i % 4"><img [src]="picture(r.cuisine + ' ' + r.name)" alt="">
                <span class="when">{{ r.open ? 'About ' + r.etaMinutes + ' min' : 'Closed' }}</span></span>
              <span class="heading"><h3>{{ r.name }}</h3>
                @if (r.ratingCount) { <b class="stars" [class.low]="r.rating < 3.5">{{ r.rating }} ★</b> } @else { <span class="tag">New</span> }</span>
              <p>{{ r.cuisine }}, {{ r.area }}</p>
              <p class="dim">{{ r.pureVeg ? 'Pure veg, dishes' : 'Dishes' }} from {{ r.fromPaise | rupees }}</p>
            </a>
            <button class="heart" [class.on]="hearts.ids().includes(r.id)" [attr.aria-pressed]="hearts.ids().includes(r.id)"
              [attr.aria-label]="'Favourite ' + r.name" (click)="hearts.toggle(r.id)">♥</button>
          </article>
        }
      </div>
      @if (loaded() && !shown().length && !error()) {
        <div class="empty big"><img src="food/dish.svg" alt="" width="130" height="130">
          <h2>Nothing matches</h2><p>Try fewer filters, or search for a dish such as dosa.</p>
          <button class="primary" (click)="reset()">Show all restaurants</button></div>
      }
    </section>
  `,
})
export class Browse {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly toast = inject(Toast);
  protected readonly hearts = inject(Favourites);
  protected readonly picture = picture;
  protected readonly status = STATUS_TEXT;
  protected readonly kinds = ['Dosa', 'Idli', 'Biryani', 'Meals', 'Paneer', 'Naan', 'Chicken', 'Mutton', 'Coffee'];

  private readonly restaurants = signal<Restaurant[]>([]);
  protected readonly offers = signal<Offer[]>([]);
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
  protected readonly shown = computed(() => {
    const kept = this.restaurants().filter((r) =>
      (!this.cuisine() || r.cuisine === this.cuisine()) && (!this.top() || r.rating >= 4) && (!this.veg() || r.pureVeg)
      && (!this.quick() || r.etaMinutes <= 30) && (!this.loved() || this.hearts.ids().includes(r.id)));
    const by: Record<Sort, (a: Restaurant, b: Restaurant) => number> = {
      suggested: () => 0,
      rating: (a, b) => b.rating - a.rating,
      fast: (a, b) => a.etaMinutes - b.etaMinutes,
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

  /** Offers and dishes are a bonus. The page works without them. */
  private async extras() {
    const [offers, dishes] = await Promise.allSettled([
      this.api.get<Offer[]>('/orders/offers'), this.api.get<Dish[]>('/restaurants/dishes'),
    ]);
    if (offers.status === 'fulfilled') this.offers.set(offers.value);
    if (dishes.status === 'fulfilled') this.dishes.set(dishes.value);
  }

  protected copy(offer: Offer) {
    sessionStorage.setItem('bhojanow.offer', offer.code);
    this.toast.show(offer.code + ' will be applied at checkout.');
  }

  protected look(text: string) {
    this.text.set(text);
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
