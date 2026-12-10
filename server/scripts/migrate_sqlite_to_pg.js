const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const sqlite3 = require('sqlite3').verbose();
const { Client } = require('pg');

const sqlitePath = path.join(__dirname, '../interext_quotations.db');

const pgConfig = {
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'quotations_software',
};

function mapSqliteTypeToPg(col, createSql) {
  const upperType = (col.type || 'TEXT').toUpperCase();
  const isPk = col.pk === 1;
  const isAutoInc = isPk && /AUTOINCREMENT/i.test(createSql);

  if (isAutoInc || (isPk && upperType === 'INTEGER')) {
    return 'SERIAL PRIMARY KEY';
  }

  let pgType = 'TEXT';
  if (upperType.includes('INT')) pgType = 'INTEGER';
  else if (upperType.includes('REAL') || upperType.includes('FLOAT') || upperType.includes('DOUBLE')) pgType = 'DOUBLE PRECISION';
  else if (upperType.includes('DATETIME') || upperType.includes('TIMESTAMP')) pgType = 'TIMESTAMP';
  else if (upperType.includes('BLOB')) pgType = 'BYTEA';

  const parts = [pgType];
  if (col.pk) parts.push('PRIMARY KEY');

  // Check UNIQUE in createSql for this column
  const colRegex = new RegExp(`\\b${col.name}\\b[^,\\n)]*\\bUNIQUE\\b`, 'i');
  if (colRegex.test(createSql)) {
    parts.push('UNIQUE');
  }

  if (col.notnull && !isPk) {
    parts.push('NOT NULL');
  }

  if (col.dflt_value !== null && col.dflt_value !== undefined) {
    let def = String(col.dflt_value).trim();
    if (/^CURRENT_TIMESTAMP$/i.test(def)) {
      parts.push('DEFAULT CURRENT_TIMESTAMP');
    } else if (/^datetime\('now'\)$/i.test(def)) {
      parts.push('DEFAULT CURRENT_TIMESTAMP');
    } else {
      parts.push(`DEFAULT ${def}`);
    }
  }

  return parts.join(' ');
}

function sqliteAll(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
  });
}

async function ensureDatabaseExists() {
  const adminClient = new Client({
    host: pgConfig.host,
    port: pgConfig.port,
    user: pgConfig.user,
    password: pgConfig.password,
    database: 'postgres',
  });
  await adminClient.connect();
  const res = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [pgConfig.database]);
  if (res.rowCount === 0) {
    await adminClient.query(`CREATE DATABASE "${pgConfig.database}"`);
    console.log(`Created PostgreSQL database: ${pgConfig.database}`);
  } else {
    console.log(`PostgreSQL database already exists: ${pgConfig.database}`);
  }
  await adminClient.end();
}

async function migrate() {
  await ensureDatabaseExists();

  const sqliteDb = new sqlite3.Database(sqlitePath, sqlite3.OPEN_READONLY);
  const pgClient = new Client(pgConfig);
  await pgClient.connect();

  try {
    const existing = await pgClient.query("SELECT tablename FROM pg_tables WHERE schemaname = current_schema() LIMIT 1");
    if (existing.rowCount) throw new Error('Migration requires an empty destination schema.');
    const tables = await sqliteAll(
      sqliteDb,
      "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    );

    console.log(`Found ${tables.length} tables in SQLite.`);

    let totalSqliteRows = 0;
    let totalPgRows = 0;

    for (const tbl of tables) {
      const tableName = tbl.name;
      const cols = await sqliteAll(sqliteDb, `PRAGMA table_info("${tableName}")`);
      const colDefs = cols.map((c) => `"${c.name}" ${mapSqliteTypeToPg(c, tbl.sql || '')}`);

      await pgClient.query(`CREATE TABLE "${tableName}" (${colDefs.join(', ')})`);

      const rows = await sqliteAll(sqliteDb, `SELECT * FROM "${tableName}"`);
      totalSqliteRows += rows.length;

      if (rows.length > 0) {
        const colNames = cols.map((c) => `"${c.name}"`).join(', ');
        const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
        const insertSql = `INSERT INTO "${tableName}" (${colNames}) VALUES (${placeholders})`;

        await pgClient.query('BEGIN');
        try {
          for (const row of rows) {
            const values = cols.map((c) => {
              let val = row[c.name];
              if (val === undefined) return null;
              // Sanitize invalid timestamp strings if any
              if ((c.type || '').toUpperCase().includes('DATETIME') && typeof val === 'string' && val.trim() === '') {
                return null;
              }
              return val;
            });
            await pgClient.query(insertSql, values);
          }
          await pgClient.query('COMMIT');
        } catch (err) {
          await pgClient.query('ROLLBACK');
          throw new Error(`Failed inserting into ${tableName}: ${err.message}`);
        }
      }

      // Reset SERIAL sequence if 'id' column exists
      const hasId = cols.some((c) => c.name === 'id' && c.pk === 1);
      if (hasId) {
        await pgClient.query(
          `SELECT setval(pg_get_serial_sequence('"${tableName}"', 'id'), COALESCE((SELECT MAX(id) FROM "${tableName}"), 1), true)`
        );
      }

      const countRes = await pgClient.query(`SELECT COUNT(*)::int AS cnt FROM "${tableName}"`);
      const pgCount = countRes.rows[0].cnt;
      totalPgRows += pgCount;

      if (pgCount !== rows.length) {
        throw new Error(`Row count mismatch on ${tableName}: SQLite=${rows.length}, PG=${pgCount}`);
      }
      console.log(`  [OK] ${tableName}: ${pgCount} rows migrated`);
    }

    console.log(`\nMigration complete! Total rows migrated: ${totalPgRows} / ${totalSqliteRows}`);
  } finally {
    sqliteDb.close();
    await pgClient.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
