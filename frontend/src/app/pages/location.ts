import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MapView, Pin } from '../core/map';
import { AREAS, Places, Point, locate } from '../core/place';

@Component({
  selector: 'app-location',
  imports: [MapView],
  template: `
    <section class="wrap page narrow">
      <h1>Where should we deliver?</h1><p class="dim">Choose an area, then tap the map or drag the pin to your door.</p>
      <div class="chips areas" role="group" aria-label="Areas">
        <button type="button" [disabled]="busy()" (click)="find()">{{ busy() ? 'Finding you' : 'Use my location' }}</button>
        @for (a of areas; track a.label) {
          <button type="button" [class.on]="places.here()?.label === a.label" (click)="places.set(a)">{{ a.label }}</button>
        }
      </div>
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <app-map [pins]="pins()" [pick]="true" (moved)="move($event)" />
      <p><button class="primary" [disabled]="!places.here()" (click)="done()">{{ places.here() ? 'Deliver to: ' + places.here()?.label : 'Choose a place first' }}</button></p>
      <small>Your location stays in this browser. It is sent only when you check the price or place an order.</small>
    </section>
  `,
})
export class LocationPage {
  private readonly router = inject(Router);
  protected readonly places = inject(Places);
  protected readonly areas = AREAS;
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly pins = computed((): Pin[] => {
    const here = this.places.here();
    return here ? [{ id: 'home', kind: 'home', name: 'Deliver here', lat: here.lat, lng: here.lng, movable: true }] : [];
  });

  protected move(point: Point) {
    this.error.set('');
    this.places.set(point);
  }

  protected async find() {
    this.busy.set(true);
    try {
      this.move(await locate());
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected done() {
    void this.router.navigateByUrl('/');
  }
}
