import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, problem } from '../core/api';
import { Restaurant } from '../core/models';

@Component({
  selector: 'app-browse',
  imports: [FormsModule, RouterLink],
  template: `
    <section class="hero">
      <div class="wrap">
        <h1>What will you eat today?</h1>
        <form role="search" ngNativeValidate (ngSubmit)="search()">
          <input name="q" type="search" aria-label="Search by dish, restaurant or area"
            placeholder="Dosa, biryani, Velachery" [(ngModel)]="text">
          <button class="turmeric">Search</button>
        </form>
      </div>
    </section>
    <section class="wrap page">
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <div class="grid">
        @for (r of restaurants(); track r.id; let i = $index) {
          <a class="place" [routerLink]="['/restaurants', r.id]" [class.closed]="!r.open">
            <span class="plate" [attr.data-tone]="i % 4" aria-hidden="true">{{ r.name.charAt(0) }}</span>
            <h2>{{ r.name }}</h2>
            <p>{{ r.cuisine }}, {{ r.area }}</p>
            <span class="tag" [class.good]="r.open">{{ r.open ? 'Open now' : 'Closed' }}</span>
          </a>
        }
      </div>
      @if (loaded() && !restaurants().length && !error()) {
        <p class="empty">No restaurants match. Try a dish name, or clear the search to see everything.</p>
      }
    </section>
  `,
})
export class Browse {
  private readonly api = inject(Api);
  protected readonly text = signal('');
  protected readonly restaurants = signal<Restaurant[]>([]);
  protected readonly loaded = signal(false);
  protected readonly error = signal('');

  constructor() {
    void this.search();
  }

  protected async search() {
    try {
      this.restaurants.set(await this.api.get<Restaurant[]>('/restaurants', { q: this.text().trim() }));
      this.error.set('');
    } catch (e) {
      this.error.set(problem(e));
    } finally {
      this.loaded.set(true);
    }
  }
}
