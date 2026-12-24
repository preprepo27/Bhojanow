import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { Api, problem } from './api';
import { Session } from './session';
import { Toast } from './toast';

/** The hearts. They change at once on screen and go back if the server says no. */
@Injectable({ providedIn: 'root' })
export class Favourites {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly toast = inject(Toast);
  readonly ids = signal<string[]>([]);
  private owner = '';

  constructor() {
    effect(() => {
      const user = this.session.user();
      const owner = user?.role === 'CUSTOMER' ? user.id : '';
      if (owner !== this.owner) {
        this.owner = owner;
        untracked(() => void this.load(owner));
      }
    });
  }

  private async load(owner: string) {
    this.ids.set([]);
    if (!owner) return;
    try {
      const ids = await this.api.get<string[]>('/restaurants/favourites');
      if (owner === this.owner) this.ids.set(ids);
    } catch {
      // The hearts stay empty until the next visit.
    }
  }

  async toggle(restaurantId: string) {
    if (!this.owner) {
      this.toast.show('Log in as a customer to save favourites.');
      if (!this.session.user()) void this.router.navigateByUrl('/login');
      return;
    }
    const before = this.ids();
    const saved = before.includes(restaurantId);
    this.ids.set(saved ? before.filter((id) => id !== restaurantId) : [...before, restaurantId]);
    const path = '/restaurants/' + restaurantId + '/favourite';
    try {
      await (saved ? this.api.delete<void>(path) : this.api.post(path));
    } catch (e) {
      this.ids.set(before);
      this.toast.show(problem(e));
    }
  }
}
