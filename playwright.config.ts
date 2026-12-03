import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 8199);
const dataDir = path.join(os.tmpdir(), `diary-e2e-${port}`);
export const E2E_PASSWORD = 'e2e-password-123';

/**
 * End-to-end tests run against the built app (`npm run build` first) with a
 * throwaway database. Tests share one server, so they run one at a time and
 * reset the data before each test.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'list' : 'line',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'off',
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `rm -rf "${dataDir}" && node --disable-warning=ExperimentalWarning server/dist/server.js`,
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    env: {
      PORT: String(port),
      HOST: '127.0.0.1',
      DATA_DIR: dataDir,
      STATIC_DIR: 'web/dist',
      E2E_TEST_API: 'true',
      DIARY_PASSWORD: E2E_PASSWORD,
      LOG_LEVEL: 'warn',
    },
  },
});
