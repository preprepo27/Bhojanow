import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Role, SessionData } from './models';

/** Only says "someone logged in here before". It holds nothing secret. */
const FLAG = 'bhojanow.known';
const SIGNED_IN = 'yes';
const SIGNED_OUT = 'no';

export const HOME: Record<Role, string> = {
  CUSTOMER: '/', RESTAURANT: '/kitchen', PARTNER: '/deliveries', ADMIN: '/admin',
};

/**
 * Who is logged in. The access token stays in memory. The refresh token is in a cookie that scripts
 * can't read, so after a reload the page asks the server for a new access token.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private refreshing: Promise<boolean> | null = null;

  readonly data = signal<SessionData | null>(null);
  readonly user = computed(() => this.data()?.user ?? null);
  readonly role = computed(() => this.data()?.user.role ?? null);

  knownHere(): boolean {
    return localStorage.getItem(FLAG) !== null;
  }

  /** Runs once before the first page shows. */
  async restore(): Promise<void> {
    if (localStorage.getItem(FLAG) === SIGNED_IN) await this.refresh();
  }

  async login(email: string, password: string) {
    this.save(await firstValueFrom(this.http.post<SessionData>('/api/auth/login', { email, password })));
  }

  async register(name: string, email: string, password: string, role: Role) {
    this.save(await firstValueFrom(this.http.post<SessionData>('/api/auth/register', { name, email, password, role })));
  }

  logout() {
    this.http.post('/api/auth/logout', {}).subscribe({ error: () => undefined });
    this.save(null);
    void this.router.navigateByUrl('/login');
  }

  /** Several requests can fail together; they all share one refresh. */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.takeTurns(() => this.askAgain()).finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  /** Each refresh replaces the cookie, so two tabs must not refresh at the same moment. */
  private async takeTurns(task: () => Promise<boolean>): Promise<boolean> {
    return navigator.locks ? await navigator.locks.request('bhojanow.refresh', task) : await task();
  }

  private async askAgain(): Promise<boolean> {
    try {
      this.save(await firstValueFrom(this.http.post<SessionData>('/api/auth/refresh', {})));
      return true;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        const wasIn = this.data() !== null;
        this.save(null);
        if (wasIn) void this.router.navigateByUrl('/login');
      }
      return false;
    }
  }

  private save(data: SessionData | null) {
    this.data.set(data);
    localStorage.setItem(FLAG, data ? SIGNED_IN : SIGNED_OUT);
  }
}
