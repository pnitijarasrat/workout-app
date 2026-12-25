import { defineConfig, devices } from '@playwright/test'
import { afterFirstRun } from './e2e/installedApp'

const port = 4173

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    ...devices['iPhone 15'],
    baseURL: `http://localhost:${port}/workout-app/`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'first run', testMatch: '*.setup.ts' },
    { name: 'app', dependencies: ['first run'], use: { storageState: afterFirstRun } },
  ],
  // Tests run against the built app, because offline use only exists there.
  webServer: {
    command: `npm run build && npm run preview -- --port ${port} --strictPort`,
    url: `http://localhost:${port}/workout-app/`,
    reuseExistingServer: false,
  },
})
