import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { origin } from './layout.mjs';
import { prepare, slug } from './data.mjs';
import { quotaVendors } from './pages.mjs';
import radarViews from '../assets/views.js';
import compareView from '../assets/compare.js';

const root = new URL(process.argv.includes('--dist') ? '../dist/' : '../', import.meta.url);
const read = path => readFile(new URL(path,root),'utf8');
const load = async name => JSON.parse(await readFile(new URL(`../reference/${name}.json`, import.meta.url),'utf8'));
const data = prepare(await load('intelligence-trends'));
const quota = await load('quota-estimates');
const urls = [...(await read('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const sitemap = new Set(urls);
assert.equal(sitemap.size,urls.length);
const expected = ['', 'models/', 'round/', 'prices/', 'quota/', 'method/', 'performance/', 'weekly/', 'effort/', 'compare/',
  ...data.rounds.map(r=>`round/${r.path}/`), ...Object.values(data.paths).map(path=>`model/${path}/`)];
const excluded = new Set();
for (const vendor of quotaVendors(quota)) {
  const path = `quota/${slug(vendor)}/`;
  expected.push(path);
  if (!quota.groups.some(g=>g.vendor===vendor && g.dataStatus==='available')) excluded.add(path);
}
const pages = new Set(['','en/'].flatMap(prefix => expected.map(path => `${origin}/${prefix}${path}`)));
assert.equal(sitemap.size, pages.size - 2*excluded.size);
const assets = new Set();
const sources = new Set(['https://codexradar.com/','https://www.hvoyai.com/recharge/',
  'https://codexradar.com/data/intelligence-trends.json','https://speed-api.codexradar.com/api/agent-speed/public/quota-estimates']);
const titles = new Set(), descriptions = new Set(), graph = new Map();
let referrals = 0;
for (const url of pages) {
  const path = new URL(url).pathname.slice(1);
  const route = path.replace(/^en\//,'');
  const html = await read(path+'index.html');
  assert.doesNotMatch(html, /awesome-ai-api|raw\.githubusercontent\.com/i, url);
  const head = html.match(/<head>([\s\S]*?)<\/head>\s*<body>/)?.[1] ?? '';
  if (path === '') assert(head.includes('<meta name="msvalidate.01" content="3F3A2BFC1FA1ACE91A81E2952DF2CA97" />'), 'Missing Bing verification tag on homepage');
  const header = html.split('</header>')[0];
  assert(header.includes('class="recharge" href="https://www.hvoyai.com/recharge/"'),url);
  assert(html.includes('href="https://codexradar.com/"'),url);
  assert(head.includes(`<link rel="canonical" href="${url}">`),url);
  assert(head.includes(`property="og:image" content="${origin}/assets/share.png"`),url);
  assert.equal((html.match(/<h1>/g)||[]).length,1,url);
  const schema = JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(schema.url,url);
  if (route) {
    assert.equal(schema.breadcrumb.itemListElement.at(-1).item,url);
    assert(html.includes('class="crumbs"'),url);
  }
  if (route === 'round/') assert.equal(schema.mainEntity['@type'],'Dataset');
  for (const [value, seen] of [[head.match(/<title>(.*?)<\/title>/)?.[1], titles], [head.match(/name="description" content="([^"]+)"/)?.[1], descriptions]]) {
    assert(value?.trim() && !seen.has(value),`Missing or duplicate metadata on ${url}: ${value}`);
    seen.add(value);
  }
  assert.equal(sitemap.has(url),!excluded.has(route),url);
  assert.equal(head.includes('noindex'),excluded.has(route),url);
  if (sitemap.has(url)) {
    for (const [lang,prefix] of [['zh-Hans',''],['en','en/'],['x-default','']]) {
      assert(head.includes(`hreflang="${lang}" href="${origin}/${prefix}${route}"`),url);
    }
  }
  const targets = new Set();
  graph.set(url,targets);
  for (const [,tag,href] of html.matchAll(/<(a|link|script|img)\b[^>]*?\s(?:src|href)="([^"]+)"/g)) {
    const dest = new URL(href.replaceAll('&amp;','&'),url);
    if (dest.origin === origin) {
      if (dest.pathname.startsWith('/assets/')) assets.add(dest.pathname.slice(1));
      else {
        assert(pages.has(origin+dest.pathname),`${url} -> ${href}`);
        if (tag === 'a') targets.add(origin+dest.pathname);
      }
      if (href.startsWith('#')) assert(html.includes(`id="${dest.hash.slice(1)}"`),href);
    } else if (dest.origin === 'https://www.hvoyai.com' && dest.pathname !== '/recharge/') {
      assert.equal(dest.searchParams.get('utm_source'),'modelradar',href);
      assert(dest.searchParams.get('utm_content'),href);
      referrals++;
    } else assert(sources.has(dest.href),href);
  }
  if (!route) {
    assert(html.match(/<section id="method">.*?href="https:\/\/codexradar.com\/"/s));
    const snapshot = JSON.parse(html.match(/id="snapshot">(.*?)<\/script>/s)[1]);
    assert.equal(JSON.stringify(snapshot.rounds),JSON.stringify(data.rounds));
    const view = radarViews(snapshot,snapshot.state);
    for (const [id,fragment] of Object.entries(view.html())) assert(html.includes(fragment),id);
    for (const effort of data.efforts) {
      snapshot.state.effort = effort;
      const rows = view.ranking();
      const lead = rows.find(r=>r.now===rows[0].now && snapshot.links[r.id]);
      if (lead) assert(view.html().handoff.includes(`/leaderboard/${lead.id.replace(/[.-]/g,'')}/`));
      assert(!JSON.stringify(view.html()).includes('index.html'));
    }
  }
  if (route === 'compare/' && Object.keys(data.models).length >= 2) {
    const snapshot = JSON.parse(html.match(/id="compare-data">(.*?)<\/script>/s)[1]);
    for (const text of Object.values(compareView(snapshot,snapshot.state))) assert(html.includes(text),url);
  }
}
const reachable = new Set([origin+'/']);
for (const page of reachable) for (const next of graph.get(page)) reachable.add(next);
assert.deepEqual(reachable,pages,'Orphaned page(s)');
for (const asset of assets) assert((await read(asset)).length,asset);
const png = await readFile(new URL('assets/share.png',root));
assert.equal(png.readUInt32BE(16),1200);
assert.equal(png.readUInt32BE(20),630);
console.log(`OK: ${pages.size} pages, ${sitemap.size} indexable, ${descriptions.size} unique descriptions, ${assets.size} assets, ${referrals} tagged links; recharge and attribution intact`);
