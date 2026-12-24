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
  ['Amma Tiffins', 'amma@demo.local', 'South Indian', 'T. Nagar', [
    ['Ghee roast dosa', 'Crisp dosa with sambar and three chutneys', 110, true],
    ['Idli and vada plate', 'Two idlis and one medu vada', 70, true],
    ['Pesarattu upma', 'Green gram dosa filled with upma', 120, true],
    ['Filter coffee', 'Strong decoction with hot milk', 40, true]]],
  ['Godavari Ruchulu', 'godavari@demo.local', 'Andhra', 'Velachery', [
    ['Chicken biryani', 'Long-grain rice with a spicy masala', 260, false],
    ['Gongura mutton', 'Slow-cooked with sorrel leaves', 340, false],
    ['Andhra veg meals', 'Rice, pappu, pulusu, curry and curd', 180, true],
    ['Royyala vepudu', 'Dry-fried prawns with curry leaves', 320, false]]],
  ['Tandoor Junction', 'tandoor@demo.local', 'North Indian', 'Adyar', [
    ['Paneer butter masala', 'Paneer in a tomato and cashew gravy', 220, true],
    ['Butter naan', 'Baked in the tandoor', 50, true],
    ['Dal makhani', 'Black lentils simmered overnight', 190, true],
    ['Tandoori chicken, half', 'Marinated in yoghurt and spices', 280, false]]],
];

const admin = await adminLogin();
for (const [name, email, cuisine, area, menu] of restaurants) {
  const owner = await account(`${name} owner`, email, 'RESTAURANT');
  const token = owner.accessToken;
  const mine = await ok('PUT', '/api/restaurants/mine', { token, body: { name, cuisine, area } });
  if (mine.items.length === 0) {
    for (const [item, description, rupees, veg] of menu) {
      await ok('POST', '/api/restaurants/mine/menu',
        { token, body: { name: item, description, pricePaise: rupees * 100, veg, available: true } });
    }
  }
  await ok('POST', '/api/restaurants/mine/open', { token, body: { open: true } });
  await ok('POST', `/api/restaurants/admin/${mine.restaurant.id}/approval`,
    { token: admin.accessToken, body: { approved: true } });
}
await account('Demo Customer', 'customer@demo.local', 'CUSTOMER');
await account('Demo Partner', 'partner@demo.local', 'PARTNER');
console.log('Ready. Log in with your DEMO_PASSWORD as:');
console.log('  customer@demo.local, amma@demo.local, godavari@demo.local, tandoor@demo.local, partner@demo.local');
