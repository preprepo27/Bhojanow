import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

/** Thin promise wrapper, so pages can use async/await. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  get<T>(path: string, params: Record<string, string> = {}): Promise<T> {
    return firstValueFrom(this.http.get<T>('/api' + path, { params }));
  }

  post<T = void>(path: string, body: unknown = {}, headers: Record<string, string> = {}): Promise<T> {
    return firstValueFrom(this.http.post<T>('/api' + path, body, { headers }));
  }

  put<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.put<T>('/api' + path, body));
  }

  delete<T>(path: string): Promise<T> {
    return firstValueFrom(this.http.delete<T>('/api' + path));
  }
}

/** The services answer errors with a "detail" sentence written for people. */
export function problem(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return "Can't reach Bhojanow. Check your connection.";
    if (error.status === 400) return 'Some details are missing or not valid. Check the form.';
    const detail = (error.error as { detail?: string } | null)?.detail;
    if (detail) return detail;
    if (error.status === 429) return 'Too many requests. Wait a few seconds and try again.';
    if (error.status === 413) return 'Choose a photo smaller than 8 MB.';
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Call as a field in a component. The returned function runs a task now and every few seconds,
 * rests while the tab is hidden, and stops when the page closes.
 */
export function poller(): (task: () => Promise<void>, seconds?: number) => void {
  const destroy = inject(DestroyRef);
  return (task, seconds = 3) => {
    let busy = false;
    const tick = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        await task();
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), seconds * 1000);
    destroy.onDestroy(() => clearInterval(timer));
  };
}
