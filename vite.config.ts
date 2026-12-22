import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Chemins relatifs : le même build fonctionne en local et sous /<dépôt>/ sur GitHub Pages.
export default defineConfig({ base: './', plugins: [react()], build: { target: 'es2022', chunkSizeWarningLimit: 1200 } });
