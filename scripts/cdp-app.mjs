// Start the packaged app and talk to it over the DevTools protocol (no test framework needed).
import { spawn } from 'node:child_process';

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch(exe, profile, port = 9340) {
  // A window hidden behind other apps is throttled by default, which stalls scripted input.
  const awake = ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'];
  const proc = spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, ...awake], { stdio: 'ignore' });
  // A failed check must not leave a window holding the debugging port.
  process.once('exit', () => proc.kill());
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    await wait(300);
    target = await fetch(`http://127.0.0.1:${port}/json`)
      .then((r) => r.json())
      .then((list) => list.find((t) => t.type === 'page' && t.url.startsWith('file:')))
      .catch(() => undefined);
  }
  if (!target) {
    proc.kill();
    throw new Error('The app window never appeared.');
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const listeners = {};
  const errors = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id) pending.get(message.id)(message);
    else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    else listeners[message.method]?.(message.params);
  };
  const send = (method, params) =>
    new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  const drop = async (files, x = 600, y = 400) => {
    for (const type of ['dragEnter', 'dragOver', 'drop'])
      await send('Input.dispatchDragEvent', { type, x, y, data: { items: [], files, dragOperationsMask: 1 } });
  };
  await send('Runtime.enable');
  await wait(1500);
  const close = async () => {
    ws.close();
    proc.kill();
    await wait(2000);
  };
  return { send, run, drop, close, errors, on: (method, fn) => (listeners[method] = fn) };
}
