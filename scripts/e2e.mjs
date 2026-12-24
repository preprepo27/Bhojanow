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
  { token: owner, body: { name: `Test kitchen ${run}`, cuisine: 'Test', area: 'Test', prepMinutes: 10, lat: 12.9004, lng: 80.2281 } });
const { items: [dosa] } = await ok('POST', '/api/restaurants/mine/menu',
  { token: owner, body: { name: 'Dosa', description: '', category: 'Tiffin', pricePaise: 10_000, veg: true, available: true } });
await ok('POST', '/api/restaurants/mine/open', { token: owner, body: { open: true } });
assert.equal((await call('GET', `/api/restaurants/${restaurant.id}`)).status, 404);
await ok('POST', `/api/restaurants/admin/${restaurant.id}/approval`, { token: admin, body: { approved: true } });
assert.equal((await ok('GET', `/api/restaurants?q=${run}`)).length, 1);
step('a restaurant appears only after approval');

const offer = `T${run.toUpperCase()}`;
await ok('POST', '/api/orders/admin/offers', { token: admin,
  body: { code: offer, percent: 50, maxDiscountPaise: 8_000, minItemsPaise: 15_000, firstOrderOnly: false, active: true } });

const near = { lat: 12.9146, lng: 80.2302 };
const order = (key, method = 'UPI', quantity = 2, offerCode = null, place = near) => call('POST', '/api/orders', {
  token: buyer, headers: { 'Idempotency-Key': key },
  body: { restaurantId: restaurant.id, address: '1 Test Street', place, paymentMethod: method, offerCode, items: [{ itemId: dosa.id, quantity }] },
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

// Live location
const loser = winner === partner ? rival : partner;
const here = { lat: 12.905, lng: 80.229 };
const locate = (token, body = here) => call('POST', `/api/deliveries/${id}/location`, { token, body });
const track = (token) => call('GET', `/api/deliveries/${id}/track`, { token });
assert.equal((await locate(loser)).status, 409);
assert.equal((await locate(winner, { lat: 200, lng: 0 })).status, 400);
assert.equal((await locate(winner)).status, 200);
const seen = await track(buyer);
assert.deepEqual([seen.data.partnerLat, seen.data.partnerLng, seen.data.dropLat], [here.lat, here.lng, near.lat]);
assert.equal((await track(stranger.accessToken)).status, 404);
assert.equal((await track(loser)).status, 403);
step('only the customer sees the partner on the map, and only that partner can move the pin');
await kitchen(id, 'ready');
await until('pick-up', async () => (await deliver(id, 'pick-up', winner)).status < 300);
assert.equal((await deliver(id, 'deliver', winner)).status, 200);
await reaches(id, 'DELIVERED');
assert.equal((await track(buyer)).data.partnerLat, null);
const done = await view(id);
assert.deepEqual(done.history.map((h) => h.status), ['CREATED', 'PAID', 'ACCEPTED', 'READY', 'PICKED_UP', 'DELIVERED']);
assert.equal((await ok('GET', '/api/deliveries/earnings', { token: winner })).totalPaise, 3_000);
await until('five notifications', async () =>
  (await ok('GET', '/api/notifications', { token: buyer })).filter((n) => n.orderId === id).length === 5);
step('the order is delivered, the partner is paid and the customer is told at each step');

// Ratings
const rate = (stars, token = buyer) => call('POST', `/api/orders/${id}/rating`, { token, body: { stars, comment: 'Crisp!' } });
assert.equal((await rate(5, stranger.accessToken)).status, 409);
assert.deepEqual((await Promise.all([rate(4), rate(4)])).map((r) => r.status).sort(), [200, 409]);
const rated = await until('the rating to show', async () => {
  const [found] = await ok('GET', `/api/restaurants?q=${run}`);
  return found.ratingCount === 1 && found;
});
assert.deepEqual([rated.rating, rated.pureVeg, rated.etaMinutes, rated.fromPaise], [4, true, 25, 10_000]);
assert.equal((await ok('GET', `/api/restaurants/${restaurant.id}/reviews`))[0].comment, 'Crisp!');
const { items: [sold] } = await ok('GET', '/api/restaurants/mine', { token: owner });
assert.equal(sold.sold, 2);
step('a delivered order can be rated once, and the restaurant shows the rating and what sold');

// Favourites
await ok('POST', `/api/restaurants/${restaurant.id}/favourite`, { token: buyer });
await ok('POST', `/api/restaurants/${restaurant.id}/favourite`, { token: buyer });
assert.deepEqual(await ok('GET', '/api/restaurants/favourites', { token: buyer }), [restaurant.id]);
await ok('DELETE', `/api/restaurants/${restaurant.id}/favourite`, { token: buyer });
assert.deepEqual(await ok('GET', '/api/restaurants/favourites', { token: buyer }), []);
step('favourites can be added and removed');

// Offers
const quote = (quantity, offerCode, place = near) => ok('POST', '/api/orders/quote',
  { token: buyer, body: { restaurantId: restaurant.id, place, offerCode, items: [{ itemId: dosa.id, quantity }] } });
assert.equal((await quote(1, offer)).discountPaise, 0);
assert.match((await quote(1, offer)).offerProblem, /50 more/);
assert.deepEqual([(await quote(2, offer.toLowerCase())).discountPaise, (await quote(2, offer)).totalPaise], [8_000, 15_000]);
assert.ok((await ok('GET', '/api/orders/offers')).some((o) => o.code === offer));
const both = await Promise.all([order(randomUUID(), 'UPI', 2, offer), order(randomUUID(), 'UPI', 2, offer)]);
assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], JSON.stringify(both.map((r) => r.data)));
const saved = both.find((r) => r.status === 200).data.order;
assert.equal(saved.totalPaise, 15_000);
assert.match((await quote(2, offer)).offerProblem, /already used/);
await kitchen(saved.id, 'reject');
await until('the refund', async () => (await view(saved.id)).order.refundStatus === 'DONE');
assert.equal((await quote(2, offer)).discountPaise, 8_000);
const keyed = randomUUID();
const twice = await Promise.all([0, 5, 10, 20].map(async (wait) => {
  await new Promise((r) => setTimeout(r, wait)); // Slightly apart, the way real double taps arrive.
  return order(keyed, 'UPI', 2, offer);
}));
twice.forEach((r) => assert.equal(r.status, 200, JSON.stringify(r.data)));
assert.equal(new Set(twice.map((r) => r.data.order.id)).size, 1);
await ok('POST', '/api/orders/admin/offers', { token: admin,
  body: { code: offer, percent: 50, maxDiscountPaise: 8_000, minItemsPaise: 15_000, firstOrderOnly: false, active: false } });
assert.equal((await quote(2, offer)).discountPaise, 0);
step('an offer works once per customer, even at the same moment, and a cancelled order gives it back');

// Distance
const far = { lat: 13.085, lng: 80.2101 };
const tooFar = await order(randomUUID(), 'UPI', 2, null, far);
assert.equal(tooFar.status, 409);
assert.match(tooFar.data.detail, /delivers up to 10 km/);
assert.equal((await order(randomUUID(), 'UPI', 2, null, null)).status, 400);
const [short, long] = [await quote(2, null), await quote(2, null, { lat: 12.93, lng: 80.232 })];
assert.deepEqual([short.deliveryFeePaise, long.deliveryFeePaise], [3_000, 4_600]);
assert.ok(long.etaMinutes > short.etaMinutes);
step('distance sets the fee and the time, and addresses out of range are refused');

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
const cookieOf = (answer) => answer.headers.get('set-cookie');
const account = { name: 'Token test', email: `token-${run}@test.local`, password: randomUUID(), role: 'CUSTOMER' };
const signedUp = await call('POST', '/api/auth/register', { body: account });
assert.match(cookieOf(signedUp), /HttpOnly/i);
assert.match(cookieOf(signedUp), /SameSite=Strict/i);
assert.equal(signedUp.data.refreshToken, undefined);
const Cookie = cookieOf(signedUp).split(';')[0];
assert.ok((await ok('POST', '/api/auth/refresh', { headers: { Cookie } })).accessToken);
assert.equal((await call('POST', '/api/auth/refresh', { headers: { Cookie } })).status, 401);
assert.equal((await call('POST', '/api/auth/refresh')).status, 401);
step('the refresh token is hidden from page scripts and works once');

const attempt = async (password) => (await call('POST', '/api/auth/login', { body: { email: account.email, password } })).status;
assert.equal(await attempt(account.password), 200);
for (let i = 0; i < 5; i++) assert.equal(await attempt('wrong password'), 401);
assert.equal(await attempt(account.password), 429);
step('five wrong passwords lock the account for a while');

// Photos
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const upload = (body, token = owner, type = 'image/png') => call('PUT', `/api/restaurants/mine/menu/${dosa.id}/photo?credit=Tester`,
  { token, body, raw: true, headers: { 'Content-Type': type } });
const photo = await upload(pixel);
assert.equal(photo.status, 200, JSON.stringify(photo.data));
const picture = await call('GET', `/api/restaurants/photos/${photo.data.photoId}`);
assert.equal(picture.headers.get('content-type'), 'image/jpeg');
assert.match(picture.headers.get('cache-control'), /immutable/);
assert.equal((await upload(Buffer.from('<script>'))).status, 422);
assert.equal((await upload(pixel, buyer)).status, 403);
assert.ok((await upload(pixel)).data.photoId);
assert.equal((await call('GET', `/api/restaurants/photos/${photo.data.photoId}`)).status, 404);
step('dish photos are checked, redrawn as JPEG and replaced cleanly');

assert.equal((await ok('GET', '/api/payments/totals', { token: admin })).ledgerSumPaise, 0);
step('the ledger adds up to zero');
console.log('All checks passed.');
