import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Fixed port: progress lives in IndexedDB, which is per origin (port included).
export default defineConfig({
  // relative, so the build works under any path (GitHub Pages serves it under /<repo>/); routing is by hash
  base: './',
  plugins: [react(), VitePWA({
    // installable on a phone, and working offline: the app and all of its data are kept by a service worker.
    // A new version is fetched in the background and applied between screens (src/pwa/update.ts).
    registerType: 'autoUpdate',
    injectRegister: false,
    includeAssets: ['apple-touch-icon.png'],
    manifest: {
      name: 'JRN Prep: 看護師国家試験',
      short_name: 'JRN Prep',
      description: 'Real questions of Japan\'s National Nursing Examination with official answers, explanations in English, and cards for the words the exam uses.',
      lang: 'en',
      display: 'standalone',
      start_url: '.',
      scope: '.',
      background_color: '#f7f9f8',
      theme_color: '#f7f9f8',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,json,png,webp}'],  // the data too: every question works offline
      maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      skipWaiting: true,
      clientsClaim: true,
    },
  })],
  server: { port: 5220, strictPort: true },
  preview: { port: 5221, strictPort: true },
  test: { testTimeout: 60_000, include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
})
