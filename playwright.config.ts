import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: 'http://127.0.0.1:1420',
    channel: process.env.XENON_BROWSER_CHANNEL || undefined,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    env: { VITE_OGANESSON_REALTIME: 'on' },
    url: 'http://127.0.0.1:1420',
  },
})
