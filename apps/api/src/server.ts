import { app } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';

let server: ReturnType<typeof app.listen> | undefined;

async function start(): Promise<void> {
  await connectDatabase();
  server = app.listen(env.PORT, env.HOST, () => {
    console.info(`StagePilot API listening on http://${env.HOST}:${env.PORT}`);
  });
}

async function shutdown(signal: string): Promise<void> {
  console.info(`${signal} received; shutting down StagePilot API.`);
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

start().catch((error: unknown) => {
  console.error('Unable to start StagePilot API:', error);
  process.exit(1);
});
