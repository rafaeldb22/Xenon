import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    watch: {
      ignored: ['**/.toolchain/**', '**/src-tauri/**', '**/test-results/**'],
    },
  },
})
