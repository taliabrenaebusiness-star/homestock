import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// base './' keeps every path relative, so the same build works at a domain
// root (Netlify, Cloudflare) or in a sub-folder (GitHub Pages).
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png'],
      manifest: {
        id: './', name: 'HomeStock', short_name: 'HomeStock',
        description: 'Household inventory, use-first dates and groceries.',
        start_url: './', scope: './', display: 'standalone', orientation: 'portrait',
        background_color: '#FAF7F1', theme_color: '#FAF7F1',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,wasm,webmanifest}'],
        globIgnores: ['ocr/**'],
        maximumFileSizeToCacheInBytes: 6_000_000,
        // The text-reading engine is ~7 MB, so it is cached on first use rather than at install.
        runtimeCaching: [{
          urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
          handler: 'CacheFirst',
          options: { cacheName: 'homestock-ocr-v1', cacheableResponse: { statuses: [200] } }
        }]
      }
    })
  ]
});
