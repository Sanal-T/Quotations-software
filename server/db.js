const path = require('path');
const { AsyncLocalStorage } = require('node:async_hooks');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { Pool } = require('pg');

if (process.env.REQUIRE_POSTGRES === 'true') {
  for (const key of ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']) {
    if (!process.env[key]?.trim()) throw new Error(`${key} is required for PostgreSQL deployment.`);
  }
}

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'quotations_software',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: 30000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

const CONFLICT_KEY_BY_TABLE = {
  custom_materials: 'name',
  app_settings: 'key',
  users: 'username',
};

function replacePlaceholders(sql) {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function convertSql(rawSql) {
  let sql = rawSql.trim();

  // PRAGMA table_info(table)
  const pragmaMatch = sql.match(/^PRAGMA\s+table_info\s*\(\s*["'`]?(\w+)["'`]?\s*\)\s*;?$/i);
  if (pragmaMatch) {
    const tbl = pragmaMatch[1];
    return `SELECT column_name AS name, data_type AS type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '${tbl}' ORDER BY ordinal_position`;
  }

  // SQLite DDL / function conversions
  sql = sql.replace(/INTEGER\s+PRIMARY\s+KEY\s+AUTOINCREMENT/gi, 'SERIAL PRIMARY KEY');
  sql = sql.replace(/DATETIME\s+DEFAULT\s+CURRENT_TIMESTAMP/gi, 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP');
  sql = sql.replace(/datetime\s*\(\s*'now'\s*\)/gi, 'CURRENT_TIMESTAMP');

  // INSERT OR IGNORE -> INSERT ... ON CONFLICT DO NOTHING
  if (/^INSERT\s+OR\s+IGNORE\s+INTO\s+/i.test(sql)) {
    sql = sql.replace(/^INSERT\s+OR\s+IGNORE\s+INTO\s+/i, 'INSERT INTO ');
    if (!/ON\s+CONFLICT/i.test(sql)) {
      sql = sql.replace(/;?\s*$/, ' ON CONFLICT DO NOTHING');
    }
  }

  // INSERT OR REPLACE INTO table (cols...) VALUES (...)
  if (/^INSERT\s+OR\s+REPLACE\s+INTO\s+/i.test(sql)) {
    sql = sql.replace(/^INSERT\s+OR\s+REPLACE\s+INTO\s+/i, 'INSERT INTO ');
    const colsMatch = sql.match(/^INSERT\s+INTO\s+["'`]?(\w+)["'`]?\s*\(([^)]+)\)/i);
    if (colsMatch && !/ON\s+CONFLICT/i.test(sql)) {
      const tableName = colsMatch[1].toLowerCase();
      const cols = colsMatch[2].split(',').map((c) => c.trim().replace(/["'`]/g, ''));
      const conflictCol = cols.includes('id')
        ? 'id'
        : CONFLICT_KEY_BY_TABLE[tableName] && cols.includes(CONFLICT_KEY_BY_TABLE[tableName])
          ? CONFLICT_KEY_BY_TABLE[tableName]
          : null;
      const updateCols = conflictCol ? cols.filter((c) => c !== conflictCol) : [];
      if (conflictCol && updateCols.length > 0) {
        const setClause = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');
        sql = sql.replace(/;?\s*$/, ` ON CONFLICT ("${conflictCol}") DO UPDATE SET ${setClause}`);
      } else {
        sql = sql.replace(/;?\s*$/, ' ON CONFLICT DO NOTHING');
      }
    }
  }

  // ALTER TABLE ADD COLUMN IF NOT EXISTS safety
  if (/^ALTER\s+TABLE\s+\w+\s+ADD\s+COLUMN\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql)) {
    sql = sql.replace(/^(ALTER\s+TABLE\s+\w+\s+ADD\s+COLUMN\s+)/i, '$1IF NOT EXISTS ');
  }

  return replacePlaceholders(sql);
}

/**
 * Normalizes sqlite3-style arguments:
 *   (cb)
 *   (paramsArray, cb)
 *   (p1, p2, ..., cb)
 */
function normalizeArgs(...rawArgs) {
  let callback = null;
  const items = [...rawArgs];
  if (items.length > 0 && typeof items[items.length - 1] === 'function') {
    callback = items.pop();
  }
  if (items.length === 0) {
    return { args: [], callback };
  }
  if (items.length === 1) {
    const p = items[0];
    if (p === undefined || p === null) return { args: [], callback };
    return { args: Array.isArray(p) ? p : [p], callback };
  }
  return { args: items, callback };
}

// Serialized FIFO queue + dedicated transaction client so BEGIN/COMMIT/ROLLBACK and db.serialize() behave identically to sqlite3
let execQueue = Promise.resolve();
const transactionScope = new AsyncLocalStorage();
const quoteActor = new AsyncLocalStorage();

// Keep attribution local to this write, even when staff share a pooled connection.
async function executeWrite(executor, sql, args) {
  const actor = quoteActor.getStore();
  if (!actor || !/^(INSERT INTO|UPDATE|DELETE FROM)\s+quotations\b/i.test(sql.trim())) {
    return executor.query(sql, args);
  }
  const ownTransaction = executor === pool;
  const client = ownTransaction ? await pool.connect() : executor;
  try {
    if (ownTransaction) await client.query('BEGIN');
    await client.query("SELECT set_config('app.quote_actor', $1, true)", [JSON.stringify(actor)]);
    const result = await client.query(sql, args);
    if (ownTransaction) await client.query('COMMIT');
    return result;
  } catch (error) {
    if (ownTransaction) await client.query('ROLLBACK');
    throw error;
  } finally {
    if (ownTransaction) client.release();
  }
}

function enqueue(fn) {
  const runPromise = execQueue.then(fn);
  // Keep queue advancing even if one task throws
  execQueue = runPromise.catch(() => {});
  return runPromise;
}

async function runOnExecutor(sql, args) {
  const trimmed = sql.trim();
  const scope = transactionScope.getStore();

  if (/^BEGIN(\s+TRANSACTION)?\s*;?$/i.test(trimmed)) {
    if (!scope || scope.client) throw new Error('BEGIN requires a fresh database scope');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      scope.client = client;
    } catch (error) {
      client.release(error);
      throw error;
    }
    return { rows: [], rowCount: 0 };
  }

  if (/^(COMMIT|END)(\s+TRANSACTION)?\s*;?$/i.test(trimmed)) {
    if (scope?.client) {
      const client = scope.client;
      scope.client = null;
      try {
        if (scope.error) {
          await client.query('ROLLBACK');
          throw scope.error;
        }
        const result = await client.query('COMMIT');
        if (result.command !== 'COMMIT') throw new Error('Database transaction rolled back');
        return result;
      } finally {
        client.release();
      }
    }
    return { rows: [], rowCount: 0 };
  }

  if (/^ROLLBACK(\s+TRANSACTION)?\s*;?$/i.test(trimmed)) {
    if (scope?.client) {
      const client = scope.client;
      scope.client = null;
      try {
        return await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    }
    return { rows: [], rowCount: 0 };
  }

  const executor = scope?.client || pool;
  return executeWrite(executor, sql, args);
}

const db = {
  pool,
  quoteActor,

  serialize(fn) {
    if (typeof fn === 'function') transactionScope.run({ client: null }, fn);
  },

  get(sql, ...rawArgs) {
    const { args, callback } = normalizeArgs(...rawArgs);
    const pgSql = convertSql(sql);
    return enqueue(() => runOnExecutor(pgSql, args))
      .then((res) => {
        if (callback) callback(null, res.rows[0]);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  },

  all(sql, ...rawArgs) {
    const { args, callback } = normalizeArgs(...rawArgs);
    const pgSql = convertSql(sql);
    return enqueue(() => runOnExecutor(pgSql, args))
      .then((res) => {
        if (callback) callback(null, res.rows);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  },

  run(sql, ...rawArgs) {
    const { args, callback } = normalizeArgs(...rawArgs);
    const pgSql = convertSql(sql);
    const isInsert = /^\s*INSERT\s+INTO\s+/i.test(pgSql);
    const hasReturning = /\bRETURNING\b/i.test(pgSql);

    const execQuery = () =>
      enqueue(async () => {
        const txClient = transactionScope.getStore()?.client;
        if (isInsert && !hasReturning) {
          const executor = txClient || pool;
          try {
            if (txClient) await txClient.query('SAVEPOINT sp_returning_id');
            const res = await executeWrite(executor, `${pgSql.replace(/;?\s*$/, '')} RETURNING id`, args);
            if (txClient) await txClient.query('RELEASE SAVEPOINT sp_returning_id');
            return { lastID: res.rows[0]?.id ?? null, changes: res.rowCount ?? 0 };
          } catch (err) {
            if (txClient) {
              try {
                await txClient.query('ROLLBACK TO SAVEPOINT sp_returning_id');
              } catch (_) {}
            }
            // If table has no 'id' column, retry without RETURNING id
            if (err && err.code === '42703') {
              const res = await executeWrite(executor, pgSql, args);
              return { lastID: null, changes: res.rowCount ?? 0 };
            }
            throw err;
          }
        } else {
          const res = await runOnExecutor(pgSql, args);
          return { lastID: res.rows?.[0]?.id ?? null, changes: res.rowCount ?? 0, row: res.rows?.[0] };
        }
      });

    return execQuery()
      .then((ctx) => {
        if (typeof callback === 'function') callback.call(ctx, null);
        return null;
      })
      .catch((err) => {
        if (typeof callback === 'function') {
          callback.call({ lastID: null, changes: 0 }, err);
        } else {
          console.error('[DB_RUN_ERROR]', err?.message || err);
        }
        const scope = transactionScope.getStore();
        if (scope?.client) scope.error ||= err;
        return err;
      });
  },

  prepare(sql) {
    const pending = [];
    return {
      run(...rawArgs) {
        const p = db.run(sql, ...rawArgs);
        pending.push(p);
        return p;
      },
      finalize(cb) {
        Promise.allSettled(pending).then(results => {
          const failure = results.find(result => result.status === 'rejected' || result.value instanceof Error);
          if (typeof cb === 'function') cb(failure?.reason || failure?.value || null);
        });
      },
    };
  },

  exec(sql, cb) {
    return enqueue(() => runOnExecutor(convertSql(sql), []))
      .then(() => {
        if (typeof cb === 'function') cb(null);
      })
      .catch((err) => {
        if (typeof cb === 'function') cb(err);
      });
  },
};

module.exports = db;
