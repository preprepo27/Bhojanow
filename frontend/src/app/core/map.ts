import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal } from '@angular/core';
import * as L from 'leaflet';
import { AREAS, Point } from './place';

/** A dot shows its name only when pointed at or tapped, for maps with many pins. */
export interface Pin extends Point { id: string; kind: 'shop' | 'dot' | 'home' | 'rider'; name: string; movable?: boolean }

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const GLIDE_MS = 2500;

/** An OpenStreetMap map with pins. It moves to fit the pins when they change, and then leaves the view alone. */
@Component({
  selector: 'app-map',
  template: '',
  host: { class: 'map', role: 'region', 'aria-label': 'Map' },
})
export class MapView {
  readonly pins = input<Pin[]>([]);
  /** When true, a tap on the map or a dragged pin reports a new position. */
  readonly pick = input(false);
  readonly moved = output<Point>();
  readonly chosen = output<string>();

  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly map = signal<L.Map | null>(null);
  private readonly markers = new Map<string, L.Marker>();
  private readonly glides = new Map<string, number>();
  private shown = '';

  constructor() {
    const resized = new ResizeObserver(() => this.map()?.invalidateSize());
    afterNextRender(() => {
      const map = L.map(this.element, { center: AREAS[0], zoom: 13, scrollWheelZoom: false });
      map.attributionControl.setPrefix('Leaflet');
      L.tileLayer(TILES, {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        // OpenStreetMap asks to know which site is using its tiles.
        referrerPolicy: 'strict-origin-when-cross-origin',
      }).addTo(map);
      map.on('click', (e: L.LeafletMouseEvent) => this.report(e.latlng));
      resized.observe(this.element);
      this.map.set(map);
    });
    effect(() => {
      const map = this.map();
      const pins = this.pins();
      if (map) this.draw(map, pins);
    });
    inject(DestroyRef).onDestroy(() => {
      resized.disconnect();
      this.glides.forEach((frame) => cancelAnimationFrame(frame));
      this.map()?.remove();
    });
  }

  private report(at: L.LatLng) {
    if (!this.pick()) return;
    const { lat, lng } = at.wrap();
    this.moved.emit({ lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
  }

  private draw(map: L.Map, pins: Pin[]) {
    for (const [id, marker] of this.markers) {
      if (!pins.some((p) => p.id === id)) {
        cancelAnimationFrame(this.glides.get(id) ?? 0);
        marker.remove();
        this.markers.delete(id);
      }
    }
    for (const pin of pins) {
      const marker = this.markers.get(pin.id);
      if (!marker) this.markers.set(pin.id, this.add(map, pin));
      else if (pin.kind === 'rider') this.glide(pin, marker);
      else marker.setLatLng(pin);
    }
    const ids = pins.map((p) => p.id).sort().join();
    if (!pins.length) return;
    if (ids !== this.shown) {
      this.shown = ids;
      map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [44, 44], maxZoom: 15, animate: false });
    } else if (pins.length === 1 && !map.getBounds().contains(pins[0])) {
      map.panTo(pins[0]);
    }
  }

  private add(map: L.Map, pin: Pin): L.Marker {
    // An element with textContent, never HTML text: restaurant names are written by their owners.
    const face = document.createElement('span');
    face.textContent = pin.name;
    face.dataset['name'] = pin.name;
    const icon = L.divIcon({ className: 'pin ' + pin.kind, html: face, iconSize: [0, 0] });
    const marker = L.marker(pin, {
      icon, draggable: !!pin.movable, title: pin.name, zIndexOffset: pin.kind === 'home' || pin.kind === 'rider' ? 1000 : 0,
    }).addTo(map);
    marker.on('dragend', () => this.report(marker.getLatLng()));
    marker.on('click', () => this.chosen.emit(pin.id));
    return marker;
  }

  /** Positions arrive every few seconds, so the pin slides between them instead of jumping. */
  private glide(pin: Pin, marker: L.Marker) {
    const from = marker.getLatLng();
    cancelAnimationFrame(this.glides.get(pin.id) ?? 0);
    if (from.equals(pin) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      marker.setLatLng(pin);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, Math.max(0, now - start) / GLIDE_MS);
      marker.setLatLng([from.lat + (pin.lat - from.lat) * part, from.lng + (pin.lng - from.lng) * part]);
      if (part < 1) this.glides.set(pin.id, requestAnimationFrame(step));
    };
    this.glides.set(pin.id, requestAnimationFrame(step));
  }
}
