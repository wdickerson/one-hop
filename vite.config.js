import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import { createHandler } from './server/handler.js';
import { airportMiddleware } from './server/local.js';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ mode }) => {
  // Only read the server setting. Never define it in client code or prefix it VITE_.
  const { ADB_API_KEY } = loadEnv(mode, root, 'ADB_');
  const handler = createHandler({ apiKey: ADB_API_KEY });
  const attach = (server) => { server.middlewares.use(airportMiddleware(handler)); };
  return {
    plugins: [{ name: 'local-airport-api', configureServer: attach, configurePreviewServer: attach }],
    server: {
      host: '127.0.0.1',
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**'] },
    },
  };
});