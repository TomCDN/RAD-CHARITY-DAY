import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import { WebSocketServer, WebSocket } from 'ws';
import { SerialSession } from './serial-session.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

function broadcast(payload) {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(payload));
    }
  }
}

const session = new SerialSession({
  createPort: (serialPath) => new SerialPort({ path: serialPath, baudRate: 115200, autoOpen: true }),
  createParser: () => new ReadlineParser({ delimiter: '\n', encoding: 'utf8' }),
  onStatus: (status) => broadcast({ type: 'serial_status', ...status }),
  onBroadcast: (payload) => broadcast(payload),
  onLog: (log) => broadcast({ type: 'serial_log', log })
});

app.get('/api/serial/ports', async (_req, res) => {
  try {
    const ports = await SerialPort.list();
    res.json({ ports: ports.map((item) => ({ path: item.path, manufacturer: item.manufacturer || '' })) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/serial/open', (req, res) => {
  const serialPath = req.body?.path;
  if (!serialPath) return res.status(400).json({ error: 'Geen seriële poort opgegeven.' });

  try {
    session.open(serialPath);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/serial/close', (_req, res) => {
  session.close();
  res.json({ ok: true });
});

app.post('/api/serial/reset', (_req, res) => {
  const ok = session.resetDevice();
  if (!ok) return res.status(400).json({ error: 'De poort is niet open.' });
  session.setStatus('opening', 'ESP32 wordt opnieuw gestart...', session.status.path);
  res.json({ ok: true });
});

app.get('/api/serial/status', (_req, res) => res.json(session.status));

app.get('/api/serial/diagnostics', (_req, res) => res.json(session.diagnostics()));

const dist = path.join(__dirname, '..', 'dist');
/*
 *  `index: false` zorgt ervoor dat express.static niet zelf de index.html
 *  op het rootpad serveert. Dat doen we hieronder zelf, zodat we er
 *  cache-headers aan kunnen hangen.
 */
app.use(express.static(dist, { index: false }));

/*
 *  De index.html mag nooit blijven hangen in de cache van de browser.
 *
 *  De bestanden in assets hebben een hash in hun naam en mogen dus wel
 *  gecachet worden. De index.html niet: die verwijst naar de nieuwe
 *  bestanden, en anders laadt de browser het oude spel.
 */
app.get('*splat', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(dist, 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (socket) => {
  socket.send(JSON.stringify({ type: 'serial_status', ...session.status }));
  if (session.log.length > 0) {
    socket.send(JSON.stringify({ type: 'serial_log', log: session.log }));
  }
});

const portNumber = Number(process.env.PORT || 3001);
server.listen(portNumber, '127.0.0.1', () => {
  console.log(`Christmas 10 Seconds draait op http://127.0.0.1:${portNumber}`);
});
