import { esc, hvLink } from './links.mjs';
export { esc };
export const origin = 'https://modelradar.github.io';
export const json = value => JSON.stringify(value).replaceAll('<', '\\u003c');
export const fmt = n => n == null ? '—' : n.toFixed(1);
export const titleCase = s => s[0].toUpperCase() + s.slice(1);
export const anchor = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;
export function table(headers, rows, id = '') {
  return `<div class="scroll"><table${id ? ` id="${id}"` : ''}><thead><tr>${headers.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(([first, ...cells]) => `<tr><th scope="row">${first}</th>${cells.map(v => `<td>${v}</td>`).join('')}</tr>`).join('\n')}</tbody></table></div>`;
}
export const panel = (heading, body, note='') => `<section class="panel detail"><div class="row"><h2>${esc(heading)}</h2>${note}</div>${body}</section>`;
export const local = (en, path) => (en ? 'en/' : '') + path;
export function context(en, path) {
  const t = (zh, english) => en ? english : zh;
  const here = local(en, path);
  const root = '../'.repeat(here.split('/').length - 1);
  const url = (target = '', hash = '') => (root + local(en, target) || './') + hash;
  const link = (target, label, hash) => anchor(url(target, hash), label);
  const hv = 'https://www.hvoyai.com' + (en ? '/en' : '');
  return { en, path, t, root, url, link, hv };
}

export function layout(ctx, {title, description, body, type = 'WebPage', noindex = false}, data) {
  const {en, path, t, root, url, link} = ctx;
  const lang = t('zh-Hans','en');
  const absolute = route => `${origin}/${local(en,route)}`;
  const canonical = absolute(path);
  const nav = [['',t('模型监测','Monitor')],['compare/',t('模型对比','Compare')],['models/',t('模型档案','Models')],['effort/',t('推理强度','Effort')],['round/',t('历史轮次','History')],['quota/',t('套餐额度','Quotas')],['prices/',t('中转报价','Prices')],['method/',t('评分方法','Method')]];
  const current = path.startsWith('model/') ? 'models/' : path.split('/')[0] ? path.split('/')[0]+'/' : '';
  const schema = {'@context':'https://schema.org','@type':type, name:title, description, url:canonical, inLanguage:lang,
    isPartOf:{'@type':'WebSite','@id':origin+'/#website',name:'ModelRadar',url:origin+'/',inLanguage:['zh-Hans','en']}};
  const crumbs = [['',t('首页','Home')]];
  if (current !== path) crumbs.push(nav.find(([route]) => route === current));
  if (path) {
    crumbs.push([path,title]);
    schema.breadcrumb = {'@type':'BreadcrumbList',itemListElement:crumbs.map(([route,name],i) =>
      ({'@type':'ListItem',position:i+1,name,item:absolute(route)}))};
  }
  if (path === 'round/') {
    const dates = data.rounds.map(r => r.time.slice(0,10));
    schema.mainEntity = {'@type':'Dataset',name:title,url:canonical,description,
      creator:{'@type':'Organization',name:'CodexRadar',url:'https://codexradar.com/'},
      isBasedOn:'https://codexradar.com/data/intelligence-trends.json',
      measurementTechnique:absolute('method/'),temporalCoverage:`${dates[0]}/${dates.at(-1)}`,
      variableMeasured:data.efforts.map(e => `Codex score (${e})`)};
  }
  const trail = path ? `<ol class="crumbs" aria-label="${t('当前位置','Breadcrumb')}">${crumbs.map(([route,label]) =>
    `<li>${route === path ? `<span aria-current="page">${esc(label)}</span>` : link(route,label)}</li>`).join('')}</ol>` : '';
  const alternates = noindex ? '<meta name="robots" content="noindex,follow">' :
    `<link rel="alternate" hreflang="zh-Hans" href="${origin}/${path}">
  <link rel="alternate" hreflang="en" href="${origin}/en/${path}">
  <link rel="alternate" hreflang="x-default" href="${origin}/${path}">`;
  const theme = t('切换深浅主题','Toggle dark mode');
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
${!en && path === '' ? '  <meta name="msvalidate.01" content="3F3A2BFC1FA1ACE91A81E2952DF2CA97" />\n' : ''}  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} · ModelRadar</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${canonical}">
  ${alternates}
  <meta property="og:type" content="website">
  <meta property="og:locale" content="${t('zh_CN','en_US')}">
  <meta property="og:image" content="${origin}/assets/share.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${t('ModelRadar 模型评分与推理强度对比','ModelRadar — Codex scores and reasoning effort')}">
  <meta name="twitter:card" content="summary_large_image">
  <meta property="og:site_name" content="ModelRadar">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${canonical}">
  <link rel="icon" href="${root}assets/radar.svg">
  <link rel="stylesheet" href="${root}assets/site.css">
  <script type="application/ld+json">${json(schema)}</script>
  <script src="${root}assets/site.js" defer></script>
${path ? '' : `  <script src="${root}assets/views.js" defer></script><script src="${root}assets/dashboard.js" defer></script>`}
${path === 'compare/' ? `  <link rel="stylesheet" href="${root}assets/compare.css"><script src="${root}assets/compare.js" defer></script>` : ''}
  <noscript><style>.js-only,#theme{display:none!important} .grid{display:block}</style></noscript>
<script data-analytics="baidu-tongji">
var _hmt = _hmt || [];
(function() {
  var hm = document.createElement("script");
  hm.src = "https://hm.baidu.com/hm.js?49d45ae969b05ec81d31517b46b4b378";
  var s = document.getElementsByTagName("script")[0];
  s.parentNode.insertBefore(hm, s);
})();
</script>
</head>
<body>
<header><div class="wrap top">
  <a class="brand" href="${url()}"><img src="${root}assets/radar.svg" width="36" height="36" alt="">ModelRadar</a>
  <nav aria-label="${t('主导航','Navigation')}">${nav.map(([route,text]) => `<a href="${url(route)}"${current===route?' aria-current="page"':''}>${text}</a>`).join('')}</nav>
  <div class="actions"><a class="recharge" href="https://www.hvoyai.com/recharge/" target="_blank" rel="noopener">${t('禾维 AI 代充','Hvoy AI top-up')} ↗</a><a id="language" href="${root}${local(!en,path)}" lang="${t('en','zh-Hans')}">${t('EN','中文')}</a>
  <button id="theme" aria-label="${theme}" aria-pressed="false" title="${theme}">
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.4 14.2A9 9 0 0 1 9.8 3.6 9 9 0 1 0 20.4 14.2Z"/></svg>
  </button></div>
</div></header>
<main class="wrap">${trail}${path ? `<div class="heading"><h1>${esc(title)}</h1><p class="intro">${esc(description)}</p></div>` : ''}
${body}
</main>
<footer class="wrap row"><span>ModelRadar · ${link('method/',t('方法与来源','Method & sources'))}</span>
<span>${t('评分与额度','Scores & quotas')}: ${anchor('https://codexradar.com/','codexradar.com')} · ${t('报价','Prices')}: ${hvLink(ctx,'/','footer','hvoyai.com')}</span></footer>
</body></html>\n`;
}
