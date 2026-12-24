// Orders food in a real browser and follows it on the map. Run it after seed.mjs. Needs Playwright:
//   npm install --no-save playwright && npx playwright install chromium
//   node --env-file=.env scripts/browser.mjs
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const SITE = process.env.SITE_URL ?? 'http://localhost:4200';
const password = process.env.DEMO_PASSWORD;
mkdirSync('screens', { recursive: true });
const browser = await chromium.launch();
const problems = [];

async function person(email, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /Content Security Policy|NG0|TypeError/.test(m.text())) problems.push(m.text());
  });
  await page.goto(SITE + '/login');
  await page.fill('[name=email]', email);
  await page.fill('[name=password]', password);
  await page.click('form button.primary');
  await page.getByText('Log out').waitFor();
  return page;
}
const shot = (page, name, fullPage = false) => page.screenshot({ path: `screens/${name}.png`, fullPage });
/** The map pictures come from another site, so a slow answer there is a note, not a failure. */
const tiles = (page) => page.locator('img.leaflet-tile-loaded').nth(3).waitFor({ timeout: 15_000 })
  .then(() => console.log('  map pictures loaded'))
  .catch(() => console.log('  note: map pictures did not load'));

try {
  const customer = await person('customer@demo.local');
  await customer.locator('.where').click();
  await customer.getByRole('button', { name: 'Sholinganallur', exact: true }).click();
  await customer.locator('.pin.home span').waitFor();
  await tiles(customer);
  await customer.locator('.map').click({ position: { x: 420, y: 120 } });
  await customer.getByText('Near Sholinganallur').first().waitFor();
  await shot(customer, '1-location');
  await customer.getByRole('button', { name: /^Deliver to/ }).click();
  await customer.locator('.place h3').first().waitFor();
  await customer.waitForTimeout(1500);
  await shot(customer, '2-home', true);
  assert.equal(await customer.locator('.place h3', { hasText: 'Paradise Pulao House' }).count(), 0);
  await customer.getByRole('button', { name: 'Show map' }).click();
  await customer.locator('.pin.dot').first().waitFor({ state: 'attached' });
  await tiles(customer);
  await customer.locator('.map').evaluate((map) => map.scrollIntoView({ block: 'center' }));
  // This one stands alone; the restaurants at the junction overlap until you zoom in.
  await customer.getByTitle('Shift Break Rolls').locator('span').click();
  assert.ok(await customer.locator('.pin.dot').count() >= 8);
  await shot(customer, '3-nearby');
  await customer.getByText('See menu').click();
  await customer.getByRole('button', { name: 'Add Vegetable kathi roll' }).click();
  await customer.locator('.side').getByText('Go to checkout').click();
  await customer.fill('[name=address]', 'Flat 4, Lake View');
  await customer.locator('.panel dl').waitFor();
  await tiles(customer);
  await shot(customer, '4-checkout', true);

  const kitchen = await person('rolls@demo.local');
  const partner = await person('partner@demo.local');
  await customer.getByRole('button', { name: /^Place order/ }).click();
  await customer.waitForURL('**/orders/*');
  await kitchen.getByRole('button', { name: 'Accept' }).click();
  await partner.getByRole('button', { name: 'Take this delivery' }).click();
  await kitchen.getByRole('button', { name: 'Food is ready' }).click();
  await partner.getByRole('button', { name: 'I have the food' }).click();
  await partner.getByRole('button', { name: 'Demo: simulate the ride' }).click();
  const rider = customer.locator('.pin.rider');
  await rider.waitFor({ state: 'attached' });
  const before = await rider.getAttribute('style');
  await customer.waitForTimeout(15_000);
  assert.notEqual(await rider.getAttribute('style'), before);
  await tiles(customer);
  await shot(customer, '5-tracking', true);
  await shot(partner, '6-partner', true);
  await partner.getByRole('button', { name: 'Mark as delivered' }).click();
  await customer.locator('.star-row').waitFor();
  assert.equal(await customer.locator('.map').count(), 0);

  const phone = await person('customer@demo.local', { viewport: { width: 390, height: 844 } });
  await phone.locator('.where').click();
  await phone.getByRole('button', { name: 'Sholinganallur', exact: true }).click();
  await tiles(phone);
  await shot(phone, '7-phone');
  assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(problems, []);
  console.log('The browser check passed.');
} finally {
  await browser.close();
}
