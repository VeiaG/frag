/// <reference types="vitest/config" />
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import mdx from '@mdx-js/rollup'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [{ enforce: 'pre', ...mdx() }, react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: {
    port: 5299,
    strictPort: true,
    // The server (`npm run dev` starts it too) answers for accounts and cloud files.
    proxy: { '/api': process.env.FRAG_API ?? 'http://localhost:3001' },
    // Two quick writes in a row left the older version of a file in Vite's cache.
    watch: { awaitWriteFinish: { stabilityThreshold: 200, pollInterval: 50 } },
  },
  // Monaco is one big chunk, and there is no page without it.
  build: { chunkSizeWarningLimit: 6000 },
  test: { include: ['tests/**/*.test.ts'] },
})
