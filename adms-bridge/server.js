const express = require('express');
const app = express();

app.use(express.text({ type: '*/*', limit: '5mb' }));
app.use(express.json());

// Har incoming request ko Render Logs mein print karega
app.use((req, res, next) => {
  console.log(`[INCOMING] ${req.method} ${req.originalUrl}`);
  next();
});

const APPSCRIPT_URL = process.env.APPSCRIPT_URL || 'https://script.google.com/macros/s/AKfycbxuWL-es4MslvOaiIINEODa4juqONrtQhiunUw0ar1NnTbjq8Fd4XSSBz-tN9t204w2/exec';
const API_SECRET = process.env.API_SECRET || 'reborn2026secret';

let commandQueue = [];
let cmdCounter = 1000;

app.get('/', (req, res) => {
  res.send('Reborn Fitness ADMS Bridge is LIVE');
});

// 1. Machine Handshake (supports both /iclock/cdata and /iclock/cdata.aspx)
app.get(['/iclock/cdata', '/iclock/cdata.aspx'], (req, res) => {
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

// 2. Machine Attendance Push (supports both /iclock/cdata and /iclock/cdata.aspx)
app.post(['/iclock/cdata', '/iclock/cdata.aspx'], async (req, res) => {
  const table = String(req.query.table || '').toUpperCase();
  const body = typeof req.body === 'string' ? req.body : '';
  console.log(`[CDATA POST] table=${table} body=${body.slice(0, 200)}`);

  if (table === 'ATTLOG' && body.trim()) {
    const lines = body.trim().split('\n');
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 3) {
        const appId = parts[0];
        const dateStr = parts[1];
        const timeStr = parts[2];
        console.log(`[ATTENDANCE] AppID=${appId} Date=${dateStr} Time=${timeStr}`);

        if (APPSCRIPT_URL && APPSCRIPT_URL.startsWith('http')) {
          try {
            const resp = await fetch(APPSCRIPT_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({
                action: 'logAttendance',
                appId: appId,
                timestamp: `${dateStr} ${timeStr}`,
                status: 'IN',
                source: 'eSSL-ADMS'
              })
            });
            console.log(`[SHEET STATUS] ${resp.status}`);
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

// 3. Machine Command Polling
app.get(['/iclock/getrequest', '/iclock/getrequest.aspx'], (req, res) => {
  res.set('Content-Type', 'text/plain');
  if (commandQueue.length === 0) {
    return res.send('OK');
  }
  const nextCmd = commandQueue.shift();
  console.log(`[PUSH TO MACHINE] ${nextCmd.trim()}`);
  res.send(nextCmd);
});

// 4. Machine Command Acknowledgment
app.post(['/iclock/devicecmd', '/iclock/devicecmd.aspx'], (req, res) => {
  console.log(`[DEVICE ACK] ${req.body}`);
  res.set('Content-Type', 'text/plain');
  res.send('OK');
});

// 5. Google Sheet se Access Allow/Block Trigger
app.post('/api/sync-access', (req, res) => {
  let payload = req.body;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch (e) {
      console.error('[SYNC ACCESS] Invalid JSON:', req.body);
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
  }

  const { secret, appId, name, active } = payload || {};
  console.log(`[SYNC ACCESS] appId=${appId} active=${active} secretMatch=${secret === API_SECRET}`);

  if (secret !== API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!appId) {
    return res.status(400).json({ error: 'appId required' });
  }

      cmdCounter++;
  if (active) {
    // Allow access: Future expiry + Group 1 (Face safe rahega)
    const cmd = `C:${cmdCounter}:DATA UPDATE USERINFO PIN=${appId}\tName=${name || ''}\tPri=0\tGrp=1\tTZ=0000000000000001\tExpires=0\tStartDatetime=2020-01-01 00:00:00\tEndDatetime=2099-12-31 23:59:59\n`;
    commandQueue.push(cmd);
  } else {
    // Block access WITHOUT deleting face: Expired date (past) + TZ=0
    const cmd = `C:${cmdCounter}:DATA UPDATE USERINFO PIN=${appId}\tName=${name || ''}\tPri=0\tGrp=0\tTZ=0000000000000000\tExpires=1\tStartDatetime=2000-01-01 00:00:00\tEndDatetime=2000-01-02 23:59:59\n`;
    commandQueue.push(cmd);
  }



  console.log(`[QUEUED] queueLength=${commandQueue.length} cmd=${commandQueue[commandQueue.length - 1].trim()}`);
  res.json({ status: 'queued', appId, active, queueLength: commandQueue.length });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`ADMS Bridge listening on port ${PORT}`);
});
