import { startServer } from './server';

const port = Number(process.env.PORT ?? 8787);
const server = await startServer({ port });
console.log(`co-op server on ws://localhost:${server.port}/ws`);
