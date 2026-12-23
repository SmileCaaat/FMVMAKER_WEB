import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

// Only the mobile selection form and moderation desk are exposed to the LAN.
export default defineConfig({
  envPrefix: 'BOARD_BUILD_',
  plugins: [react()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir: 'public/pack-template',
    emptyOutDir: false,
    lib: {
      entry: resolve(__dirname, 'src/standalone/board.tsx'),
      name: 'FlowBoard',
      formats: ['iife'],
      fileName: () => 'board.js',
    },
    cssCodeSplit: false,
    rollupOptions: { output: { assetFileNames: 'board.css' } },
  },
})
