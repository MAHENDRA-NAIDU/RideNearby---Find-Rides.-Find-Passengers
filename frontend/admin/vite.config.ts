import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174, // Admin runs on port 5174 so passenger (5173) and admin can run side-by-side
    host: true,
  },
});

