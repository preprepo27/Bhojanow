import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Api, poller } from './core/api';
import { Cart } from './core/cart';
import { Notice } from './core/models';
import { Session } from './core/session';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe],
  template: `
    <header class="top">
      <div class="wrap bar">
        <a class="brand" routerLink="/"><img src="leaf.svg" alt="" width="36" height="36">Bhojanow</a>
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
              @if (session.user()) { <a routerLink="/orders" routerLinkActive="on">My orders</a> }
              @if (cart.count()) { <a routerLink="/checkout" routerLinkActive="on" class="cart">Cart, {{ cart.count() }}</a> }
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
            <a routerLink="/login">Log in</a>
          }
        </div>
      </div>
      @if (open() && session.user()) {
        <div class="wrap"><div class="updates">
          @for (n of notices(); track n.id) {
            <p>{{ n.message }} <small>{{ n.createdAt | date: 'd MMM, h:mm a' }}</small></p>
          } @empty { <p>No updates yet.</p> }
        </div></div>
      }
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {
  protected readonly session = inject(Session);
  protected readonly cart = inject(Cart);
  private readonly api = inject(Api);

  protected readonly open = signal(false);
  protected readonly notices = signal<Notice[]>([]);
  protected readonly unseen = computed(() => this.notices().filter((n) => !n.seen).length);

  constructor() {
    poller()(async () => {
      if (!this.session.user()) {
        this.notices.set([]);
        this.open.set(false);
        return;
      }
      try {
        this.notices.set(await this.api.get<Notice[]>('/notifications'));
      } catch {
        // The next round tries again.
      }
    }, 8);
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
