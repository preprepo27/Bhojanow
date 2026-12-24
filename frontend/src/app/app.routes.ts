import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Role } from './core/models';
import { HOME, Session } from './core/session';

/** Only a convenience. The services make the real decision on every request. */
const only = (role: Role): CanActivateFn => () => {
  const mine = inject(Session).role();
  return mine === role || inject(Router).parseUrl(mine ? HOME[mine] : '/login');
};

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/browse').then((m) => m.Browse) },
  { path: 'location', loadComponent: () => import('./pages/location').then((m) => m.LocationPage) },
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  { path: 'restaurants/:id', loadComponent: () => import('./pages/restaurant').then((m) => m.RestaurantPage) },
  { path: 'checkout', canActivate: [only('CUSTOMER')], loadComponent: () => import('./pages/checkout').then((m) => m.Checkout) },
  { path: 'orders', canActivate: [only('CUSTOMER')], loadComponent: () => import('./pages/orders').then((m) => m.OrdersPage) },
  { path: 'orders/:id', canActivate: [only('CUSTOMER')], loadComponent: () => import('./pages/order').then((m) => m.OrderPage) },
  { path: 'kitchen', canActivate: [only('RESTAURANT')], loadComponent: () => import('./pages/kitchen').then((m) => m.Kitchen) },
  { path: 'menu', canActivate: [only('RESTAURANT')], loadComponent: () => import('./pages/menu-editor').then((m) => m.MenuEditor) },
  { path: 'deliveries', canActivate: [only('PARTNER')], loadComponent: () => import('./pages/deliveries').then((m) => m.Deliveries) },
  { path: 'admin', canActivate: [only('ADMIN')], loadComponent: () => import('./pages/admin').then((m) => m.Admin) },
  { path: 'credits', loadComponent: () => import('./pages/credits').then((m) => m.Credits) },
  { path: '**', redirectTo: '' },
];
