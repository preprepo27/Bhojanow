// Walks real orders through the running system and checks the result. Creates its own accounts.
//   node --env-file=.env scripts/e2e.mjs
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { adminLogin, call, ok, until } from './api.mjs';

const run = randomUUID().slice(0, 8);
const join = (name, role) => ok('POST', '/api/auth/register',
  { body: { name, email: `${name}-${run}@test.local`, password: randomUUID(), role } });
const step = (text) => console.log('  ok  ' + text);

const admin = (await adminLogin()).accessToken;
const customer = await join('customer', 'CUSTOMER');
const stranger = await join('stranger', 'CUSTOMER');
const owner = (await join('owner', 'RESTAURANT')).accessToken;
const partner = (await join('partner', 'PARTNER')).accessToken;
const rival = (await join('rival', 'PARTNER')).accessToken;
const buyer = customer.accessToken;

// Restaurant setup
const { restaurant } = await ok('PUT', '/api/restaurants/mine',
  { token: owner, body: { name: `Test kitchen ${run}`, cuisine: 'Test', area: 'Test' } });
const { items: [dosa] } = await ok('POST', '/api/restaurants/mine/menu',
  { token: owner, body: { name: 'Dosa', description: '', pricePaise: 10_000, veg: true, available: true } });
await ok('POST', '/api/restaurants/mine/open', { token: owner, body: { open: true } });
assert.equal((await call('GET', `/api/restaurants/${restaurant.id}`)).status, 404);
await ok('POST', `/api/restaurants/admin/${restaurant.id}/approval`, { token: admin, body: { approved: true } });
assert.equal((await ok('GET', `/api/restaurants?q=${run}`)).length, 1);
step('a restaurant appears only after approval');

const order = (key, method = 'UPI', quantity = 2) => call('POST', '/api/orders', {
  token: buyer, headers: { 'Idempotency-Key': key },
  body: { restaurantId: restaurant.id, address: '1 Test Street', paymentMethod: method, items: [{ itemId: dosa.id, quantity }] },
});
const view = (id) => ok('GET', `/api/orders/${id}`, { token: buyer });
const reaches = (id, status) => until(`order to be ${status}`, async () => (await view(id)).order.status === status);
const kitchen = (id, action) => until(`kitchen to ${action}`, async () =>
  (await call('POST', `/api/restaurants/mine/orders/${id}/${action}`, { token: owner })).status < 300);
const deliver = (id, action, token = partner) => call('POST', `/api/deliveries/${id}/${action}`, { token });

// Double tap
const key = randomUUID();
const taps = await Promise.all([order(key), order(key), order(key)]);
taps.forEach((t) => assert.equal(t.status, 200, JSON.stringify(t.data)));
const id = taps[0].data.order.id;
assert.equal(new Set(taps.map((t) => t.data.order.id)).size, 1);
assert.equal(taps[0].data.order.totalPaise, 23_000);
assert.equal((await order(key, 'UPI', 3)).status, 409);
step('three taps make one order, and a reused key with different items is refused');

// Permissions
assert.equal((await call('GET', `/api/orders/${id}`, { token: stranger.accessToken })).status, 404);
assert.equal((await call('GET', '/api/orders/admin/latest', { token: buyer })).status, 403);
assert.equal((await call('GET', '/api/orders')).status, 401);
assert.equal((await call('GET', `/internal/restaurants/${restaurant.id}`)).status, 404);
step('orders are private and admin pages are closed to others');

// Happy path
await reaches(id, 'PAID');
await kitchen(id, 'accept');
await until('the delivery to open', async () =>
  (await ok('GET', '/api/deliveries/open', { token: partner })).some((d) => d.orderId === id));
const race = await Promise.all([deliver(id, 'accept', partner), deliver(id, 'accept', rival)]);
assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
const winner = race[0].status === 200 ? partner : rival;
step('two partners tap accept and only one gets the delivery');

assert.equal((await deliver(id, 'pick-up', winner)).status, 409);
await kitchen(id, 'ready');
await until('pick-up', async () => (await deliver(id, 'pick-up', winner)).status < 300);
assert.equal((await deliver(id, 'deliver', winner)).status, 200);
await reaches(id, 'DELIVERED');
const done = await view(id);
assert.deepEqual(done.history.map((h) => h.status), ['CREATED', 'PAID', 'ACCEPTED', 'READY', 'PICKED_UP', 'DELIVERED']);
assert.equal((await ok('GET', '/api/deliveries/earnings', { token: winner })).totalPaise, 3_000);
await until('five notifications', async () =>
  (await ok('GET', '/api/notifications', { token: buyer })).filter((n) => n.orderId === id).length === 5);
step('the order is delivered, the partner is paid and the customer is told at each step');

// Declined payment
const declined = (await order(randomUUID(), 'TEST_DECLINE')).data.order.id;
await reaches(declined, 'CANCELLED');
assert.equal((await view(declined)).order.refundStatus, 'NONE');
step('a declined payment cancels the order without a refund');

// Rejection
const rejected = (await order(randomUUID())).data.order.id;
await kitchen(rejected, 'reject');
await until('the refund', async () => (await view(rejected)).order.refundStatus === 'DONE');
assert.equal((await view(rejected)).order.status, 'CANCELLED');
step('a rejected order is refunded');

// Support cancels while a partner is on the way
const stopped = (await order(randomUUID())).data.order.id;
await kitchen(stopped, 'accept');
await until('a partner to accept', async () => (await deliver(stopped, 'accept')).status < 300);
assert.equal((await call('POST', `/api/orders/${stopped}/cancel`, { token: buyer })).status, 409);
await ok('POST', `/api/orders/admin/${stopped}/cancel`, { token: admin });
await until('the refund', async () => (await view(stopped)).order.refundStatus === 'DONE');
await until('the delivery to be cancelled', async () =>
  (await ok('GET', '/api/deliveries/mine', { token: partner })).find((d) => d.orderId === stopped)?.status === 'CANCELLED');
step('support can cancel an accepted order; the kitchen, partner and payment all follow');

// Login tokens
const { refreshToken } = customer;
await ok('POST', '/api/auth/refresh', { body: { refreshToken } });
assert.equal((await call('POST', '/api/auth/refresh', { body: { refreshToken } })).status, 401);
step('a refresh token works once');

assert.equal((await ok('GET', '/api/payments/totals', { token: admin })).ledgerSumPaise, 0);
step('the ledger adds up to zero');
console.log('All checks passed.');
