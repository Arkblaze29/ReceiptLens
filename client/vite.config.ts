import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Dev only: forward API calls to the Express server. In production Express serves this app.
    proxy: { '/api': 'http://localhost:3001' },
    // Allow importing ../shared (types, money, totals) from outside client/.
    fs: { allow: ['..'] },
  },
})
