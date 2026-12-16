import { writeFile, rename, readFile, mkdir } from 'node:fs/promises';
import { downloadBoards } from './exports.mjs';
import { catalog } from './data.mjs';

const sources = [
  ['intelligence-trends','https://codexradar.com/data/intelligence-trends.json'],
  ['quota-estimates','https://speed-api.codexradar.com/api/agent-speed/public/quota-estimates'],
  ['model-leaderboards']
];
const file = (name, suffix='') => new URL(`../reference/${name}.json${suffix}`,import.meta.url);
const boards = await downloadBoards(process.env.EXPORT_DATA_API_KEY);
const feeds = await Promise.all(sources.map(async ([name,url]) => {
  if (name === 'model-leaderboards') return boards;
  const response = await fetch(url,{signal:AbortSignal.timeout(90000),headers:{accept:'application/json'}});
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.json();
}));
// Validate all three before replacing any source. A failed refresh must not deploy.
const site = catalog(...feeds);
// Clean checkouts have no reference directory. Preserve the checked-in public
// round URLs as a floor; check-freshness also checks the newer live deployment.
const sitemap = await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8');
const paths = new Set(site.data.rounds.map(r => r.path));
for (const [,path] of sitemap.matchAll(/<loc>https:\/\/modelradar\.github\.io\/round\/([^/]+)\/<\/loc>/g)) {
  if (!paths.has(path)) throw new Error(`Missing historical round: ${path}`);
}
let previous;
try {
  previous = await readFile(file('intelligence-trends'), 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (previous !== undefined) {
  const incoming = new Set(feeds[0].batches.map(r => r.id));
  if (JSON.parse(previous).batches.some(r => !incoming.has(r.id))) throw new Error('Unexpected loss of historical rounds');
}
await mkdir(new URL('../reference/', import.meta.url), { recursive: true });
for (const [i,[name]] of sources.entries()) await writeFile(file(name,'.tmp'), JSON.stringify(feeds[i]));
for (const [name] of sources) await rename(file(name,'.tmp'),file(name));
console.log('Latest round (UTC+8):',site.data.rounds.at(-1).time);
