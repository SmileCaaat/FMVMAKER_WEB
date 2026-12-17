import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { localCoursesPlugin } from './scripts/local-courses-plugin.mjs'

// https://vite.dev/config/
export default defineConfig({
  // 本地课程：把仓库 Project 目录当课程库，供「本地课程」按钮读取
  plugins: [
    react(),
    tailwindcss(),
    localCoursesPlugin({ rootDir: path.resolve(__dirname, './Project') }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: true,
    port: 5173,
    open: true,
  },
})
