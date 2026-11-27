const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: parseInt(process.env.PGPORT || '5432', 10),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || 'postgres',
  database: process.env.PGDATABASE || 'quotations_software',
  max: 20,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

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
      const cols = colsMatch[2].split(',').map((c) => c.trim().replace(/["'`]/g, ''));
      const updateCols = cols.filter((c) => c !== 'id');
      if (updateCols.length > 0 && cols.includes('id')) {
        const setClause = updateCols.map((c) => `"${c}" = EXCLUDED."${c}"`).join(', ');
        sql = sql.replace(/;?\s*$/, ` ON CONFLICT (id) DO UPDATE SET ${setClause}`);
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

function normalizeArgs(params, cb) {
  if (typeof params === 'function') {
    return { args: [], callback: params };
  }
  if (params === undefined || params === null) {
    return { args: [], callback: cb };
  }
  return { args: Array.isArray(params) ? params : [params], callback: cb };
}

const db = {
  pool,

  serialize(fn) {
    if (typeof fn === 'function') fn();
  },

  get(sql, params, cb) {
    const { args, callback } = normalizeArgs(params, cb);
    const pgSql = convertSql(sql);
    pool
      .query(pgSql, args)
      .then((res) => {
        if (callback) callback(null, res.rows[0]);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  },

  all(sql, params, cb) {
    const { args, callback } = normalizeArgs(params, cb);
    const pgSql = convertSql(sql);
    pool
      .query(pgSql, args)
      .then((res) => {
        if (callback) callback(null, res.rows);
      })
      .catch((err) => {
        if (callback) callback(err);
      });
  },

  run(sql, params, cb) {
    const { args, callback } = normalizeArgs(params, cb);
    let pgSql = convertSql(sql);
    const isInsert = /^\s*INSERT\s+INTO\s+/i.test(pgSql);
    const hasReturning = /\bRETURNING\b/i.test(pgSql);

    const execQuery = async () => {
      if (isInsert && !hasReturning) {
        try {
          const res = await pool.query(`${pgSql.replace(/;?\s*$/, '')} RETURNING id`, args);
          return { lastID: res.rows[0]?.id ?? null, changes: res.rowCount ?? 0 };
        } catch (err) {
          // If table has no 'id' column, retry without RETURNING id
          if (err && err.code === '42703') {
            const res = await pool.query(pgSql, args);
            return { lastID: null, changes: res.rowCount ?? 0 };
          }
          throw err;
        }
      } else {
        const res = await pool.query(pgSql, args);
        return { lastID: res.rows?.[0]?.id ?? null, changes: res.rowCount ?? 0 };
      }
    };

    execQuery()
      .then((ctx) => {
        if (typeof callback === 'function') callback.call(ctx, null);
      })
      .catch((err) => {
        if (typeof callback === 'function') {
          callback.call({ lastID: null, changes: 0 }, err);
        } else {
          console.error('[DB_RUN_ERROR]', err?.message || err);
        }
      });
  },

  prepare(sql) {
    return {
      run(params, cb) {
        db.run(sql, params, cb);
      },
      finalize(cb) {
        if (typeof cb === 'function') cb(null);
      },
    };
  },

  exec(sql, cb) {
    pool
      .query(convertSql(sql))
      .then(() => {
        if (cb) cb(null);
      })
      .catch((err) => {
        if (cb) cb(err);
      });
  },
};

module.exports = db;
