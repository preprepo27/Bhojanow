import { Injectable, signal } from '@angular/core';

/** One short message at the bottom of the screen. */
@Injectable({ providedIn: 'root' })
export class Toast {
  readonly message = signal('');
  private timer = 0;

  show(message: string) {
    this.message.set(message);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.message.set(''), 5000);
  }
}
