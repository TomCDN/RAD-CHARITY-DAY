import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { WebSocketServer, WebSocket } from 'ws';
import { SerialSession } from '../backend/serial-session.js';

/**
 * Bewijst de volledige keten: een seriële regel op de poort komt binnen via
 * de sessie en wordt over de WebSocket aan de clients doorgegeven.
 */
async function withServer(run) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise((resolve) => server.on('listening', resolve));
  const { port } = server.address();

  const received = [];
  const client = new WebSocket(`ws://127.0.0.1:${port}`);
  client.on('message', (data) => received.push(JSON.parse(data.toString())));
  await new Promise((resolve, reject) => {
    client.on('open', resolve);
    client.on('error', reject);
  });

  try {
    await run({ server, client, received });
  } finally {
    client.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

function createSession(onBroadcast) {
  const port = new EventEmitter();
  port.isOpen = true;
  port.close = (callback) => {
    port.isOpen = false;
    if (callback) callback();
  };
  let parser = null;
  port.pipe = (p) => {
    parser = p;
    return p;
  };

  const session = new SerialSession({
    createPort: () => port,
    createParser: () => {
      const p = new EventEmitter();
      parser = p;
      return p;
    },
    onStatus: () => {},
    onBroadcast,
    onLog: () => {}
  });

  return { session, emitLine: (line) => parser.emit('data', line) };
}

test('een BUTTON_PRESS op de poort komt binnen bij de WebSocket-client', async () => {
  await withServer(async ({ server, received }) => {
    const broadcasts = [];
    server.on('connection', (socket) => {
      socket.on('message', () => {});
      socket.send(JSON.stringify({ type: 'serial_status', status: 'connected' }));
    });

    const { session, emitLine } = createSession((payload) => {
      broadcasts.push(payload);
      for (const client of server.clients) {
        if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(payload));
      }
    });

    session.open('COM8');
    emitLine('HELLO');
    emitLine('BUTTON_PRESS');

    await new Promise((resolve) => setTimeout(resolve, 150));

    const press = received.find((m) => m.type === 'button_press');
    assert.ok(press, 'verwacht een button_press bij de client');
    assert.equal(broadcasts.filter((m) => m.type === 'button_press').length, 1);
  });
});

test('vreemde firmware levert geen button_press bij de client', async () => {
  await withServer(async ({ server, received }) => {
    const { session, emitLine } = createSession((payload) => {
      for (const client of server.clients) {
        if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(payload));
      }
    });

    session.open('COM8');
    emitLine('HELLO');
    emitLine('DEBUG | 23:54 [NimbleBluetooth] Got client heartbeat');

    await new Promise((resolve) => setTimeout(resolve, 150));

    assert.equal(received.filter((m) => m.type === 'button_press').length, 0);
  });
});
