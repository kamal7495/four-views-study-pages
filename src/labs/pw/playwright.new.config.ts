import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './new', fullyParallel: false, workers: 1, reporter: [['list']],
  retries: 2, retryStrategy: (process.env.STRATEGY as any) || 'immediate',
  use: { baseURL: 'http://localhost:4200' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node server.mjs', url: 'http://localhost:4200', reuseExistingServer: true },
});
