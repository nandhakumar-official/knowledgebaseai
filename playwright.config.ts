import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:5174',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'node server/dist/index.js',
      port: 5061,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        NODE_ENV: 'development',
        PORT: '5061',
        CLIENT_URL: 'http://localhost:5174',
      },
    },
    {
      command: 'npx --workspace=client vite --port 5174 --strictPort',
      port: 5174,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        VITE_API_TARGET: 'http://localhost:5061',
      },
    },
  ],
});
