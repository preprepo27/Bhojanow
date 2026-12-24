import { Injectable, computed, effect, signal } from '@angular/core';
import { MenuItem, Restaurant } from './models';

export interface CartLine { item: MenuItem; quantity: number }
interface CartData { restaurant: Restaurant | null; lines: CartLine[] }

const KEY = 'bhojanow.cart';
const EMPTY: CartData = { restaurant: null, lines: [] };

/** One restaurant at a time. Prices here are only for display; the order service sets the real ones. */
@Injectable({ providedIn: 'root' })
export class Cart {
  private readonly data = signal<CartData>(read());

  readonly restaurant = computed(() => this.data().restaurant);
  readonly lines = computed(() => this.data().lines);
  readonly count = computed(() => this.lines().reduce((sum, l) => sum + l.quantity, 0));
  readonly itemsPaise = computed(() => this.lines().reduce((sum, l) => sum + l.quantity * l.item.pricePaise, 0));

  constructor() {
    effect(() => localStorage.setItem(KEY, JSON.stringify(this.data())));
  }

  quantity(itemId: string): number {
    return this.lines().find((l) => l.item.id === itemId)?.quantity ?? 0;
  }

  /** True when the cart holds food from somewhere else. */
  belongsElsewhere(restaurantId: string): boolean {
    const current = this.restaurant();
    return current !== null && current.id !== restaurantId;
  }

  change(restaurant: Restaurant, item: MenuItem, by: number) {
    this.data.update((cart) => {
      const lines = cart.restaurant?.id === restaurant.id ? cart.lines : [];
      const quantity = Math.min(20, (lines.find((l) => l.item.id === item.id)?.quantity ?? 0) + by);
      const others = lines.filter((l) => l.item.id !== item.id);
      const next = quantity > 0
        ? lines.some((l) => l.item.id === item.id)
          ? lines.map((l) => (l.item.id === item.id ? { item, quantity } : l))
          : [...others, { item, quantity }]
        : others;
      return next.length ? { restaurant, lines: next } : EMPTY;
    });
  }

  /** Puts a past order back in the cart, skipping dishes that are gone or sold out. Returns how many were skipped. */
  refill(restaurant: Restaurant, menu: MenuItem[], past: { name: string; quantity: number }[]): number {
    const lines = past.flatMap(({ name, quantity }) => {
      const item = menu.find((m) => m.name === name && m.available);
      return item ? [{ item, quantity }] : [];
    });
    this.data.set(lines.length ? { restaurant, lines } : EMPTY);
    return past.length - lines.length;
  }

  clear() {
    this.data.set(EMPTY);
  }
}

function read(): CartData {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as CartData | null) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}
