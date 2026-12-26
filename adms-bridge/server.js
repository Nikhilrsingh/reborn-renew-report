const express = require('express');
const app = express();

app.use(express.text({ type: '*/*', limit: '5mb' }));
app.use(express.json());

// 🔴 Environment variable se aayega (Render mein set karenge)
const APPSCRIPT_URL = process.env.APPSCRIPT_URL || 'YOUR_DEPLOYED_WEB_APP_URL_HERE';
const API_SECRET = process.env.API_SECRET || 'reborn2026secret';

// In-memory command queue (eSSL device har poll par yahan se command uthayega)
let commandQueue = [];
let cmdCounter = 1000;

// Health check (UptimeRobot ke liye)
app.get('/', (req, res) => {
  res.send('Reborn Fitness ADMS Bridge is LIVE');
});

// 1. Machine Handshake (GET /iclock/cdata)
app.get('/iclock/cdata', (req, res) => {
  const sn = req.query.SN || 'UNKNOWN';
  console.log(`[HANDSHAKE] Device SN: ${sn}`);
  res.set('Content-Type', 'text/plain');
  res.send(
    `GET OPTION FROM: ${sn}\n` +
    `Stamp=9999\n` +
    `OpStamp=9999\n` +
    `ErrorDelay=30\n` +
    `Delay=10\n` +
    `TransTimes=00:00;14:05\n` +
    `TransInterval=1\n` +
    `TransFlag=TransData AttLog OpLog\n` +
    `TimeZone=330\n` +
    `Realtime=1\n` +
    `Encrypt=0\n`
  );
});

// 2. Machine Attendance Push (POST /iclock/cdata)
app.post('/iclock/cdata', async (req, res) => {
  const table = req.query.table || '';
  const body = typeof req.body === 'string' ? req.body : '';

  if (table === 'ATTLOG' && body.trim()) {
    const lines = body.trim().split('\n');
    for (const line of lines) {
      // Standard eSSL ADMS format: PIN \t YYYY-MM-DD HH:MM:SS \t Status \t Verify ...
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 3) {
        const appId = parts[0];
        const dateStr = parts[1]; // YYYY-MM-DD
        const timeStr = parts[2]; // HH:MM:SS
        console.log(`[ATTENDANCE] AppID=${appId} Date=${dateStr} Time=${timeStr}`);

        // Forward to Google Sheets Web App
        if (APPSCRIPT_URL && APPSCRIPT_URL.startsWith('http')) {
          try {
            await fetch(APPSCRIPT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'attendancePunch',
                appId,
                date: dateStr,
                time: timeStr,
                source: 'eSSL-ADMS'
              })
            });
          } catch (err) {
            console.error('[SHEET ERROR]', err.message);
          }
        }
      }
    }
  }

  res.set('Content-Type', 'text/plain');
  res.send('OK');
});

// 3. Machine Command Polling (GET /iclock/getrequest)
app.get('/iclock/getrequest', (req, res) => {
  res.set('Content-Type', 'text/plain');
  if (commandQueue.length === 0) {
    return res.send('OK');
  }
  const nextCmd = commandQueue.shift();
  console.log(`[PUSH TO MACHINE] ${nextCmd}`);
  res.send(nextCmd);
});

// 4. Machine Command Acknowledgment (POST /iclock/devicecmd)
app.post('/iclock/devicecmd', (req, res) => {
  console.log(`[DEVICE ACK] ${req.body}`);
  res.set('Content-Type', 'text/plain');
  res.send('OK');
});

// 5. Google Sheet se Access Allow/Block Trigger (POST /api/sync-access)
app.post('/api/sync-access', (req, res) => {
  const { secret, appId, name, active } = req.body || {};
  if (secret !== API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!appId) {
    return res.status(400).json({ error: 'appId required' });
  }

  cmdCounter++;
  if (active) {
    // Allow user on machine (group 1 = active door access)
    const cmd = `C:${cmdCounter}:DATA UPDATE USERINFO PIN=${appId}\tName=${name || ''}\tPri=0\tGrp=1`;
    commandQueue.push(cmd);
  } else {
    // Block user from opening gate (group 0 / remove privilege)
    const cmd = `C:${cmdCounter}:DATA DELETE USERINFO PIN=${appId}`;
    commandQueue.push(cmd);
  }

  res.json({ status: 'queued', appId, active, queueLength: commandQueue.length });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ADMS Bridge listening on port ${PORT}`);
});
