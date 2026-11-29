import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `npm run dev` proxies the API to a running Tracker web address (nginx serves both
// /graphql and /api there). Override with TRACKER_SERVER=http://host:8080.
const server = process.env.TRACKER_SERVER ?? 'http://127.0.0.1:8080';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: { '/graphql': server, '/api': server },
  },
  test: { environment: 'node' },
});
