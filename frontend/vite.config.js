import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiPort = process.env.PORT || 4000;

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
    cssTarget: ['safari15', 'chrome90', 'firefox90', 'edge90'],
  },
  server: {
    port: 5173,
    // Listen on your LAN too, so you can open the dev site on your phone at http://<your-computer-ip>:5173
    host: true,
    // Let a Cloudflare quick tunnel (cloudflared tunnel --url http://localhost:5173) reach the dev site.
    allowedHosts: ['.trycloudflare.com'],
    proxy: {
      '/api': `http://localhost:${apiPort}`,
      '/media': `http://localhost:${apiPort}`,
    },
  },
});
