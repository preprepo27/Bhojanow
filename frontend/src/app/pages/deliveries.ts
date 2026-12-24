import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Api, poller, problem } from '../core/api';
import { Delivery, Earnings } from '../core/models';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-deliveries',
  imports: [DatePipe, RupeesPipe],
  template: `
    <section class="wrap page">
      <h1>Deliveries</h1>
      @if (earnings(); as e) {
        <dl class="figures">
          <div><dt>Earned today</dt><dd>{{ e.todayPaise | rupees }}</dd></div>
          <div><dt>Earned in total</dt><dd>{{ e.totalPaise | rupees }}</dd></div>
          <div><dt>Completed</dt><dd>{{ e.deliveries }}</dd></div>
        </dl>
      }
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (current(); as d) {
        <article class="panel current">
          <h2>{{ d.restaurantName }}</h2>
          <p>Deliver to: {{ d.address }}</p>
          @if (d.status === 'PICKED_UP') {
            <button class="primary" [disabled]="busy()" (click)="act(d, 'deliver')">Mark as delivered</button>
          } @else if (d.foodReady) {
            <button class="primary" [disabled]="busy()" (click)="act(d, 'pick-up')">I have the food</button>
          } @else { <p><span class="tag">The kitchen is still cooking</span></p> }
        </article>
      } @else {
        <h2>Waiting for a partner</h2>
        <div class="grid">
          @for (d of open(); track d.orderId) {
            <article class="ticket">
              <h3>{{ d.restaurantName }}</h3>
              <p>{{ d.address }}</p>
              <p><strong>{{ d.feePaise | rupees }}</strong> @if (d.foodReady) { <span class="tag good">Food is ready</span> }</p>
              <button class="primary" [disabled]="busy()" (click)="act(d, 'accept')">Take this delivery</button>
            </article>
          } @empty { <p class="empty">No deliveries right now. New ones appear by themselves.</p> }
        </div>
      }
      <h2>Your past deliveries</h2>
      <ul class="rows">
        @for (d of past(); track d.orderId) {
          <li><span><strong>{{ d.restaurantName }}</strong><small>{{ d.createdAt | date: 'd MMM, h:mm a' }}</small></span>
            <span class="tag" [class.good]="d.status === 'DELIVERED'" [class.bad]="d.status === 'CANCELLED'">{{ d.status === 'DELIVERED' ? 'Delivered' : 'Cancelled' }}</span>
            <span>{{ (d.status === 'DELIVERED' ? d.feePaise : 0) | rupees }}</span></li>
        } @empty { <li>None yet.</li> }
      </ul>
    </section>
  `,
})
export class Deliveries {
  private readonly api = inject(Api);
  private readonly mine = signal<Delivery[]>([]);
  protected readonly open = signal<Delivery[]>([]);
  protected readonly earnings = signal<Earnings | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly current = computed(() =>
    this.mine().find((d) => d.status === 'ASSIGNED' || d.status === 'PICKED_UP') ?? null);
  protected readonly past = computed(() =>
    this.mine().filter((d) => d.status === 'DELIVERED' || d.status === 'CANCELLED'));

  constructor() {
    poller()(() => this.load());
  }

  private async load() {
    try {
      const [open, mine, earnings] = await Promise.all([
        this.api.get<Delivery[]>('/deliveries/open'),
        this.api.get<Delivery[]>('/deliveries/mine'),
        this.api.get<Earnings>('/deliveries/earnings'),
      ]);
      this.open.set(open);
      this.mine.set(mine);
      this.earnings.set(earnings);
    } catch (e) {
      this.error.set(problem(e));
    }
  }

  protected async act(delivery: Delivery, action: 'accept' | 'pick-up' | 'deliver') {
    this.busy.set(true);
    this.error.set('');
    try {
      await this.api.post('/deliveries/' + delivery.orderId + '/' + action);
    } catch (e) {
      this.error.set(problem(e));
    }
    await this.load();
    this.busy.set(false);
  }
}
