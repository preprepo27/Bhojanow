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
  ['Amma Tiffins', 'amma@demo.local', 'South Indian', 'T. Nagar', [13.0418, 80.2341], 15, [
    ['Ghee roast dosa', 'Crisp dosa with sambar and three chutneys', 110, true, 'Dosas'],
    ['Masala dosa', 'Filled with potato and onion', 95, true, 'Dosas'],
    ['Idli and vada plate', 'Two idlis and one medu vada', 70, true, 'Tiffins'],
    ['Pesarattu upma', 'Green gram dosa filled with upma', 120, true, 'Dosas'],
    ['Filter coffee', 'Strong decoction with hot milk', 40, true, 'Drinks']]],
  ['Godavari Ruchulu', 'godavari@demo.local', 'Andhra', 'Velachery', [12.9756, 80.2207], 25, [
    ['Chicken biryani', 'Long-grain rice with a spicy masala', 260, false, 'Biryani'],
    ['Gongura mutton', 'Slow-cooked with sorrel leaves', 340, false, 'Curries'],
    ['Andhra veg meals', 'Rice, pappu, pulusu, curry and curd', 180, true, 'Meals'],
    ['Royyala vepudu', 'Dry-fried prawns with curry leaves', 320, false, 'Starters']]],
  ['Tandoor Junction', 'tandoor@demo.local', 'North Indian', 'Adyar', [13.0064, 80.2574], 20, [
    ['Paneer butter masala', 'Paneer in a tomato and cashew gravy', 220, true, 'Curries'],
    ['Butter naan', 'Baked in the tandoor', 50, true, 'Breads'],
    ['Dal makhani', 'Black lentils simmered overnight', 190, true, 'Curries'],
    ['Tandoori chicken, half', 'Marinated in yoghurt and spices', 280, false, 'Starters']]],
  ['Paradise Pulao House', 'pulao@demo.local', 'Hyderabadi', 'Anna Nagar', [13.0850, 80.2101], 30, [
    ['Mutton biryani', 'Slow-cooked in a sealed pot', 330, false, 'Biryani'],
    ['Veg biryani', 'With mint, saffron and fried onion', 210, true, 'Biryani'],
    ['Chicken 65', 'Spicy fried chicken with curry leaves', 230, false, 'Starters'],
    ['Sweet lassi', 'Thick yoghurt drink', 80, true, 'Drinks']]],
  ['Green Leaf Meals', 'greenleaf@demo.local', 'South Indian', 'Mylapore', [13.0339, 80.2699], 15, [
    ['Full meals', 'Rice, sambar, rasam, two curries, curd and appalam', 160, true, 'Meals'],
    ['Curd rice', 'With pomegranate and tempered mustard', 90, true, 'Meals'],
    ['Onion uttapam', 'Thick dosa topped with onion', 100, true, 'Dosas'],
    ['Masala tea', 'With ginger and cardamom', 30, true, 'Drinks']]],
  // Invented restaurants around Sholinganallur on Old Mahabalipuram Road.
  ['Ponni Tiffin Room', 'ponni@demo.local', 'South Indian', 'Sholinganallur', [12.8985, 80.2289], 15, [
    ['Ven pongal', 'Rice and lentils with pepper, ghee and cashew', 85, true, 'Tiffins'],
    ['Poori masala', 'Three pooris with potato masala', 90, true, 'Tiffins'],
    ['Appam, two', 'Soft-centred rice pancakes with coconut milk', 95, true, 'Tiffins'],
    ['Idiyappam with egg curry', 'Steamed rice noodles with egg masala', 130, false, 'Tiffins'],
    ['Filter coffee', 'Strong decoction with hot milk', 35, true, 'Drinks']]],
  ['Neelankadal Seafood', 'neelankadal@demo.local', 'Seafood', 'Injambakkam', [12.9169, 80.2510], 25, [
    ['Fish curry with rice', 'Tangy tamarind curry with steamed rice', 260, false, 'Meals'],
    ['Prawn masala', 'Prawns in an onion and tomato masala', 340, false, 'Curries'],
    ['Seafood fried rice', 'With prawns and squid', 280, false, 'Rice'],
    ['Malabar parotta', 'Flaky layered bread', 30, true, 'Breads']]],
  ['Karapakkam Biryani Adda', 'adda@demo.local', 'Biryani', 'Karapakkam', [12.9160, 80.2299], 20, [
    ['Chicken dum biryani', 'Sealed and slow-cooked, with raita', 240, false, 'Biryani'],
    ['Mutton dum biryani', 'Tender mutton on long-grain rice', 330, false, 'Biryani'],
    ['Chicken 65', 'Spicy fried chicken with curry leaves', 210, false, 'Starters'],
    ['Sweet lassi', 'Thick yoghurt drink', 70, true, 'Drinks']]],
  ['Chettinad Virundhu', 'virundhu@demo.local', 'Chettinad', 'Sholinganallur', [12.9035, 80.2259], 25, [
    ['Chettinad chicken fry', 'Dry roast with black pepper and fennel', 270, false, 'Starters'],
    ['Chicken kothu parotta', 'Chopped parotta tossed with chicken and egg', 190, false, 'Parotta'],
    ['Parotta with salna', 'Two parottas with thin spiced gravy', 90, true, 'Parotta'],
    ['Virundhu meals', 'Rice, sambar, rasam, kootu, poriyal and curd', 170, true, 'Meals']]],
  ['Shift Break Rolls', 'rolls@demo.local', 'Snacks', 'Semmancheri', [12.8740, 80.2268], 10, [
    ['Vegetable kathi roll', 'Crunchy vegetables in a hot paratha', 110, true, 'Rolls'],
    ['Paneer tikka', 'Charred paneer with mint chutney', 180, true, 'Starters'],
    ['Samosa, two', 'With tamarind chutney', 50, true, 'Snacks'],
    ['Masala tea', 'With ginger and cardamom', 25, true, 'Drinks']]],
  ['Chilli Wok Corner', 'wok@demo.local', 'Indo-Chinese', 'Perumbakkam', [12.9058, 80.2003], 20, [
    ['Veg hakka noodles', 'Tossed on a high flame with vegetables', 160, true, 'Noodles'],
    ['Chicken Manchurian', 'In a garlic and soy sauce', 220, false, 'Starters'],
    ['Chilli chicken', 'With green chilli and capsicum', 230, false, 'Starters']]],
  ['Punjab Tawa', 'tawa@demo.local', 'North Indian', 'Navalur', [12.8456, 80.2263], 20, [
    ['Chole bhature', 'Spiced chickpeas with fried bread', 150, true, 'Meals'],
    ['Rajma masala', 'Kidney beans simmered with tomato', 160, true, 'Curries'],
    ['Paneer butter masala', 'Paneer in a tomato and cashew gravy', 210, true, 'Curries'],
    ['Aloo paratha', 'Stuffed with spiced potato, with curd', 90, true, 'Breads'],
    ['Butter naan', 'Baked in the tandoor', 45, true, 'Breads']]],
  ['Sweet Thanjavur', 'sweet@demo.local', 'Desserts', 'Sholinganallur', [12.8952, 80.2297], 10, [
    ['Gulab jamun, two', 'Warm, in cardamom syrup', 70, true, 'Sweets'],
    ['Mysore pak', 'Made with ghee, 250 g', 180, true, 'Sweets'],
    ['Rice payasam', 'Slow-cooked with milk and saffron', 80, true, 'Sweets'],
    ['Falooda', 'Rose milk, basil seeds and ice cream', 130, true, 'Cold'],
    ['Matka kulfi', 'Set in a clay pot', 90, true, 'Cold']]],
];

const offers = [
  { code: 'WELCOME50', percent: 50, maxDiscountPaise: 10_000, minItemsPaise: 15_000, firstOrderOnly: true, active: true },
  { code: 'FEAST20', percent: 20, maxDiscountPaise: 8_000, minItemsPaise: 30_000, firstOrderOnly: false, active: true },
];

const admin = await adminLogin();
for (const offer of offers) await ok('POST', '/api/orders/admin/offers', { token: admin.accessToken, body: offer });
for (const [name, email, cuisine, area, [lat, lng], prepMinutes, menu] of restaurants) {
  const owner = await account(`${name} owner`, email, 'RESTAURANT');
  const token = owner.accessToken;
  const mine = await ok('PUT', '/api/restaurants/mine', { token, body: { name, cuisine, area, prepMinutes, lat, lng } });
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
