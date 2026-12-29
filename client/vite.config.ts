import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // The API port is defined once, in server/.env.
  const { API_PORT: apiPort = '3000' } = loadEnv(mode, '../server', 'API_PORT');
  return {
    plugins: [react(), tailwindcss()],
    // Hundreds of small flags would otherwise become a part of the style sheet.
    build: { assetsInlineLimit: (file) => (file.includes('flag-icons') ? false : undefined) },
    server: {
      port: 5173,
      // CLIENT_ORIGIN contains the port, so another port must not be chosen silently.
      strictPort: true,
      proxy: { '/api': `http://localhost:${apiPort}` },
    },
  };
});
