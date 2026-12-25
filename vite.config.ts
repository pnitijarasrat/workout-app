import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/workout-app/',
  plugins: [
    react(),
    VitePWA({
      // A new version waits for the next full restart, so it never reloads mid-workout.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      manifest: false,
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
})
