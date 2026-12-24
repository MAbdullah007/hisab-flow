import { defineConfig, devices } from '@playwright/test';

// Smoke tests on the built app (npm run build first). Synthetic data only, fresh browser profile.
export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1, // the OCR test is CPU heavy; running tests side by side makes slow WebKit time out
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://localhost:4173/hisab-flow/', trace: 'retain-on-failure' },
  projects: [
    { name: 'android-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 14'] } },
  ],
  webServer: { command: 'node scripts/serve-out.mjs 4173', url: 'http://localhost:4173/hisab-flow/', reuseExistingServer: !process.env.CI },
});
