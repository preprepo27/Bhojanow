// Gives the demo dishes real photos from Wikimedia Commons, with credit to each photographer.
// Run it once, after seed.mjs. It skips dishes that already have a photo.
//   node --env-file=.env scripts/photos.mjs
import { ok } from './api.mjs';

const photos = {
  'amma@demo.local': {
    'Ghee roast dosa': ['Dosa_at_Sri_Ganesha_Restauran,_Bangkok_(44570742744).jpg', 'Vee Satayamas, CC BY 2.0'],
    'Masala dosa': ['Masala_Dosa_2023.jpg', 'Yakshitha, CC BY-SA 4.0'],
    'Idli and vada plate': ['Idli_Sambar.JPG', 'Soumya dey, CC BY-SA 3.0'],
    'Pesarattu upma': ['Pesarattu.jpg', 'Ryallabandi, CC BY-SA 3.0'],
    'Filter coffee': ['Filter_kaapi.JPG', 'Vallari.a, CC BY-SA 4.0'],
  },
  'godavari@demo.local': {
    'Chicken biryani': ['Hyderabadi_Chicken_Biryani.jpg', 'Garrett Ziegler, CC BY 2.0'],
    'Gongura mutton': ['Rogan_Josh_Kashmiri.jpg', 'Spice Eats, CC BY 3.0 (a similar dish)'],
    'Andhra veg meals': ['Vegetarian_Andhra_Meal.jpg', 'PriyaBooks, CC BY 2.0'],
    'Royyala vepudu': ['Shrimp_curry_on_plate.jpg', 'Jon Sullivan, public domain (a similar dish)'],
  },
  'tandoor@demo.local': {
    'Paneer butter masala': ['Paneer_Makhani_Veggie.jpeg', 'Charvi Kakwani, CC BY-SA 4.0'],
    'Butter naan': ['Annapurna_Naan.jpg', 'snowpea&bokchoi, CC BY 2.0'],
    'Dal makhani': ['Punjabi_style_Dal_Makhani.jpg', 'Radhikamprabhu82, CC BY-SA 4.0'],
    'Tandoori chicken, half': ['Chickentandoori.jpg', 'kspoddar, CC BY-SA 2.0'],
  },
  'pulao@demo.local': {
    'Mutton biryani': ['"Hyderabadi_Dum_Biryani".jpg', 'Mahi Tatavarty, CC BY-SA 4.0'],
    'Chicken 65': ['Chicken_65.jpg', 'Charles Haynes, CC BY-SA 2.0'],
    'Sweet lassi': ['Salt_lassi.jpg', 'Raksanand, CC BY-SA 4.0 (a similar drink)'],
  },
  'greenleaf@demo.local': {
    'Full meals': ['Vegetarian_Curry.jpeg', 'GracinhaMarco Abundo, CC BY 2.0'],
    'Curd rice': ['Curd_Rice.jpg', 'Sudharshan Shanmugasundaram, CC BY-SA 4.0'],
    'Onion uttapam': ['Mini_Uttappam.jpg', 'Ramesh NG, CC BY-SA 2.0'],
    'Masala tea': ['Chai_In_Sakora.jpg', 'Dadhichbittu007, CC BY-SA 4.0'],
  },
};

const password = process.env.DEMO_PASSWORD;
if (!password) throw new Error('Set DEMO_PASSWORD in .env');
const pause = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));

/** Goes slowly and waits when asked to, because the site is shared by everyone. */
async function download(file) {
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=960`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': 'BhojanowDemo/0.1 (https://github.com/preprepo27/bhojanow)' } });
    if (response.ok) return Buffer.from(await response.arrayBuffer());
    if (response.status !== 429) throw new Error(`the site answered ${response.status}`);
    await pause(20 * attempt);
  }
  throw new Error('the site is busy');
}

let missing = 0;
for (const [email, dishes] of Object.entries(photos)) {
  const { accessToken: token } = await ok('POST', '/api/auth/login', { body: { email, password } });
  const { items } = await ok('GET', '/api/restaurants/mine', { token });
  for (const [name, [file, credit]] of Object.entries(dishes)) {
    const dish = items.find((i) => i.name === name);
    if (!dish || dish.photoId) continue;
    try {
      const body = await download(file);
      await ok('PUT', `/api/restaurants/mine/menu/${dish.id}/photo?credit=${encodeURIComponent(credit)}`,
        { token, body, raw: true, headers: { 'Content-Type': 'image/jpeg' } });
      console.log(`  added  ${name}`);
    } catch (error) {
      missing++;
      console.log(`  missed ${name}: ${error.message}`);
    }
    await pause(3);
  }
}
console.log(missing ? `${missing} photo(s) missing. Run this again in a few minutes to fetch only those.` : 'All photos are in place.');
