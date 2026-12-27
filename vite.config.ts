import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base lets the same static build run on localhost and GitHub Pages (/aiconnect-seal/).
export default defineConfig({
  base: './',
  plugins: [react()],
});
