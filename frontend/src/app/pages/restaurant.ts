import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, problem } from '../core/api';
import { Cart } from '../core/cart';
import { Menu, MenuItem } from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-restaurant',
  imports: [RouterLink, RupeesPipe],
  template: `
    @if (menu(); as m) {
      <section class="hero small"><div class="wrap">
        <h1>{{ m.restaurant.name }}</h1>
        <p>{{ m.restaurant.cuisine }}, {{ m.restaurant.area }}. {{ m.restaurant.open ? 'Open now' : 'Closed right now' }}</p>
      </div></section>
      <section class="wrap page">
        @if (waiting(); as item) {
          <div class="notice" role="alert">
            <p>Your cart has food from {{ cart.restaurant()?.name }}. Start a new cart here?</p>
            <button class="primary" (click)="replace(item)">Start new cart</button>
            <button (click)="waiting.set(null)">Keep my cart</button>
          </div>
        }
        <ul class="menu">
          @for (item of m.items; track item.id) {
            <li [class.closed]="!item.available">
              <div>
                <h2><span class="diet" [class.veg]="item.veg" [attr.aria-label]="item.veg ? 'Vegetarian' : 'Non-vegetarian'" role="img"></span>{{ item.name }}</h2>
                <p>{{ item.description }}</p>
              </div>
              <strong>{{ item.pricePaise | rupees }}</strong>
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
          } @empty { <li>This restaurant hasn't added its menu yet.</li> }
        </ul>
      </section>
      @if (cart.count() && cart.restaurant()?.id === m.restaurant.id) {
        <a class="cartbar" routerLink="/checkout">
          <span>{{ cart.count() }} in your cart</span><strong>{{ cart.itemsPaise() | rupees }}, go to checkout</strong>
        </a>
      }
    } @else if (error()) {
      <p class="wrap page error" role="alert">{{ error() }}</p>
    }
  `,
})
export class RestaurantPage implements OnInit {
  readonly id = input.required<string>();
  private readonly api = inject(Api);
  protected readonly cart = inject(Cart);
  protected readonly menu = signal<Menu | null>(null);
  protected readonly error = signal('');
  protected readonly waiting = signal<MenuItem | null>(null);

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
