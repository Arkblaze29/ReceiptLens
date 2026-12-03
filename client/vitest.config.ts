import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Screen tests: React components in a jsdom page. fetch is stubbed per test; nothing reaches a server or Gemini.
export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  test: {
    environment: 'jsdom',
    include: ['test/**/*.test.tsx'],
  },
})
