import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, problem } from '../core/api';
import { MapView, Pin } from '../core/map';
import { Menu, MenuItem } from '../core/models';
import { photo } from '../core/photo';
import { Point, position } from '../core/place';
import { RupeesPipe } from '../core/rupees.pipe';

@Component({
  selector: 'app-menu-editor',
  imports: [FormsModule, MapView, RupeesPipe],
  template: `
    <section class="wrap page">
      <h1>{{ menu()?.restaurant?.name ?? 'Set up your restaurant' }}</h1>
      @if (menu(); as m) {
        @if (!m.restaurant.approved) { <p class="notice">Waiting for an admin to approve you. Customers can't see you yet.</p> }
        <p>
          <span class="tag" [class.good]="m.restaurant.open">{{ m.restaurant.open ? 'Open for orders' : 'Closed' }}</span>
          <button (click)="save('post', '/open', { open: !m.restaurant.open })">{{ m.restaurant.open ? 'Close for now' : 'Open for orders' }}</button>
        </p>
      }
      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      <div class="columns">
        <div>
          @if (menu(); as m) {
            <ul class="menu">
              @for (i of m.items; track i.id) {
                <li [class.closed]="!i.available">
                  <label class="photo-pick"><img [src]="photo(i.photoId)" alt="" width="88" height="66">
                    <span>{{ i.photoId ? 'Change' : 'Add photo' }}</span>
                    <input type="file" accept="image/jpeg,image/png" [attr.aria-label]="'Photo of ' + i.name" (change)="upload($event, '/menu/' + i.id)"></label>
                  <div><h2><span class="diet" [class.veg]="i.veg" role="img" [attr.aria-label]="i.veg ? 'Vegetarian' : 'Non-vegetarian'"></span>{{ i.name }}</h2><p>{{ i.category }}, {{ i.sold }} sold</p></div>
                  <strong>{{ i.pricePaise | rupees }}</strong>
                  <span class="actions">
                    <button (click)="toggle(i)">{{ i.available ? 'Mark sold out' : 'Back in stock' }}</button>
                    <button (click)="edit(i)">Edit</button>
                    <button (click)="deleting() === i.id ? remove(i) : deleting.set(i.id)">{{ deleting() === i.id ? 'Tap again to delete' : 'Delete' }}</button>
                  </span>
                </li>
              } @empty { <li>Your menu is empty. Add the first dish.</li> }
            </ul>
          }
        </div>
        <div class="stack">
          @if (menu()) {
            <form class="panel" ngNativeValidate (ngSubmit)="saveItem()">
              <h2>{{ editing() ? 'Edit dish' : 'Add a dish' }}</h2>
              <label>Name <input name="name" required maxlength="80" [(ngModel)]="name"></label>
              <label>Description <input name="description" maxlength="300" [(ngModel)]="description"></label>
              <label>Section <input name="category" required maxlength="40" placeholder="Dosas" [(ngModel)]="category"></label>
              <label>Price in rupees <input name="price" type="number" required min="1" max="10000" step="0.5" [(ngModel)]="rupees"></label>
              <label class="check"><input name="veg" type="checkbox" [(ngModel)]="veg"> Vegetarian</label>
              <button class="primary">{{ editing() ? 'Save dish' : 'Add dish' }}</button>
              @if (editing()) { <button type="button" (click)="reset()">Cancel</button> }
            </form>
          }
          <form class="panel" ngNativeValidate (ngSubmit)="saveDetails()">
            <h2>Restaurant details</h2>
            <label>Name <input name="place" required maxlength="80" [(ngModel)]="place"></label>
            <label>Cuisine <input name="cuisine" required maxlength="60" [(ngModel)]="cuisine"></label>
            <label>Area <input name="area" required maxlength="80" [(ngModel)]="area"></label>
            <label>Usual cooking time in minutes <input name="prep" type="number" required min="5" max="90" [(ngModel)]="prep"></label>
            <p class="dim">{{ at() ? 'Drag the pin to your entrance.' : 'Tap the map to show where you are, so nearby customers can find you.' }}</p>
            <app-map [pins]="pins()" [pick]="true" (moved)="at.set($event)" />
            @if (menu(); as m) {
              <label class="photo-pick wide"><img [src]="photo(m.restaurant.photoId)" alt="" width="320" height="180">
                <span>Change cover photo</span><input type="file" accept="image/jpeg,image/png" aria-label="Cover photo" (change)="upload($event, '')"></label>
            }
            <button [class.primary]="!menu()">Save details</button>
          </form>
        </div>
      </div>
    </section>
  `,
})
export class MenuEditor {
  private readonly api = inject(Api);
  protected readonly photo = photo;
  protected readonly menu = signal<Menu | null>(null);
  protected readonly error = signal('');
  protected readonly deleting = signal('');
  protected readonly editing = signal<MenuItem | null>(null);
  protected readonly name = signal('');
  protected readonly description = signal('');
  protected readonly rupees = signal<number | null>(null);
  protected readonly veg = signal(true);
  protected readonly place = signal('');
  protected readonly cuisine = signal('');
  protected readonly area = signal('');
  protected readonly prep = signal(20);
  protected readonly category = signal('');

  protected readonly at = signal<Point | null>(null);
  protected readonly pins = computed((): Pin[] => {
    const at = this.at();
    return at ? [{ id: 'shop', kind: 'shop', name: this.menu()?.restaurant?.name ?? 'Your restaurant', movable: true, ...at }] : [];
  });

  constructor() {
    void this.load();
  }

  private async load() {
    try {
      const menu = await this.api.get<Menu>('/restaurants/mine');
      this.menu.set(menu);
      this.place.set(menu.restaurant.name);
      this.cuisine.set(menu.restaurant.cuisine);
      this.area.set(menu.restaurant.area);
      this.prep.set(menu.restaurant.prepMinutes);
      this.at.set(position(menu.restaurant));
    } catch (e) {
      // 404 only means the owner hasn't set up a restaurant yet.
      if (!(e instanceof HttpErrorResponse && e.status === 404)) this.error.set(problem(e));
    }
  }

  protected async save(method: 'post' | 'put', path: string, body: unknown): Promise<boolean> {
    this.error.set('');
    try {
      this.menu.set(await this.api[method]<Menu>('/restaurants/mine' + path, body));
      return true;
    } catch (e) {
      this.error.set(problem(e));
      return false;
    }
  }

  protected saveDetails() {
    void this.save('put', '', {
      name: this.place(), cuisine: this.cuisine(), area: this.area(), prepMinutes: this.prep(), ...this.at(),
    });
  }

  protected async saveItem() {
    const item = this.editing();
    const body = {
      name: this.name(), description: this.description(), category: this.category(), veg: this.veg(),
      pricePaise: Math.round((this.rupees() ?? 0) * 100), available: item?.available ?? true,
    };
    if (await this.save(item ? 'put' : 'post', item ? '/menu/' + item.id : '/menu', body)) this.reset();
  }

  protected async upload(event: Event, path: string) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // So choosing the same file again still counts as a change.
    if (!file) return;
    this.error.set('');
    try {
      await this.api.put('/restaurants/mine' + path + '/photo', file);
      await this.load();
    } catch (e) {
      this.error.set(problem(e));
    }
  }

  protected toggle(item: MenuItem) {
    const { name, description, category, pricePaise, veg } = item;
    void this.save('put', '/menu/' + item.id, { name, description, category, pricePaise, veg, available: !item.available });
  }

  protected edit(item: MenuItem) {
    this.editing.set(item);
    this.name.set(item.name);
    this.description.set(item.description);
    this.category.set(item.category);
    this.rupees.set(item.pricePaise / 100);
    this.veg.set(item.veg);
  }

  protected reset() {
    this.editing.set(null);
    this.name.set('');
    this.description.set('');
    this.rupees.set(null);
    this.veg.set(true);
  }

  protected async remove(item: MenuItem) {
    this.error.set('');
    try {
      this.menu.set(await this.api.delete<Menu>('/restaurants/mine/menu/' + item.id));
      if (this.editing()?.id === item.id) this.reset();
    } catch (e) {
      this.error.set(problem(e));
    }
  }
}
