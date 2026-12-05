import { defineConfig, devices } from '@playwright/test';

const url = 'http://localhost:4329';

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.ts',
  forbidOnly: !!process.env.CI,
  use: { baseURL: url },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    // La CI cubre los tres motores; en local basta Chromium.
    ...(process.env.CI
      ? [
          { name: 'firefox', use: devices['Desktop Firefox'] },
          { name: 'webkit', use: devices['Desktop Safari'] },
        ]
      : []),
  ],
  webServer: {
    command:
      'CONSENTS_E2E=0 npm run build && npm run build && npm run build -w example-astro && npm run preview -w example-astro -- --port 4329',
    url,
    reuseExistingServer: false,
    // Astro pasa a segundo plano si detecta un agente; Playwright necesita el proceso en primer plano.
    env: { ASTRO_PREVIEW_BACKGROUND: '0', CONSENTS_E2E: '1' },
  },
});
