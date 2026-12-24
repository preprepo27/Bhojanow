import { DatePipe } from '@angular/common';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, problem } from '../core/api';
import { Cart } from '../core/cart';
import { Favourites } from '../core/favourites';
import { Menu, MenuItem, Review } from '../core/models';
import { picture } from '../core/picture';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-restaurant',
  imports: [DatePipe, FormsModule, RouterLink, RupeesPipe],
  template: `
    @if (menu(); as m) {
      <section class="hero small"><div class="wrap withart">
        <div>
          <a class="back" routerLink="/">All restaurants</a>
          <h1>{{ m.restaurant.name }}</h1>
          <p>{{ m.restaurant.cuisine }}, {{ m.restaurant.area }}. {{ m.restaurant.open ? 'About ' + m.restaurant.etaMinutes + ' min' : 'Closed right now' }}</p>
          <div class="facts">
            @if (m.restaurant.ratingCount) {
              <a class="stars" href="#" (click)="$event.preventDefault(); reviewsOpen.set(!reviewsOpen())">{{ m.restaurant.rating }} ★ from {{ m.restaurant.ratingCount }} {{ m.restaurant.ratingCount === 1 ? 'rating' : 'ratings' }}</a>
            } @else { <span class="tag">New, no ratings yet</span> }
            <button class="ghost" [attr.aria-pressed]="hearts.ids().includes(m.restaurant.id)" (click)="hearts.toggle(m.restaurant.id)">
              {{ hearts.ids().includes(m.restaurant.id) ? '♥ Favourite' : '♡ Add to favourites' }}</button>
          </div>
        </div>
        <img [src]="picture(m.restaurant.cuisine + ' ' + m.restaurant.name)" alt="" width="190" height="190">
      </div></section>
      <section class="wrap page order-page">
        <div>
          @if (reviewsOpen()) {
            <section class="reviews"><h2>What customers say</h2>
              @for (v of reviews(); track $index) {
                <p><b class="stars" [class.low]="v.stars < 4">{{ v.stars }} ★</b> <strong>{{ v.customerName }}</strong>
                  <small>{{ v.createdAt | date: 'd MMM' }}</small><br>{{ v.comment }}</p>
              }
            </section>
          }
          @if (groups().length > 1) {
            <div class="chips jump" role="group" aria-label="Menu sections">
              @for (g of groups(); track g.name) { <button type="button" (click)="jump(g.name)">{{ g.name }}</button> }
            </div>
          }
          <div class="filters">
            <input name="find" type="search" aria-label="Search this menu" placeholder="Search this menu" [(ngModel)]="find">
            <label class="check"><input name="veg" type="checkbox" [(ngModel)]="veg"> Veg only</label>
          </div>
          @if (waiting(); as item) {
            <div class="notice" role="alert">
              <p>Your cart has food from {{ cart.restaurant()?.name }}. Start a new cart here?</p>
              <button class="primary" (click)="replace(item)">Start new cart</button>
              <button (click)="waiting.set(null)">Keep my cart</button>
            </div>
          }
          @for (g of groups(); track g.name) {
            <h2 class="section" [attr.id]="'section-' + g.name">{{ g.name }}</h2>
          <ul class="dishes">
            @for (item of g.items; track item.id; let i = $index) {
              <li [class.closed]="!item.available">
                <span class="plate" [attr.data-tone]="i % 4"><img [src]="picture(item.name)" alt=""></span>
                <div>
                  <h2><span class="diet" [class.veg]="item.veg" [attr.aria-label]="item.veg ? 'Vegetarian' : 'Non-vegetarian'" role="img"></span>{{ item.name }} @if (item.id === best()) { <span class="tag best">Bestseller</span> }</h2>
                  <p>{{ item.description }}</p>
                  <strong>{{ item.pricePaise | rupees }}</strong>
                </div>
                @if (!item.available || !m.restaurant.open) {
                  <span class="tag">{{ item.available ? 'Closed' : 'Sold out' }}</span>
                } @else if (cart.quantity(item.id)) {
                  <span class="stepper">
                    <button (click)="change(item, -1)" [attr.aria-label]="'One less ' + item.name">−</button>
                    <b>{{ cart.quantity(item.id) }}</b>
                    <button (click)="change(item, 1)" [attr.aria-label]="'One more ' + item.name">+</button>
                  </span>
                } @else {
                  <button class="primary" (click)="change(item, 1)" [attr.aria-label]="'Add ' + item.name">Add</button>
                }
              </li>
            }
          </ul>
          } @empty { <p class="empty">{{ m.items.length ? 'No dishes match. Clear the search or the veg filter.' : 'This restaurant has not added its menu yet.' }}</p> }
        </div>
        <aside class="card side">
          <h2>Your cart</h2>
          @if (mine()) {
            @for (l of cart.lines(); track l.item.id) {
              <p class="split-line"><span>{{ l.quantity }} × {{ l.item.name }}</span><span>{{ l.quantity * l.item.pricePaise | rupees }}</span></p>
            }
            <p class="split-line sum"><span>Food total</span><span>{{ cart.itemsPaise() | rupees }}</span></p>
            <a class="button primary" routerLink="/checkout">Go to checkout</a>
          } @else { <p class="empty">Add a dish and it will show up here.</p> }
        </aside>
      </section>
      @if (mine()) {
        <a class="cartbar" routerLink="/checkout">
          <span>{{ cart.count() }} in your cart</span><strong>{{ cart.itemsPaise() | rupees }}, go to checkout</strong>
        </a>
      }
    } @else if (error()) {
      <div class="wrap page"><p class="error" role="alert">{{ error() }}</p><p><a routerLink="/">See all restaurants</a></p></div>
    } @else {
      <div class="hero small loading" aria-label="Loading the menu"></div>
    }
  `,
})
export class RestaurantPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  protected readonly cart = inject(Cart);
  protected readonly hearts = inject(Favourites);
  protected readonly reviews = signal<Review[]>([]);
  protected readonly reviewsOpen = signal(false);
  protected readonly picture = picture;
  protected readonly menu = signal<Menu | null>(null);
  protected readonly error = signal('');
  protected readonly find = signal('');
  protected readonly veg = signal(false);
  protected readonly waiting = signal<MenuItem | null>(null);
  protected readonly mine = computed(() =>
    this.cart.count() > 0 && this.cart.restaurant()?.id === this.menu()?.restaurant.id);
  protected readonly items = computed(() => {
    const words = this.find().trim().toLowerCase();
    return (this.menu()?.items ?? []).filter((i) =>
      (!this.veg() || i.veg) && (i.name + ' ' + i.description).toLowerCase().includes(words));
  });

  protected readonly groups = computed(() => {
    const names = [...new Set(this.items().map((i) => i.category))];
    return names.map((name) => ({ name, items: this.items().filter((i) => i.category === name) }));
  });
  /** The most sold dish, once it has sold at least three. */
  protected readonly best = computed(() => {
    const top = [...(this.menu()?.items ?? [])].sort((a, b) => b.sold - a.sold)[0];
    return top && top.sold >= 3 ? top.id : '';
  });

  async ngOnInit() {
    try {
      const menu = await this.api.get<Menu>('/restaurants/' + this.id());
      this.menu.set(menu);
      if (menu.restaurant.ratingCount) {
        this.reviews.set(await this.api.get<Review[]>('/restaurants/' + this.id() + '/reviews').catch(() => []));
      }
    } catch (e) {
      this.error.set(problem(e));
    }
  }

  protected jump(section: string) {
    document.getElementById('section-' + section)?.scrollIntoView({ behavior: 'smooth' });
  }

  protected change(item: MenuItem, by: number) {
    const restaurant = this.menu()!.restaurant;
    if (this.cart.belongsElsewhere(restaurant.id)) {
      this.waiting.set(item);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      this.cart.change(restaurant, item, by);
    }
  }

  protected replace(item: MenuItem) {
    this.cart.clear();
    this.waiting.set(null);
    this.change(item, 1);
  }
}
