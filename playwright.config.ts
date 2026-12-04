import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  timeout: 65_000,
  use: {
    baseURL: 'http://127.0.0.1:4193/PDF_Editor/',
    viewport: { width: 1440, height: 920 },
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {},
  },
  webServer: {
    command: 'npm run preview -- --base /PDF_Editor/ --host 127.0.0.1 --port 4193 --strictPort',
    url: 'http://127.0.0.1:4193/PDF_Editor/',
  },
})
