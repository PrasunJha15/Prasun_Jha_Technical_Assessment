import 'dotenv/config';
import { createApp } from './app.js';
import { createConfiguredStore } from './db/config.js';

const PORT = Number(process.env.PORT || 4000);

async function start() {
  const store = createConfiguredStore();
  await store.init();

  const app = createApp({ store });
  const server = app.listen(PORT, () => {
    console.log(`TaskPulse API running on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await store.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
