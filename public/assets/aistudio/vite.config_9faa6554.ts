import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In Docker, these point at service hostnames. Locally they default to localhost.
const services = {
  tts: process.env.TTS_URL ?? 'http://localhost:7001',
  voice: process.env.VOICE_URL ?? 'http://localhost:7002',
  content: process.env.CONTENT_URL ?? 'http://localhost:7003',
  sync: process.env.SYNC_URL ?? 'http://localhost:7004',
};

const proxy = (target: string, prefix: string) => ({
  target,
  changeOrigin: true,
  rewrite: (path: string) => path.replace(new RegExp(`^/api/${prefix}`), ''),
});

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api/tts': proxy(services.tts, 'tts'),
      '/api/voice': proxy(services.voice, 'voice'),
      '/api/content': proxy(services.content, 'content'),
      '/api/sync': proxy(services.sync, 'sync'),
    },
  },
});
