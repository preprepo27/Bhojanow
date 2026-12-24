import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, poller, problem } from '../core/api';
import { OrderSummary, Restaurant, STATUS_TEXT, isActive } from '../core/models';
import { picture } from '../core/picture';
import { Session } from '../core/session';

@Component({
  selector: 'app-browse',
  imports: [FormsModule, RouterLink],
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
          <div class="chips on-leaf">
            @for (idea of ideas; track idea) { <button type="button" (click)="look(idea)">{{ idea }}</button> }
          </div>
        </div>
        <img src="food/meals.svg" alt="" width="520" height="520">
      </div>
    </section>
    @if (active(); as o) {
      <a class="live" [routerLink]="['/orders', o.id]">
        <span class="wrap"><img src="rider.svg" alt="" width="56" height="45">
          <span><strong>{{ text2[o.status] }}</strong> Your order from {{ o.restaurantName }}</span><b>Track order</b></span>
      </a>
    }
    <section class="wrap page">
      @if (cuisines().length > 1) {
        <div class="chips" role="group" aria-label="Cuisine">
          <button [class.on]="!cuisine()" [attr.aria-pressed]="!cuisine()" (click)="cuisine.set('')">All</button>
          @for (c of cuisines(); track c) {
            <button [class.on]="cuisine() === c" [attr.aria-pressed]="cuisine() === c" (click)="cuisine.set(c)">{{ c }}</button>
          }
        </div>
      }
      @if (searched()) { <p>Results for "{{ searched() }}" <button class="link" (click)="look('')">Clear search</button></p> }
      @if (error()) { <p class="error" role="alert">{{ error() }} <button (click)="search()">Try again</button></p> }
      <div class="grid">
        @if (!loaded()) {
          @for (n of [1, 2, 3, 4]; track n) { <div class="place" aria-hidden="true"><span class="plate wait"></span><span class="line wait"></span></div> }
        }
        @for (r of shown(); track r.id; let i = $index) {
          <a class="place" [routerLink]="['/restaurants', r.id]" [class.closed]="!r.open">
            <span class="plate" [attr.data-tone]="i % 4"><img [src]="picture(r.cuisine + ' ' + r.name)" alt=""></span>
            <h2>{{ r.name }}</h2>
            <p>{{ r.cuisine }}, {{ r.area }}</p>
            <span class="tag" [class.good]="r.open">{{ r.open ? 'Open now' : 'Closed' }}</span>
          </a>
        }
      </div>
      @if (loaded() && !shown().length && !error()) {
        <div class="empty big"><img src="food/dish.svg" alt="" width="130" height="130">
          <h2>Nothing matches</h2><p>Try a dish name such as dosa, or see every restaurant.</p>
          <button class="primary" (click)="look('')">Show all restaurants</button></div>
      }
    </section>
  `,
})
export class Browse {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly restaurants = signal<Restaurant[]>([]);
  protected readonly picture = picture;
  protected readonly text2 = STATUS_TEXT;
  protected readonly ideas = ['Dosa', 'Biryani', 'Paneer', 'Coffee'];
  protected readonly text = signal('');
  protected readonly searched = signal('');
  protected readonly cuisine = signal('');
  protected readonly loaded = signal(false);
  protected readonly error = signal('');
  protected readonly active = signal<OrderSummary | null>(null);
  protected readonly cuisines = computed(() => [...new Set(this.restaurants().map((r) => r.cuisine))].sort());
  protected readonly shown = computed(() =>
    this.restaurants().filter((r) => !this.cuisine() || r.cuisine === this.cuisine()));

  constructor() {
    void this.search();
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

  protected look(text: string) {
    this.text.set(text);
    void this.search();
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
