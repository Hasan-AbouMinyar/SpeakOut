// End-to-end tests (Chromium, a phone and a laptop). A fake mic and auto-granted permission stand in for real hardware;
// e2e/fixtures.ts fakes the key status, the Judge and Gemini Live, so nothing leaves the machine.
// Runs its own Vite server on :5180 (e2e/vite.config.ts: no HMR, so parallel edits never reload a page mid-test).
import { defineConfig, devices } from '@playwright/test'

const PORT = 5180 // = e2e/vite.config.ts
const FAKE_MEDIA = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required']

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  workers: process.env.CI ? 2 : '50%',
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'ar-LY',
    permissions: ['microphone'],
    trace: 'retain-on-failure',
    channel: 'chromium', // the full build in new headless mode (the headless shell crashes on Web Speech + fake media)
    launchOptions: { args: FAKE_MEDIA },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 375, height: 667 } } },
    { name: 'laptop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: 'npx vite --config e2e/vite.config.ts',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
