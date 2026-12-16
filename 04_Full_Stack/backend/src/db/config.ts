import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgresDataStore, SqliteDataStore, type DataStore } from './repository.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createConfiguredStore(): DataStore {
  if (process.env.DATABASE_URL) {
    console.log('Using PostgreSQL persistence');
    return new PostgresDataStore(process.env.DATABASE_URL);
  }
  const dbPath = process.env.SQLITE_PATH || path.join(__dirname, '..', '..', 'data', 'taskpulse.db');
  console.log(`Using local SQLite persistence (${dbPath})`);
  return new SqliteDataStore(dbPath);
}
