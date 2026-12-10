const http = require('http');
const db = require('../db');

let lastSyncStatus = {
  status: 'Idle',
  lastSyncedAt: null,
  updatedCount: 0,
  message: 'Tally Cloud Auto-Sync Service Ready.'
};

function getTallySyncStatus() {
  return lastSyncStatus;
}

// Perform Live HTTP XML Query to Tally Cloud Server (103.25.126.203:9000)
async function performTallySync(hostOverride, portOverride) {
  const tallyHost = hostOverride || process.env.TALLY_HOST || '103.25.126.203';
  const tallyPort = portOverride || parseInt(process.env.TALLY_PORT || '9000');

  const xmlPayload = `
    <ENVELOPE>
      <HEADER>
        <TALLYREQUEST>Export Data</TALLYREQUEST>
      </HEADER>
      <BODY>
        <EXPORTDATA>
          <REQUESTDESC>
            <REPORTNAME>Stock Summary</REPORTNAME>
            <STATICVARIABLES>
              <SVEXPORTFORMAT>$$SysName:XML</SVEXPORTFORMAT>
            </STATICVARIABLES>
          </REQUESTDESC>
        </EXPORTDATA>
      </BODY>
    </ENVELOPE>
  `;

  return new Promise((resolve) => {
    lastSyncStatus.status = 'Syncing';

    const req = http.request({
      hostname: tallyHost,
      port: tallyPort,
      path: '/',
      method: 'POST',
      timeout: 10000,
      headers: {
        'Content-Type': 'text/xml',
        'Content-Length': Buffer.byteLength(xmlPayload)
      }
    }, (res) => {
      let xmlData = '';
      res.on('data', chunk => xmlData += chunk);
      res.on('end', async () => {
        let client;
        try {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            throw new Error('Tally returned HTTP ' + res.statusCode);
          }
          const matches = [...xmlData.matchAll(/<DSPDISPNAME>(.*?)<\/DSPDISPNAME>[\s\S]*?<DSPCLRATE>(.*?)<\/DSPCLRATE>/gi)];
          client = await db.pool.connect();
          await client.query('BEGIN');
          let updatedCount = 0;
          for (const [, name, rawRate] of matches) {
            const rate = Number.parseFloat(rawRate.trim().replace(/,/g, ''));
            if (!Number.isFinite(rate) || rate <= 0) continue;
            const { rows } = await client.query(
              'SELECT id, name, default_rate FROM materials WHERE LOWER(TRIM(name)) = LOWER(TRIM($1)) FOR UPDATE',
              [name]
            );
            if (rows.length !== 1) continue;
            const item = rows[0];
            const difference = rate - item.default_rate;
            if (Math.abs(difference) <= 0.01) continue;
            const percent = item.default_rate > 0 ? Math.round(difference / item.default_rate * 10000) / 100 : 0;
            await client.query('UPDATE materials SET default_rate = $1 WHERE id = $2', [rate, item.id]);
            await client.query(
              'INSERT INTO material_rate_history (material_id, material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES ($1,$2,$3,$4,$5,$6,$7)',
              [item.id, item.name, item.default_rate, rate, difference, percent, 'Tally Cloud Auto-Sync']
            );
            updatedCount += 1;
          }
          await client.query('COMMIT');
          lastSyncStatus = { status: 'Online', lastSyncedAt: new Date().toISOString(), updatedCount, message: 'Updated ' + updatedCount + ' material rates.' };
          resolve({ success: true, ...lastSyncStatus });
        } catch (error) {
          if (client) await client.query('ROLLBACK').catch(() => {});
          lastSyncStatus = { status: 'Offline', lastSyncedAt: new Date().toISOString(), updatedCount: 0, message: error.message };
          resolve({ success: false, ...lastSyncStatus });
        } finally {
          client?.release();
        }
      });
    });

    req.on('error', (err) => {
      lastSyncStatus = {
        status: 'Offline',
        lastSyncedAt: new Date().toISOString(),
        updatedCount: 0,
        message: `Cloud Tally at ${tallyHost}:${tallyPort} unreachable. (${err.message})`
      };
      resolve({ success: false, ...lastSyncStatus });
    });

    req.on('timeout', () => {
      req.destroy();
      lastSyncStatus = {
        status: 'Timeout',
        lastSyncedAt: new Date().toISOString(),
        updatedCount: 0,
        message: `Cloud Tally at ${tallyHost}:${tallyPort} request timed out.`
      };
      resolve({ success: false, ...lastSyncStatus });
    });

    req.write(xmlPayload);
    req.end();
  });
}

// Start Automated Background Polling Service (runs every N minutes)
function startTallyAutoSyncService() {
  const isEnabled = process.env.TALLY_AUTO_SYNC_ENABLED !== 'false';
  if (!isEnabled) {
    console.log('[TALLY AUTO-SYNC] Automated background sync disabled via environment.');
    return;
  }

  const intervalMins = parseInt(process.env.TALLY_SYNC_INTERVAL_MINS || '15');
  const intervalMs = intervalMins * 60 * 1000;

  console.log(`=================================================`);
  console.log(` [TALLY AUTO-SYNC DAEMON INITIALIZED]`);
  console.log(` Target Cloud Server: http://${process.env.TALLY_HOST || '103.25.126.203'}:${process.env.TALLY_PORT || 9000}`);
  console.log(` Polling Frequency: Every ${intervalMins} Minutes (Automatic Zero-Touch Sync)`);
  console.log(`=================================================`);

  // Initial Sync on Server Startup
  setTimeout(() => performTallySync(), 3000);

  // Recurring Background Polling
  setInterval(() => {
    console.log('[TALLY AUTO-SYNC] Polling Tally Cloud Server for purchase rate updates...');
    performTallySync();
  }, intervalMs);
}

module.exports = {
  startTallyAutoSyncService,
  performTallySync,
  getTallySyncStatus
};
