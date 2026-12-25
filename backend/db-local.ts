import 'dotenv/config';
import EmbeddedPostgres from 'embedded-postgres';
import { existsSync } from 'node:fs';
import path from 'node:path';

const url = new URL(process.env.DATABASE_URL || 'postgresql://editor:editor-local@127.0.0.1:5432/editor');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('Local database must use localhost');

const database = url.pathname.slice(1);
if (!/^[a-zA-Z0-9_]+$/.test(database)) throw new Error('Invalid database name');

const databaseDir = path.resolve(process.env.EDITOR_PG_DIR || 'data/postgres');
const pg = new EmbeddedPostgres({
  databaseDir,
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  port: Number(url.port || 5432),
  persistent: true,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  authMethod: 'scram-sha-256',
  postgresFlags: ['-h', '127.0.0.1'],
});

if (!existsSync(path.join(databaseDir, 'PG_VERSION'))) await pg.initialise();
await pg.start();

const client = pg.getPgClient('postgres', '127.0.0.1');
try {
  await client.connect();
  const result = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
  if (!result.rowCount) await pg.createDatabase(database);
} finally {
  await client.end();
}

console.log('PostgreSQL ready on port ' + (url.port || 5432));

let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  await pg.stop();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
