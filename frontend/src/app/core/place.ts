import { Injectable, effect, signal } from '@angular/core';
import { Restaurant } from './models';

export interface Point { lat: number; lng: number }
export interface Place extends Point { label: string }

const KEY = 'bhojanow.place';
/** The order service has the final say on distance; this only decides what the page shows. */
const MAX_KM = 10;

export const AREAS: Place[] = [
  { label: 'Sholinganallur', lat: 12.901, lng: 80.2281 },
  { label: 'Karapakkam', lat: 12.9182, lng: 80.232 },
  { label: 'Semmancheri', lat: 12.8632, lng: 80.2272 },
  { label: 'Perumbakkam', lat: 12.9064, lng: 80.1983 },
  { label: 'Injambakkam', lat: 12.9169, lng: 80.251 },
  { label: 'Navalur', lat: 12.845, lng: 80.226 },
  { label: 'Velachery', lat: 12.9756, lng: 80.2207 },
  { label: 'Adyar', lat: 13.0064, lng: 80.2574 },
  { label: 'Mylapore', lat: 13.0339, lng: 80.2699 },
  { label: 'T. Nagar', lat: 13.0418, lng: 80.2341 },
  { label: 'Anna Nagar', lat: 13.085, lng: 80.2101 },
];

/** Where the customer wants food delivered. Kept only in this browser until an order is placed. */
@Injectable({ providedIn: 'root' })
export class Places {
  readonly here = signal<Place | null>(read());

  constructor() {
    effect(() => localStorage.setItem(KEY, JSON.stringify(this.here())));
  }

  set(point: Point) {
    const { lat, lng } = point;
    const nearest = AREAS.map((a) => ({ label: a.label, km: roadKm(a, point) })).sort((a, b) => a.km - b.km)[0];
    this.here.set({ lat, lng, label: nearest.km < 0.1 ? nearest.label : nearest.km < 5 ? 'Near ' + nearest.label : 'Pinned location' });
  }

  /** Null until both the customer and the restaurant have a position. */
  km(restaurant: Restaurant): number | null {
    const from = position(restaurant);
    const to = this.here();
    return from && to ? roadKm(from, to) : null;
  }

  minutes(restaurant: Restaurant): number {
    const km = this.km(restaurant);
    return km === null ? restaurant.etaMinutes : restaurant.prepMinutes + 5 + Math.ceil(km * 3);
  }

  tooFar(restaurant: Restaurant): boolean {
    return (this.km(restaurant) ?? 0) > MAX_KM;
  }
}

export function position(r: { lat: number | null; lng: number | null }): Point | null {
  return r.lat == null || r.lng == null ? null : { lat: r.lat, lng: r.lng };
}

/** Straight-line distance times 1.3, the same estimate the order service uses. */
export function roadKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
}

/** Asks the browser, which asks the person. The message in a failure is written for people. */
export function locate(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser can't share its location. Tap the map instead."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? 'Location is blocked for this site. Allow it in the browser, or tap the map instead.'
        : "Your location couldn't be found. Tap the map instead.")),
      { enableHighAccuracy: true, timeout: 10_000 });
  });
}

function read(): Place | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Place | null;
  } catch {
    return null;
  }
}
