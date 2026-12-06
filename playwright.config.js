// Browser-E2E-Tests (npm run test:e2e), NICHT Teil von npm test. Nutzt das installierte Chrome (kein Browser-Download).
// Chrome-Pfad notfalls ueber ENV CHROME. Der Testserver laeuft auf Port 3991 mit eigenem temporaeren DATA_DIR (nie Produktion).
const { defineConfig } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.env.E2E_PORT) || 3991;   // eigener Port moeglich, falls 3991 von anderen Laeufen belegt ist
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-e2e-'));
const chromePath = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const launchOptions = process.env.CHROME ? { executablePath: process.env.CHROME } : {};

module.exports = defineConfig({
  testDir: path.join(__dirname, 'tests', 'e2e'),
  testMatch: /.*\.spec\.js/,
  outputDir: path.join(__dirname, 'test-results'),
  timeout: 90_000,
  expect: { timeout: 10_000, toHaveScreenshot: { maxDiffPixelRatio: 0.04, animations: 'disabled' } },
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:' + PORT,
    channel: process.env.CHROME ? undefined : 'chrome',
    launchOptions,
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'off',
    locale: 'de-DE',
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'node server.js',
    url: 'http://127.0.0.1:' + PORT + '/health',
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(PORT), DATA_DIR, RANKED_SECRET: 'e2e-test-secret', RANKED_STRICT: '0', MP_TEST_FAST: '1', LOG_LEVEL: 'silent', PROFILE_RATE_FACTOR: '20', PROFILE_CREATE_BURST: '200', RANKED_NEW_KEYS_HOUR: '5000', RANKED_NEW_KEYS_DAY: '50000', REPORT_RATE_BURST: '200' },
  },
});
void chromePath;
