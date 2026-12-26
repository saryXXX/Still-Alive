import { defineConfig } from 'vite';
import { files } from './tools/files.js';

export default defineConfig({
  // Relative paths, so a build also works from a subfolder (itch.io, GitHub Pages).
  base: './',
  plugins: [files()],
  server: { port: 5180, strictPort: true, host: '127.0.0.1' },
  build: { chunkSizeWarningLimit: 900 },
});
