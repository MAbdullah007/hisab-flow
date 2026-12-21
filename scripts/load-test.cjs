// Serve the production export with npm run serve:out in another terminal.
// Install playwright-core separately and expose it via NODE_PATH if needed.
// Set HF_CHROMIUM to a local Chromium binary, or install Playwright Chromium.
// Synthetic data never leaves an ephemeral browser context on localhost.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- this CommonJS harness supports NODE_PATH
const { chromium } = require('playwright-core');

// HF_STRESS=1 tests up to a million rows at 4x CPU slowdown, excluding fixture writes.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const os = require('node:os');
const stress = process.env.HF_STRESS === '1';
const scale = stress ? [1000, 10000, 50000, 100000, 250000, 500000, 1000000] : [1000, 10000, 50000];
const imageInterval = process.env.HF_LIGHT_RECEIPTS === '1' ? 200 : 20;
const rate = stress ? 4 : 1;
const mib = n => Math.round(n / 1048576);

async function seed({ from, n, imageInterval }) {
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
  const dates = Array.from({length:730}, (_,i) => {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    return [date.toLocaleDateString('sv-SE'), date.getTime()];
  });
  // Native fixture writes bypass Dexie middleware. Seed the derived rows too.
  const summaries = db.objectStoreNames.contains('summaries') ? new Map((await read('summaries')).map(r => [r.key,r])) : null;
  let imageBytes = 0;
  for (let start = from + 1; start <= n; start += 1000) {
    const tx = db.transaction(['transactions', 'receipts'], 'readwrite');
    const done = new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    for (let id = start; id < start + 1000; id++) {
      const [date, createdAt] = dates[id === n ? 0 : (id * 37) % 730];
      const categoryPool = pools[Number(id % 7 === 0)];
      const category = categoryPool[id % categoryPool.length];
      const hasReceipt = id % imageInterval === 0;
      if (summaries) {
        const amount = id % 97 === 0 ? 720000 : id * 31 % 8000 + 0.5;
        for (const key of ['month:'+date.slice(0,7),'day:'+date,'account:'+accounts[id%accounts.length].id]) {
          const row = summaries.get(key) || {key,balance:0,income:0,expense:0};
          if (key.startsWith('account:')) row.balance += category.type === 'income' ? amount : -amount;
          else row[category.type] += amount;
          summaries.set(key,row);
        }
      }
      tx.objectStore('transactions').add({
        id, categoryId: category.id, type: category.type, accountId: accounts[id % accounts.length].id,
        title: 'Load ' + id, amount: id % 97 === 0 ? 720000 : id * 31 % 8000 + 0.5,
        description: id % 31 === 0 ? 'Karachi grocery '.repeat(20) : 'Chai',
        date, time: id === n ? '23:59' : '12:30',
        createdAt: createdAt + id, hasReceipt,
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
  if (summaries) {
    const batch = db.transaction('summaries','readwrite');
    for (const row of summaries.values()) batch.objectStore('summaries').put(row);
    await new Promise((res,rej) => {batch.oncomplete=res;batch.onabort=()=>rej(batch.error);});
  }
  const count = name => req(db.transaction(name).objectStore(name).count());
  if (await count('transactions') !== n || await count('receipts') !== n / imageInterval) throw Error('Seed mismatch');
  db.close();
  return imageBytes;
}

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.HF_CHROMIUM });
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    const throttle = rate => cdp.send('Emulation.setCPUThrottlingRate', { rate });
    page.setDefaultTimeout(stress ? 120000 : 30000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = 'http://localhost:4173/hisab-flow/';
    await page.goto(url);
    await page.waitForFunction(() => localStorage.getItem('hisabflow:snapshot:v1'));
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    let from = 0;
    let bytes = 0;
    for (const n of scale) {
      await throttle(1);
      const {usage,quota} = await page.evaluate(() => navigator.storage.estimate());
      const free = os.freemem();
      const need = (n - from) * 2400;
      console.log({seeding:n, freeMiB:mib(free), quotaMiB:mib(quota), usageMiB:mib(usage)});
      if (quota - usage < need + 100 * 1048576 || free < need + 1024 * 1048576) {
        console.warn('Stopped before next scale to preserve memory and storage headroom');
        break;
      }
      bytes += await page.evaluate(seed, { from, n, imageInterval });
      await context.setOffline(true);
      await throttle(rate);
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
      await page.waitForSelector('main[data-ledger-ready="true"]');
      result.fullLedgerMs = Math.round(await page.evaluate(()=>performance.now()));
      await page.locator('[data-testid="add-amount"]').waitFor({ state: 'hidden' });
      result.historyMs = await timed(page.getByTestId('open-ledger'), '[data-hf-panel="history"] [data-tx-row]');
      // Exercise keyboard dismissal before checking navigation.
      const search = page.locator('[data-hf-panel="history"] input[type="search"]');
      await search.tap();
      await search.press('Enter');
      await page.waitForSelector('html[data-typing="1"]', { state: 'detached' });
      result.chartsMs = await timed(page.getByRole('button', { name: /Charts/i }).last(), '[data-hf-panel="stats"]');
      const estimate = await page.evaluate(() => navigator.storage.estimate());
      const heap = await cdp.send('Runtime.getHeapUsage');
      console.log({ n, rate, totalStorageMiB:mib(estimate.usage), heapMiB:mib(heap.usedSize), receipts: n / imageInterval, receiptMiB: Math.round(bytes / 1048576), offline: true, ...result });
      if (errors.length) throw Error(errors.join('\n'));
      from = n;
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
