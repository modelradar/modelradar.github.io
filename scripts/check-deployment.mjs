import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { origin } from './layout.mjs';

// Check the actual public pages, not only GitHub's deployment status. Include
// pricing and quotas because they update independently of the benchmark.
async function digest(read) {
  const home = await read('');
  const { rounds } = JSON.parse(home.match(/id="snapshot">(.*?)<\/script>/s)[1]);
  const path = `round/${rounds.at(-1).path}/`;
  const pages = await Promise.all(['sitemap.xml',path,'quota/','prices/'].map(read));
  if (!pages[0].includes(`<loc>${origin}/${path}</loc>`)) throw new Error('Latest round missing from sitemap');
  return createHash('sha256').update([home,...pages].join('\0')).digest('hex');
}

if (process.argv.includes('--digest')) {
  const tracked = execFileSync('git', ['ls-files','-z'], { cwd:new URL('../',import.meta.url), encoding:'utf8' });
  if (tracked.split('\0').some(path => /^reference\/|\.json(?:\.|$)/i.test(path))) {
    throw new Error('Unexpected reference data or JSON in git index');
  }
  for (const entry of await readdir(new URL('../dist/',import.meta.url), {recursive:true,withFileTypes:true})) {
    if (entry.isDirectory()) continue;
    if (!entry.isFile() || !/^(?:index\.html|robots\.txt|llms\.txt|sitemap\.xml|[\w.-]+\.(?:css|js|png|svg))$/.test(entry.name)) {
      throw new Error(`Unexpected Pages file: ${entry.name}`);
    }
  }
  console.log(await digest(path => readFile(new URL(`../dist/${path}${path.endsWith('/') || !path ? 'index.html' : ''}`,import.meta.url),'utf8')));
} else {
  const expected = process.env.EXPECTED_DIGEST;
  if (!/^[0-9a-f]{64}$/.test(expected ?? '')) throw new Error('Missing build digest');
  for (let n=1; n<=6; n++) {
    try {
      const actual = await digest(async path => {
        const res = await fetch(`${origin}/${path}?check=${expected.slice(0,12)}-${n}`, { signal:AbortSignal.timeout(15000) });
        if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
        return res.text();
      });
      if (actual !== expected) throw new Error('Live content differs from the verified artifact');
      await Promise.all(['intelligence-trends','quota-estimates','model-leaderboards'].map(async name => {
        const path = `reference/${name}.json`;
        const res = await fetch(`${origin}/${path}?check=${expected.slice(0,12)}-${n}`, { redirect:'error',signal:AbortSignal.timeout(15000) });
        await res.body?.cancel();
        if (res.status !== 404) throw new Error(`Unexpected ${path}: HTTP ${res.status}`);
      }));
      console.log('Live content matches build and raw JSON paths return 404',actual);
      break;
    } catch (error) {
      if (n===6) throw error;
      console.warn(`Attempt ${n}: ${error.message}`);
      await delay(20000);
    }
  }
}
