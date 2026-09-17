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
      res.on('end', () => {
        const matches = [...xmlData.matchAll(/<DSPDISPNAME>(.*?)<\/DSPDISPNAME>[\s\S]*?<DSPCLRATE>(.*?)<\/DSPCLRATE>/gi)];
        let syncCount = 0;

        if (matches.length > 0) {
          db.all("SELECT id, name, default_rate FROM materials", [], (err, existingMaterials) => {
            if (err || !existingMaterials) return;

            const matMap = new Map();
            existingMaterials.forEach(m => matMap.set(m.name.toLowerCase().trim(), m));

            matches.forEach(m => {
              try {
                const matName = m[1].trim();
                const rawRate = m[2].replace(/[^0-9.]/g, '');
                const rateVal = parseFloat(rawRate);

                if (matName && !isNaN(rateVal) && rateVal > 0) {
                  const existing = matMap.get(matName.toLowerCase());
                  if (existing && Math.abs(existing.default_rate - rateVal) > 0.01) {
                    const oldRate = existing.default_rate;
                    const diff = rateVal - oldRate;
                    const pct = oldRate > 0 ? parseFloat(((diff / oldRate) * 100).toFixed(2)) : 0;

                    db.run("UPDATE materials SET default_rate = ? WHERE id = ?", [rateVal, existing.id], (uErr) => {
                      if (!uErr) syncCount++;
                    });

                    db.run("INSERT INTO material_rate_history (material_id, material_name, old_rate, new_rate, rate_diff, change_percent, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
                      [existing.id, existing.name, oldRate, rateVal, diff, pct, '⚡ Tally Cloud Auto-Sync']
                    );
                  }
                }
              } catch (e) {}
            });
          });
        }

        lastSyncStatus = {
          status: 'Online',
          lastSyncedAt: new Date().toISOString(),
          updatedCount: syncCount,
          message: `Live Tally Cloud Sync Active (${tallyHost}:${tallyPort}). Auto-updated ${syncCount} material rates.`
        };

        resolve({ success: true, ...lastSyncStatus });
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
