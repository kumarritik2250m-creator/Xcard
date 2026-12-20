import test from 'node:test';
import assert from 'node:assert/strict';
import { handleXora } from '../src/xora.js';

const req = body => ({ json: async () => body });
const H = { 'Access-Control-Allow-Origin': 'https://localhost' };
const env = { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' };
const ok = parts => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }) });
const bad = (status, error = {}) => ({ ok: false, status, json: async () => ({ error }) });
function seq(...responses) { const calls = []; globalThis.fetch = async (url, opt) => { calls.push({ url, opt, body: JSON.parse(opt.body) }); return responses[Math.min(calls.length - 1, responses.length - 1)]; }; return calls; }

test('tool-call and text replies both carry CORS headers; key is a header, not in the URL', async () => {
  let calls = seq(ok([{ functionCall: { name: 'get_transactions', args: {} } }]));
  const a = await handleXora(req({ message: 'hi' }), env, H);
  assert.equal(a.headers.get('Access-Control-Allow-Origin'), 'https://localhost');
  assert.equal(JSON.parse(await a.text()).toolCall.name, 'get_transactions');
  assert.ok(!calls[0].url.includes('key=')); assert.equal(calls[0].opt.headers['x-goog-api-key'], 'k');
  seq(ok([{ text: 'Hello' }]));
  const b = await handleXora(req({ message: 'hi' }), env, H);
  assert.equal(b.headers.get('Access-Control-Allow-Origin'), 'https://localhost');
  assert.equal(JSON.parse(await b.text()).reply, 'Hello');
});

test('retries on 503 then succeeds', async () => {
  const calls = seq(bad(503), ok([{ text: 'done' }]));
  const r = await handleXora(req({ message: 'hi' }), env, H);
  assert.equal(calls.length, 2); assert.equal(JSON.parse(await r.text()).reply, 'done');
});

test('falls back to a lower thinking level on a thinking 400', async () => {
  const calls = seq(bad(400, { message: 'Thinking level MINIMAL is not supported' }), bad(400, { message: 'thinking level LOW unsupported' }), ok([{ text: 'x' }]));
  await handleXora(req({ message: 'hi' }), env, H);
  assert.equal(calls[0].body.generationConfig.thinkingConfig.thinkingLevel, 'minimal');
  assert.equal(calls[1].body.generationConfig.thinkingConfig.thinkingLevel, 'low');
  assert.equal(calls[2].body.generationConfig.thinkingConfig, undefined);
});

test('reports Gemini status without leaking the key, and validates input/config', async () => {
  seq(bad(403, { message: 'API key not valid' }));
  const r = await handleXora(req({ message: 'hi' }), env, H);
  const j = JSON.parse(await r.text());
  assert.equal(r.status, 502); assert.match(j.error, /\(403\)/); assert.ok(!j.error.includes('"k"'));
  assert.equal((await handleXora(req({}), env, H)).status, 400);
  assert.equal((await handleXora(req({ message: 'hi' }), { GEMINI_API_KEY: 'k' }, H)).status, 503);
  assert.equal((await handleXora(req({ message: 'hi' }), {}, H)).status, 503);
});
