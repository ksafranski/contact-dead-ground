import { defineConfig } from 'vite';
import { writeFile } from 'node:fs/promises';

const FILE = new URL('./public/asset-settings.json', import.meta.url);

// Dev only: lets the workshop's "Save to project" button write tuned values to disk.
const saveSettings = {
  name: 'save-settings',
  configureServer(server) {
    server.middlewares.use('/__save-settings', (req, res) => {
      const sameOrigin = req.headers.origin === `http://${req.headers.host}`;
      if (req.method !== 'POST' || !sameOrigin) { res.statusCode = 403; return res.end(); }
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 1e5) req.destroy(); });
      req.on('end', async () => {
        try {
          await writeFile(FILE, JSON.stringify(JSON.parse(body), null, 2) + '\n');
          res.end('ok');
        } catch (e) { res.statusCode = 400; res.end(String(e)); }
      });
    });
  },
};

export default defineConfig({
  plugins: [saveSettings],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/asset-settings.json'] } },
  // Two pages: the game at /, and the workshop it is made in at /stage
  build: { chunkSizeWarningLimit: 1500, rolldownOptions: { input: { index: 'index.html', stage: 'stage.html' } } },
});
