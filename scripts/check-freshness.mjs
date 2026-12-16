import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { origin } from './layout.mjs';

async function check(read) {
  const [home, prices, quota] = await Promise.all(['', 'prices/', 'quota/'].map(read));
  const { rounds } = JSON.parse(home.match(/id="snapshot">(.*?)<\/script>/s)[1]);
  const timestamp = html => html.match(/<meta name="description" content="(\d{4}-\d\d-\d\d \d\d:\d\d) \(UTC\+8\)/)[1];
  return { rounds, times: { benchmark: rounds.at(-1).time, prices: timestamp(prices), quota: timestamp(quota) } };
}

const live = await check(async path => {
  const response = await fetch(`${origin}/${path}?check=${Date.now()}`, { signal: AbortSignal.timeout(20000) });
  assert(response.ok, `Live ${path} HTTP ${response.status}`);
  return response.text();
});
const next = await check(path => readFile(new URL(`../dist/${path}index.html`, import.meta.url), 'utf8'));
const paths = new Set(next.rounds.map(r => r.path));
for (const { path } of live.rounds) assert(paths.has(path), `Missing published round: ${path}`);
const maxHours = { benchmark: 72, prices: 36, quota: 24 };
for (const [key, time] of Object.entries(next.times)) {
  const age = Date.now() - Date.parse(time.replace(' ', 'T') + ':00+08:00');
  assert(age >= 0 && time >= live.times[key], `Refusing ${key} ${time}; live ${live.times[key]}`);
  if (age > maxHours[key] * 3600000) console.warn(`::warning::${key} is stale: ${time} (UTC+8)`);
}
console.log('Verified dates (UTC+8)', next.times);
