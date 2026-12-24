import { Component, inject, signal } from '@angular/core';
import { Api, problem } from '../core/api';

@Component({
  selector: 'app-credits',
  template: `
    <section class="wrap page narrow">
      <h1>Photo credits</h1>
      <p>Thank you to the photographers who share their work. Photos were resized for this site.</p>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <ul class="rows">
        @for (c of credits(); track c.dish) { <li><span><strong>{{ c.dish }}</strong><small>{{ c.credit }}</small></span></li> }
        @empty { <li>No credited photos yet.</li> }
      </ul>
    </section>
  `,
})
export class Credits {
  private readonly api = inject(Api);
  protected readonly credits = signal<{ dish: string; credit: string }[]>([]);
  protected readonly error = signal('');

  constructor() {
    this.api.get<{ dish: string; credit: string }[]>('/restaurants/photos/credits')
      .then((credits) => this.credits.set(credits), (e) => this.error.set(problem(e)));
  }
}
