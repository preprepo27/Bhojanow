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
  'ponni@demo.local': {
    'Ven pongal': ['Ven_pongal_with_sambar_and_chutney.jpg', 'Shafana jasmine, CC BY-SA 4.0'],
    'Poori masala': ['Fluffy_Poori_(cropped).JPG', 'Vidyascooking, CC BY-SA 4.0'],
    'Appam, two': ['Appam_-_அப்பம்.jpg', 'VinPrasad, CC BY-SA 4.0'],
    'Idiyappam with egg curry': ['Idiyappam_with_Egg_Masala_Curry.jpg', 'Viewfinder18, CC BY-SA 4.0'],
    'Filter coffee': ['Filter_kaapi.JPG', 'Vallari.a, CC BY-SA 4.0'],
  },
  'neelankadal@demo.local': {
    'Fish curry with rice': ['Ilish_fish_curry_in_Bangladesh_.jpg', 'Ferdous, CC BY-SA 4.0 (a similar dish)'],
    'Prawn masala': ['Shrimp_curry_on_plate.jpg', 'Jon Sullivan, public domain (a similar dish)'],
    'Seafood fried rice': ['Koh_Mak,_Thailand,_Fried_rice_with_seafood,_Thai_fried_rice.jpg', 'Vyacheslav Argenberg, CC BY 4.0'],
    'Malabar parotta': ['Malabar_Porotta_(cropped).jpg', 'Praveen (Pj24), CC BY-SA 4.0'],
  },
  'adda@demo.local': {
    'Chicken dum biryani': ['Hyderabadi_Chicken_Biryani.jpg', 'Garrett Ziegler, CC BY 2.0'],
    'Mutton dum biryani': ['"Hyderabadi_Dum_Biryani".jpg', 'Mahi Tatavarty, CC BY-SA 4.0'],
    'Chicken 65': ['Chicken_65.jpg', 'Charles Haynes, CC BY-SA 2.0'],
    'Sweet lassi': ['Salt_lassi.jpg', 'Raksanand, CC BY-SA 4.0 (a similar drink)'],
  },
  'virundhu@demo.local': {
    'Chettinad chicken fry': ['Chettinad_Chicken_Fry-Home-AndhraPradesh-005.jpg', 'M N Swarna, CC BY-SA 4.0'],
    'Chicken kothu parotta': ['Chicken_Kottu.jpg', 'Dan arndt, CC BY-SA 4.0'],
    'Parotta with salna': ['Malabar_Porotta_(cropped).jpg', 'Praveen (Pj24), CC BY-SA 4.0'],
    'Virundhu meals': ['Vegetarian_Curry.jpeg', 'GracinhaMarco Abundo, CC BY 2.0'],
  },
  'rolls@demo.local': {
    'Vegetable kathi roll': ['Kolkata_Rolls.jpg', 'Satyajit Dhawale, CC BY-SA 4.0'],
    'Paneer tikka': ['Paneer_tikka.jpg', 'Meghana Mohanty, CC BY-SA 4.0'],
    'Samosa, two': ['Samosachutney.jpg', 'kspoddar, CC BY-SA 2.0'],
    'Masala tea': ['Chai_In_Sakora.jpg', 'Dadhichbittu007, CC BY-SA 4.0'],
  },
  'wok@demo.local': {
    'Veg hakka noodles': ['Vegetable_Hakka_Noodles.jpg', 'Sannidhishetty, CC BY-SA 4.0'],
    'Chicken Manchurian': ['Chicken_Manchurian_(Hyderabad_Style)_(11960049916).jpg', 'Abhinaba Basu, CC BY 2.0'],
    'Chilli chicken': ['Chicken_Chilli.JPG', 'Vikramdewangan22889, CC BY-SA 4.0'],
  },
  'tawa@demo.local': {
    'Chole bhature': ['Chole_Bhature_from_Nagpur.JPG', 'Dheerajk88, CC BY-SA 4.0'],
    'Rajma masala': ['Rajma_Masala_(32081557778).jpg', 'Gaurav Nemade, CC BY-SA 2.0'],
    'Paneer butter masala': ['Paneer_Makhani_Veggie.jpeg', 'Charvi Kakwani, CC BY-SA 4.0'],
    'Aloo paratha': ['Triangle_paratha_(cropped).JPG', 'Nithyasrm, CC BY-SA 4.0 (a similar dish)'],
    'Butter naan': ['Annapurna_Naan.jpg', 'snowpea&bokchoi, CC BY 2.0'],
  },
  'sweet@demo.local': {
    'Gulab jamun, two': ['Gulab-jamun-wallpaper-1.jpg', 'Sapra5379, CC BY-SA 4.0'],
    'Mysore pak': ['Mysore_pak.jpg', 'Charles Haynes, CC BY-SA 2.0'],
    'Rice payasam': ['Kheer.jpg', 'stu spivack, CC BY-SA 2.0'],
    'Falooda': ['Faluda.JPG', 'Randhirreddy, CC BY-SA 3.0'],
    'Matka kulfi': ['Matka_kulfi.jpg', 'Commoner247, CC BY-SA 4.0'],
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
