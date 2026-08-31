import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' usa rutas relativas, para que funcione sin importar
// el nombre del repositorio en GitHub Pages.
export default defineConfig({
  plugins: [react()],
  base: './',
});
