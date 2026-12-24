// Adds demo accounts, restaurants and menus through the real API. For local use only.
//   node --env-file=.env scripts/seed.mjs
import { adminLogin, call, ok } from './api.mjs';

const password = process.env.DEMO_PASSWORD;
if (!password) throw new Error('Set DEMO_PASSWORD (10 characters or more) in .env');

async function account(name, email, role) {
  const made = await call('POST', '/api/auth/register', { body: { name, email, password, role } });
  if (made.status === 409) return ok('POST', '/api/auth/login', { body: { email, password } });
  if (made.status >= 300) throw new Error(`Could not register ${email}: ${JSON.stringify(made.data)}`);
  return made.data;
}

const restaurants = [
  ['Amma Tiffins', 'amma@demo.local', 'South Indian', 'T. Nagar', 15, [
    ['Ghee roast dosa', 'Crisp dosa with sambar and three chutneys', 110, true, 'Dosas'],
    ['Masala dosa', 'Filled with potato and onion', 95, true, 'Dosas'],
    ['Idli and vada plate', 'Two idlis and one medu vada', 70, true, 'Tiffins'],
    ['Pesarattu upma', 'Green gram dosa filled with upma', 120, true, 'Dosas'],
    ['Filter coffee', 'Strong decoction with hot milk', 40, true, 'Drinks']]],
  ['Godavari Ruchulu', 'godavari@demo.local', 'Andhra', 'Velachery', 25, [
    ['Chicken biryani', 'Long-grain rice with a spicy masala', 260, false, 'Biryani'],
    ['Gongura mutton', 'Slow-cooked with sorrel leaves', 340, false, 'Curries'],
    ['Andhra veg meals', 'Rice, pappu, pulusu, curry and curd', 180, true, 'Meals'],
    ['Royyala vepudu', 'Dry-fried prawns with curry leaves', 320, false, 'Starters']]],
  ['Tandoor Junction', 'tandoor@demo.local', 'North Indian', 'Adyar', 20, [
    ['Paneer butter masala', 'Paneer in a tomato and cashew gravy', 220, true, 'Curries'],
    ['Butter naan', 'Baked in the tandoor', 50, true, 'Breads'],
    ['Dal makhani', 'Black lentils simmered overnight', 190, true, 'Curries'],
    ['Tandoori chicken, half', 'Marinated in yoghurt and spices', 280, false, 'Starters']]],
  ['Paradise Pulao House', 'pulao@demo.local', 'Hyderabadi', 'Anna Nagar', 30, [
    ['Mutton biryani', 'Slow-cooked in a sealed pot', 330, false, 'Biryani'],
    ['Veg biryani', 'With mint, saffron and fried onion', 210, true, 'Biryani'],
    ['Chicken 65', 'Spicy fried chicken with curry leaves', 230, false, 'Starters'],
    ['Sweet lassi', 'Thick yoghurt drink', 80, true, 'Drinks']]],
  ['Green Leaf Meals', 'greenleaf@demo.local', 'South Indian', 'Mylapore', 15, [
    ['Full meals', 'Rice, sambar, rasam, two curries, curd and appalam', 160, true, 'Meals'],
    ['Curd rice', 'With pomegranate and tempered mustard', 90, true, 'Meals'],
    ['Onion uttapam', 'Thick dosa topped with onion', 100, true, 'Dosas'],
    ['Masala tea', 'With ginger and cardamom', 30, true, 'Drinks']]],
];

const offers = [
  { code: 'WELCOME50', percent: 50, maxDiscountPaise: 10_000, minItemsPaise: 15_000, firstOrderOnly: true, active: true },
  { code: 'FEAST20', percent: 20, maxDiscountPaise: 8_000, minItemsPaise: 30_000, firstOrderOnly: false, active: true },
];

const admin = await adminLogin();
for (const offer of offers) await ok('POST', '/api/orders/admin/offers', { token: admin.accessToken, body: offer });
for (const [name, email, cuisine, area, prepMinutes, menu] of restaurants) {
  const owner = await account(`${name} owner`, email, 'RESTAURANT');
  const token = owner.accessToken;
  const mine = await ok('PUT', '/api/restaurants/mine', { token, body: { name, cuisine, area, prepMinutes } });
  for (const [item, description, rupees, veg, category] of menu) {
    const body = { name: item, description, category, pricePaise: rupees * 100, veg, available: true };
    const existing = mine.items.find((i) => i.name === item);
    await ok(existing ? 'PUT' : 'POST', '/api/restaurants/mine/menu' + (existing ? '/' + existing.id : ''), { token, body });
  }
  await ok('POST', '/api/restaurants/mine/open', { token, body: { open: true } });
  await ok('POST', `/api/restaurants/admin/${mine.restaurant.id}/approval`,
    { token: admin.accessToken, body: { approved: true } });
}
await account('Demo Customer', 'customer@demo.local', 'CUSTOMER');
await account('Demo Partner', 'partner@demo.local', 'PARTNER');
console.log('Ready. Log in with your DEMO_PASSWORD as:');
for (const email of ['customer@demo.local', 'partner@demo.local', ...restaurants.map((r) => r[1])]) console.log('  ' + email);
