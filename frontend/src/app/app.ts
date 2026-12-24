import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api, poller } from './core/api';
import { Cart } from './core/cart';
import { Notice } from './core/models';
import { Places } from './core/place';
import { Session } from './core/session';
import { Toast } from './core/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe],
  template: `
    <header class="top">
      <div class="wrap bar">
        <a class="brand" routerLink="/"><img src="mark.svg" alt="" width="28" height="28">Bhojanow</a>
        @if (!session.role() || session.role() === 'CUSTOMER') {
          <a class="where" routerLink="/location"><small>Deliver to</small> {{ places.here()?.label ?? 'Set location' }}</a>
        }
        <nav aria-label="Main">
          @switch (session.role()) {
            @case ('RESTAURANT') {
              <a routerLink="/kitchen" routerLinkActive="on">Orders</a>
              <a routerLink="/menu" routerLinkActive="on">Menu</a>
            }
            @case ('PARTNER') { <a routerLink="/deliveries" routerLinkActive="on">Deliveries</a> }
            @case ('ADMIN') { <a routerLink="/admin" routerLinkActive="on">Admin</a> }
            @default {
              <a routerLink="/" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: true }">Restaurants</a>
              @if (session.user()) { <a routerLink="/orders" routerLinkActive="on">Orders</a> }
              <a routerLink="/checkout" routerLinkActive="on">Cart @if (cart.count()) { <b class="dot">{{ cart.count() }}</b> }</a>
            }
          }
        </nav>
        <div class="who">
          @if (session.user(); as user) {
            <button type="button" (click)="toggle()" [attr.aria-expanded]="open()">
              Updates @if (unseen()) { <b class="dot">{{ unseen() }}</b> }
            </button>
            <button type="button" (click)="session.logout()" [title]="user.name">Log out</button>
          } @else {
            <a routerLink="/login" class="button">Log in</a>
          }
        </div>
        @if (open() && session.user()) {
          <div class="updates">
            @for (n of notices(); track n.id) {
              <p>{{ n.message }} <small>{{ n.createdAt | date: 'd MMM, h:mm a' }}</small></p>
            } @empty { <p>No updates yet.</p> }
          </div>
        }
      </div>
    </header>
    <main><router-outlet /></main>
    <footer><div class="wrap">
      <span>Bhojanow. A demonstration project: no real orders, payments or deliveries.</span>
      <a routerLink="/credits">Photo credits</a>
    </div></footer>
    <div class="toast" role="status" [class.shown]="toast.message()">{{ toast.message() }}</div>
  `,
})
export class App {
  protected readonly session = inject(Session);
  protected readonly cart = inject(Cart);
  protected readonly places = inject(Places);
  protected readonly toast = inject(Toast);
  private readonly api = inject(Api);
  private newest: number | null = null;

  protected readonly open = signal(false);
  protected readonly notices = signal<Notice[]>([]);
  protected readonly unseen = computed(() => this.notices().filter((n) => !n.seen).length);

  constructor() {
    poller()(async () => {
      if (!this.session.user()) {
        this.notices.set([]);
        this.newest = null;
        this.open.set(false);
        return;
      }
      try {
        const notices = await this.api.get<Notice[]>('/notifications');
        this.notices.set(notices);
        const latest = notices[0];
        // The first load isn't news, so it stays quiet.
        if (this.newest !== null && latest && latest.id > this.newest) this.toast.show(latest.message);
        this.newest = latest?.id ?? 0;
      } catch {
        // The next round tries again.
      }
    }, 4);
  }

  protected async toggle() {
    this.open.update((v) => !v);
    if (this.open() && this.unseen()) {
      try {
        await this.api.post('/notifications/seen');
        this.notices.update((all) => all.map((n) => ({ ...n, seen: true })));
      } catch {
        // They stay marked as new.
      }
    }
  }
}
