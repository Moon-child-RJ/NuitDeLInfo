import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En developpement local, les appels /api sont relayes vers le backend Express.
export default defineConfig({
  // Sous-dossier de publication (ex. GitHub Pages : /NuitDeLInfo/), racine par defaut
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
});
