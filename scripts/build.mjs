import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { catalog, slug } from './data.mjs';
import { context, layout, local, origin } from './layout.mjs';
import { compare } from './compare.mjs';
import { performancePage, effortPage, weeklyPage } from './analysis-pages.mjs';
import { home } from './home.mjs';
import { modelIndex, modelDetail, roundIndex, roundDetail, quotaPage, quotaVendors, priceIndex, method } from './pages.mjs';

const root = new URL('../',import.meta.url);
const output = process.argv.includes('--dist') ? new URL('dist/',root) : root;
const load = async name => JSON.parse(await readFile(new URL(`reference/${name}.json`,root),'utf8'));
const site = catalog(await load('intelligence-trends'),await load('quota-estimates'),await load('model-leaderboards'));
const {rounds,models,paths} = site.data;
const pages = new Map();
function add(path, fn, param) {
  for (const en of [false,true]) {
    const ctx = context(en,path);
    const location = local(en,path);
    if (pages.has(location)) throw new Error('Duplicate route: '+location);
    const page = fn(ctx,site,param);
    pages.set(location, {html:layout(ctx,page,site.data), noindex:page.noindex, title:page.title});
  }
}
add('',home);
add('compare/',compare);
add('performance/',performancePage);
add('effort/',effortPage);
add('weekly/',weeklyPage);
add('models/',modelIndex);
add('round/',roundIndex);
add('prices/',priceIndex);
add('quota/',quotaPage);
add('method/',method);
for (const id of Object.keys(models)) add(`model/${paths[id]}/`,modelDetail,id);
rounds.forEach((r,i) => add(`round/${r.path}/`,roundDetail,i));
// Keep established vendor URLs reachable when a feed temporarily omits a provider.
for (const v of quotaVendors(site.quota)) add(`quota/${slug(v)}/`,quotaPage,v);

await mkdir(output,{recursive:true});
if (output !== root) await cp(new URL('assets/',root),new URL('assets/',output),{recursive:true});
for (const [path,{html}] of pages) {
  await mkdir(new URL(path,output),{recursive:true});
  await writeFile(new URL(path+'index.html',output),html);
}
const urls = [...pages].filter(([,page]) => !page.noindex).map(([path]) => `<url><loc>${origin}/${path}</loc></url>`);
await writeFile(new URL('sitemap.xml',output),`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
await writeFile(new URL('robots.txt',output),`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
const guides = ['', 'compare/', 'performance/', 'effort/', 'weekly/', 'models/', 'round/', 'quota/', 'prices/', 'method/'];
const llms = ['# ModelRadar', '', '> Codex scores by effort from codexradar.com. Only compare adjacent results within a scoring protocol. Quota estimates are not account balances. Relay prices are provided by hvoyai.com.'];
for (const en of [false,true]) {
  llms.push('', en ? '## English' : '## 中文', '');
  for (const route of guides) {
    const path = local(en,route);
    llms.push(`- [${pages.get(path).title}](${origin}/${path})`);
  }
}
await writeFile(new URL('llms.txt',output),llms.join('\n')+'\n');
console.log(`ModelRadar: ${pages.size} pages, ${rounds.length} rounds through ${rounds.at(-1).time} UTC+8`);
