// Serve the production export with npm run serve:out in another terminal.
// Install playwright-core separately and expose it via NODE_PATH if needed.
// Set HF_CHROMIUM to a local Chromium binary, or install Playwright Chromium.
// Synthetic data never leaves an ephemeral browser context on localhost.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- this CommonJS harness supports NODE_PATH
const { chromium } = require('playwright-core');

async function seed({ from, n }) {
  const req = r => new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const db = await req(indexedDB.open('MoneyTrackerPWADB'));
  const read = name => req(db.transaction(name).objectStore(name).getAll());
  const categories = await read('categories');
  const accounts = await read('accounts');
  const pools = ['expense', 'income'].map(type => categories.filter(c => c.type === type && !c.hidden));
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 320, 480);
  ctx.fillStyle = '#112233';
  ctx.font = '16px monospace';
  for (let j = 1; j <= 16; j++) ctx.fillText('Item ' + j + '         Rs ' + (j * 54), 16, j * 24 + 44);
  const today = new Date();
  let imageBytes = 0;
  for (let start = from + 1; start <= n; start += 1000) {
    const tx = db.transaction(['transactions', 'receipts'], 'readwrite');
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    for (let id = start; id < start + 1000; id++) {
      const date = new Date(today);
      date.setDate(date.getDate() - (id === n ? 0 : (id * 37) % 730));
      const categoryPool = pools[Number(id % 7 === 0)];
      const category = categoryPool[id % categoryPool.length];
      const hasReceipt = id % 20 === 0;
      tx.objectStore('transactions').add({
        id, categoryId: category.id, type: category.type, accountId: accounts[id % accounts.length].id,
        title: 'Load ' + id, amount: id % 97 === 0 ? 720000 : id * 31 % 8000 + 0.5,
        description: id % 31 === 0 ? 'Karachi grocery '.repeat(20) : 'Chai',
        date: date.toLocaleDateString('sv-SE'), time: id === n ? '23:59' : '12:30',
        createdAt: date.getTime(), hasReceipt,
      });
      if (hasReceipt) {
        ctx.fillStyle = '#fafafa';
        ctx.fillRect(0, 0, 320, 50);
        ctx.fillStyle = '#123456';
        ctx.fillText('Test receipt ' + id, 16, 28);
        const data = canvas.toDataURL('image/jpeg', 0.75);
        tx.objectStore('receipts').add({ id, data });
        imageBytes += data.length;
      }
    }
    await done;
  }
  const count = name => req(db.transaction(name).objectStore(name).count());
  if (await count('transactions') !== n || await count('receipts') !== n / 20) throw Error('Seed mismatch');
  db.close();
  return imageBytes;
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.HF_CHROMIUM });
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = 'http://localhost:4173/hisab-flow/';
    await page.goto(url);
    await page.waitForFunction(() => localStorage.getItem('hisabflow:snapshot:v1'));
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    let from = 0;
    let bytes = 0;
    for (const n of [1000, 10000, 50000]) {
      bytes += await page.evaluate(seed, { from, n });
      await context.setOffline(true);
      await page.goto(url, { waitUntil: 'commit' });
      const row = '[data-hf-panel="home"] [data-tx-row="' + n + '"]';
      await page.waitForSelector(row);
      const result = await page.evaluate(() => ({
        homeMs: Math.round(performance.now()),
        firstPaintMs: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
      }));
      const timed = async (control, target) => {
        const t = performance.now();
        await control.tap();
        await page.waitForSelector(target);
        return Math.round(performance.now() - t);
      };
      result.addMs = await timed(page.locator('[data-hf-fab]:visible').first(), '[data-testid="add-amount"]');
      await page.keyboard.press('Escape');
      await page.locator('[data-testid="add-amount"]').waitFor({ state: 'hidden' });
      result.historyMs = await timed(page.getByTestId('open-ledger'), '[data-hf-panel="history"] [data-tx-row]');
      // Exercise keyboard dismissal before checking navigation.
      const search = page.locator('[data-hf-panel="history"] input[type="search"]');
      await search.tap();
      await search.press('Enter');
      await page.waitForSelector('html[data-typing="1"]', { state: 'detached' });
      result.chartsMs = await timed(page.getByRole('button', { name: /Charts/i }).last(), '[data-hf-panel="stats"]');
      console.log({ n, receipts: n / 20, receiptMiB: Math.round(bytes / 1048576), offline: true, ...result });
      if (errors.length) throw Error(errors.join('\n'));
      from = n;
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
