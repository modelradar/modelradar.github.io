import test from 'node:test';
import assert from 'node:assert/strict';
import { downloadBoards } from './exports.mjs';

const generatedAt = '2026-01-01T00:00:00Z';

test('only fetch the fixed price export with authorization and no redirects', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ generatedAt }));
  await assert.rejects(downloadBoards(' '), /EXPORT_DATA_API_KEY/);
  assert.equal(request.mock.callCount(), 0);
  assert.deepEqual(await downloadBoards('test-key'), { generatedAt });
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://www.hvoyai.com/api/exports/v1/model-leaderboards');
  assert.equal(options.headers.Authorization, 'Bearer test-key');
  assert.equal(options.headers.Accept, 'application/json');
  assert.equal(options.redirect, 'error');
});

test('reject bad responses without disclosing bodies, and never print the token', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('private', { status: 401 }));
  await assert.rejects(downloadBoards('test-key'), { message: 'Export model-leaderboards failed (HTTP 401)' });
  request.mock.mockImplementation(async () => Response.json({ generatedAt, token: 'test-key' }));
  await assert.rejects(downloadBoards('test-key'), /failed \(HTTP 200\)/);
  request.mock.mockImplementation(async () => new Response('private'));
  await assert.rejects(downloadBoards('test-key'), { message: 'Export model-leaderboards failed (HTTP 200)' });
});
