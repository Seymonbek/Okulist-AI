import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const sharedServerConfig = {
  port: 5174,
  host: true,
  allowedHosts: ['.trycloudflare.com', '.ngrok-free.app', '.ngrok-free.dev', '.loca.lt'],
  proxy: {
    '/api': {
      target: process.env.VITE_API_PROXY || 'http://127.0.0.1:8001',
      changeOrigin: true,
    },
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: sharedServerConfig,
  preview: sharedServerConfig,
})

