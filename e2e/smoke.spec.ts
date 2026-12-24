import { expect, test, type Page } from '@playwright/test';

// Wait until React has taken over from the boot snapshot (window.__hfLive), like a user who sees the app react.
async function open(page: Page) {
  await page.goto('./');
  await page.waitForFunction(() => (window as Window & { __hfLive?: unknown }).__hfLive, undefined, { timeout: 30_000 });
}

test('opens Home and adds an expense with the keypad', async ({ page }) => {
  await open(page);
  const fab = page.getByRole('button', { name: 'Add (hold to speak)' });
  await expect(fab).toBeVisible();
  await fab.click();
  for (const d of ['3', '5', '0']) await page.getByRole('button', { name: d, exact: true }).first().click();
  await page.getByRole('button', { name: /Next/ }).first().click();
  await page.getByText('Pick a category').first().waitFor();
  await page.getByRole('button', { name: /Groceries/ }).first().click();
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText(/350/).first()).toBeVisible();
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit does not run service workers offline reliably');
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add (hold to speak)' })).toBeVisible();
});

test('reads an amount from a receipt photo on the device', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'OCR checked once, on Chromium');
  test.setTimeout(150_000);
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(blob:)?http:\/\/localhost:4173\/|^data:/.test(r.url())) outside.push(r.url()); });
  await open(page);
  // Draw a simple receipt and hand it to the file input.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 2400; c.height = 1120; // larger than 2000 px, so the shrink step runs too
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#000'; g.font = 'bold 140px Arial';
    g.fillText('Imtiaz Super Market', 80, 260);
    g.fillText('TOTAL Rs 1,250', 80, 860);
    return c.toDataURL('image/png').split(',')[1];
  });
  // The Add sheet itself offers Scan receipt, so users find it without opening More.
  await page.getByRole('button', { name: 'Add (hold to speak)' }).click();
  await page.getByRole('button', { name: 'Scan receipt' }).click();
  await expect(page.getByRole('heading', { name: 'Bank SMS or receipt' })).toBeVisible({ timeout: 20_000 });
  await page.locator('input[type=file][accept="image/*"]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await expect(page.locator('input[inputmode=decimal]')).toHaveValue('1250', { timeout: 120_000 });
  await expect(page.locator('input[name=note]')).toHaveValue('Imtiaz');
  await expect(page.getByText('Category found')).toContainText('Groceries');
  expect(outside, 'photo reader must not call other servers').toEqual([]);
});

test('Help "Try it now" opens the feature and Back returns to Help', async ({ page }) => {
  await open(page);
  await page.getByRole('navigation').getByRole('button', { name: 'More', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'More', exact: true })).toBeVisible({ timeout: 20_000 }); // lazy-loaded tab
  await page.getByRole('button', { name: /Explore|Help/ }).first().click();
  const search = page.getByRole('searchbox').first();
  await search.fill('password');
  await page.getByRole('button', { name: /password/i }).first().click();
  await page.getByRole('button', { name: /Try it now/ }).first().click();
  await expect(page.getByRole('button', { name: /Backup with password/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).first().click();
  await expect(search).toHaveValue('password');
});

test('amounts hidden on Home can be shown again from History', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'History' }).first().click();
  const hide = page.getByRole('button', { name: 'Hide amounts' });
  await hide.click();
  const show = page.getByRole('button', { name: 'Show amounts' });
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  await show.click();
  await expect(page.getByRole('button', { name: 'Hide amounts' })).toHaveAttribute('aria-pressed', 'false');
});

test('calendar: tapping a day opens that day\'s entries, back returns to the month', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Add (hold to speak)' }).click();
  for (const d of ['7', '5']) await page.getByRole('button', { name: d, exact: true }).first().click();
  await page.getByRole('button', { name: /Next/ }).first().click();
  await page.getByText('Pick a category').first().waitFor();
  await page.getByRole('button', { name: /Groceries/ }).first().click();
  await page.getByRole('button', { name: 'Save expense' }).click();
  await page.getByRole('button', { name: 'Calendar', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  const today = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  await dialog.locator(`[data-day="${today}"]`).click();
  await expect(dialog.getByRole('listitem').filter({ hasText: '75' })).toBeVisible();
  await page.screenshot({ path: `test-results/calendar-day-${test.info().project.name}.png` });
  await dialog.getByRole('button', { name: 'Back to month' }).click();
  await expect(dialog.locator(`[data-day="${today}"]`)).toBeVisible();
  await page.screenshot({ path: `test-results/calendar-month-${test.info().project.name}.png` });
});

test('Excel export opens with the new sheets and imports back without duplicates', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'download + file input flow checked on Chromium');
  await open(page);
  await page.getByRole('button', { name: 'Add (hold to speak)' }).click();
  for (const d of ['4', '2', '0']) await page.getByRole('button', { name: d, exact: true }).first().click();
  await page.getByRole('button', { name: /Next/ }).first().click();
  await page.getByText('Pick a category').first().waitFor();
  await page.getByRole('button', { name: /Groceries/ }).first().click();
  await page.getByRole('button', { name: 'Save expense' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'More', exact: true }).click();
  await page.getByText('Backup & reports').first().click();
  const dl = page.waitForEvent('download');
  await page.getByText('Excel report (.xlsx)').first().click();
  const file = await (await dl).path();
  await page.locator('input[type=file][accept*="xlsx"], input[type=file][accept*=".csv"]').first().setInputFiles(file);
  const dialog = page.getByRole('alertdialog');
  // 0 new rows, 1 skipped as already there: every field was read back the same
  await expect(dialog).toContainText(/0 \/ 1/);
});

test('delete from the entry detail removes it at once', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Add (hold to speak)' }).click();
  for (const d of ['6', '1', '7']) await page.getByRole('button', { name: d, exact: true }).first().click();
  await page.getByRole('button', { name: /Next/ }).first().click();
  await page.getByText('Pick a category').first().waitFor();
  await page.getByRole('button', { name: /Groceries/ }).first().click();
  await page.getByRole('button', { name: 'Save expense' }).click();
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: /Tap to edit/ }).first().click();
  const del = page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true });
  await del.waitFor();
  const t0 = Date.now();
  await del.click();
  await expect(page.getByText(/Deleted|deleted/).first()).toBeVisible({ timeout: 5000 });
  console.log(`[${test.info().project.name}] delete took ${Date.now() - t0} ms`);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
