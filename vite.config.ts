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
      manifest: {
        id: '/workout-app/',
        name: 'Workout',
        short_name: 'Workout',
        start_url: '/workout-app/',
        scope: '/workout-app/',
        display: 'standalone',
        background_color: '#f5f7f6',
        theme_color: '#f5f7f6',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      // The iPhone test page is published beside the app, and must not open as the app.
      workbox: { navigateFallbackDenylist: [/^\/workout-app\/prototype\//] },
    }),
  ],
  test: { include: ['src/**/*.test.ts'] },
})
