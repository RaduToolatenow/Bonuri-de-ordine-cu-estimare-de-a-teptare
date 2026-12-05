import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { config } from 'dotenv';

// D-011: end-to-end tests against the built app and a real PostgreSQL.
// Locally the variables come from .env; in CI from the workflow.
config({ path: join(__dirname, '.env'), quiet: true });

const PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm start',
    url: `http://localhost:${PORT}/api/health`,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
