import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages: https://lewang2506.github.io/xinhangdao/speech/
  base: '/xinhangdao/speech/',
  build: {
    // 输出到仓库根目录的 speech/（master 分支即 Pages 源）
    outDir: '../../speech',
    emptyOutDir: true,
  },
})
