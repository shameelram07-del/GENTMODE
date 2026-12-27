import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { createServer } from '../server.js';
import { scanWardrobe, cleanItems, ScanError } from '../scan.js';

const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const img = { data: 'AAAA', width: 10, height: 10 };
const post = (url, body, headers = {}) =>
  fetch(url + '/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const item = {
  name: 'Navy knit', type: 'knit', color: '#1C2233', pattern: 'plain', warmth: 9, waterproof: false, modes: [], sure: true, image: 1,
  box: { x1: 0, y1: 0, x2: 5, y2: 5 },
};

test('server: static files, traversal, validation, passcode, scan errors', async (t) => {
  const s = createServer({ passcode: 'pw', scan: async (i) => { if (i.length === 2) throw new ScanError('Nope'); return [item]; } });
  const url = await listen(s);
  t.after(() => s.close());
  const pw = { 'x-passcode': 'pw' };
  assert.match(await (await fetch(url)).text(), /GENTMODE/);
  assert.equal((await fetch(url + '/..%2fpackage.json')).status, 404);
  assert.equal((await fetch(url + '/%E0%A4%A')).status, 400);
  assert.equal((await post(url, { images: [img] })).status, 401);
  assert.equal((await post(url, { images: [] }, pw)).status, 400);
  assert.equal((await post(url, { images: [{ ...img, data: '<x>' }] }, pw)).status, 400);
  assert.equal((await fetch(url + '/api/scan', { method: 'POST', body: '{}' })).status, 415);
  assert.equal((await (await post(url, { images: [img] }, pw)).json()).items.length, 1);
  assert.equal((await (await post(url, { images: [img, img] }, pw)).json()).error, 'Nope');
});

test('scan output is cleaned before use', () => {
  const [a, ...rest] = cleanItems([{ ...item, image: 7 }, { ...item, color: 'blue' }], 3);
  assert.equal(rest.length, 0);
  assert.deepEqual([a.color, a.warmth, a.image], ['#1c2233', 5, 2]);
  assert.deepEqual(a.modes, ['office', 'casual']);
});

// Runs the real SDK against a stand-in API, so request shape and response parsing are covered without a key.
async function fakeApi(t, { stop = 'end_turn', status = 200 } = {}) {
  let seen;
  const s = http.createServer(async (req, res) => {
    let b = ''; for await (const c of req) b += c;
    seen = JSON.parse(b);
    if (status !== 200) { res.writeHead(status, { 'content-type': 'application/json' }); return res.end('{"type":"error","error":{"type":"x","message":"x"}}'); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    ev('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
    ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: JSON.stringify({ items: [item] }) } });
    ev('content_block_stop', { index: 0 });
    ev('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 5 } });
    ev('message_stop', {});
    res.end();
  });
  const baseURL = await listen(s);
  t.after(() => s.close());
  return { client: new Anthropic({ apiKey: 'test', baseURL, maxRetries: 0 }), seen: () => seen };
}

test('scan request and response go through the SDK', async (t) => {
  const { client, seen } = await fakeApi(t);
  const items = await scanWardrobe([img, img], client);
  assert.equal(items[0].name, 'Navy knit');
  assert.equal(seen().messages[0].content.filter((c) => c.type === 'image').length, 2);
  assert.equal(seen().output_config.format.type, 'json_schema');
  assert.equal(seen().fallbacks, 'default');
});

test('refusals and auth failures become readable errors', async (t) => {
  await assert.rejects(scanWardrobe([img], (await fakeApi(t, { stop: 'refusal' })).client), ScanError);
  await assert.rejects(scanWardrobe([img], (await fakeApi(t, { status: 401 })).client), /ANTHROPIC_API_KEY/);
});
