import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, problem } from '../core/api';
import { Cart } from '../core/cart';
import { Menu, MenuItem } from '../core/models';
import { picture } from '../core/picture';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-restaurant',
  imports: [FormsModule, RouterLink, RupeesPipe],
  template: `
    @if (menu(); as m) {
      <section class="hero small"><div class="wrap withart">
        <div>
          <a class="back" routerLink="/">All restaurants</a>
          <h1>{{ m.restaurant.name }}</h1>
          <p>{{ m.restaurant.cuisine }}, {{ m.restaurant.area }}. {{ m.restaurant.open ? 'Open now' : 'Closed right now' }}</p>
        </div>
        <img [src]="picture(m.restaurant.cuisine + ' ' + m.restaurant.name)" alt="" width="190" height="190">
      </div></section>
      <section class="wrap page order-page">
        <div>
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
          <ul class="dishes">
            @for (item of items(); track item.id; let i = $index) {
              <li [class.closed]="!item.available">
                <span class="plate" [attr.data-tone]="i % 4"><img [src]="picture(item.name)" alt=""></span>
                <div>
                  <h2><span class="diet" [class.veg]="item.veg" [attr.aria-label]="item.veg ? 'Vegetarian' : 'Non-vegetarian'" role="img"></span>{{ item.name }}</h2>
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
            } @empty { <li class="empty">{{ m.items.length ? 'No dishes match. Clear the search or the veg filter.' : 'This restaurant has not added its menu yet.' }}</li> }
          </ul>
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

  async ngOnInit() {
    try {
      this.menu.set(await this.api.get<Menu>('/restaurants/' + this.id()));
    } catch (e) {
      this.error.set(problem(e));
    }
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
