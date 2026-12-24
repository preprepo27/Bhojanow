import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Role, SessionData } from './models';

const KEY = 'bhojanow.session';
export const HOME: Record<Role, string> = {
  CUSTOMER: '/', RESTAURANT: '/kitchen', PARTNER: '/deliveries', ADMIN: '/admin',
};

/** Who is logged in. Tokens live in localStorage; see docs/architecture.md for that trade-off. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private refreshing: Promise<boolean> | null = null;

  readonly data = signal<SessionData | null>(read());
  readonly user = computed(() => this.data()?.user ?? null);
  readonly role = computed(() => this.data()?.user.role ?? null);

  async login(email: string, password: string) {
    this.save(await firstValueFrom(this.http.post<SessionData>('/api/auth/login', { email, password })));
  }

  async register(name: string, email: string, password: string, role: Role) {
    this.save(await firstValueFrom(this.http.post<SessionData>('/api/auth/register', { name, email, password, role })));
  }

  logout() {
    const refreshToken = this.data()?.refreshToken;
    if (refreshToken) {
      this.http.post('/api/auth/logout', { refreshToken }).subscribe({ error: () => undefined });
    }
    this.save(null);
    void this.router.navigateByUrl('/login');
  }

  /** Several requests can fail together; they all share one refresh. */
  refresh(): Promise<boolean> {
    this.refreshing ??= this.doRefresh().finally(() => (this.refreshing = null));
    return this.refreshing;
  }

  private async doRefresh(): Promise<boolean> {
    const current = this.data();
    const stored = read();
    if (stored && current && stored.refreshToken !== current.refreshToken) {
      this.data.set(stored); // Another tab has already refreshed.
      return true;
    }
    try {
      const refreshToken = current?.refreshToken ?? '';
      this.save(await firstValueFrom(this.http.post<SessionData>('/api/auth/refresh', { refreshToken })));
      return true;
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.save(null);
        void this.router.navigateByUrl('/login');
      }
      return false;
    }
  }

  private save(data: SessionData | null) {
    this.data.set(data);
    if (data) {
      localStorage.setItem(KEY, JSON.stringify(data));
    } else {
      localStorage.removeItem(KEY);
    }
  }
}

function read(): SessionData | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as SessionData | null;
  } catch {
    return null;
  }
}
