'use strict';
const $ = id => document.getElementById(id);
function theme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('theme').setAttribute('aria-pressed', dark);
}
try { theme(localStorage.getItem('radar-theme') === 'dark'); } catch {}
$('theme').onclick = () => {
  theme(document.documentElement.dataset.theme !== 'dark');
  try { localStorage.setItem('radar-theme', document.documentElement.dataset.theme); } catch {}
};

// Keep the destination unchanged. A first-party tag manager may consume this
// outbound event; never infer a completed payment from a link activation.
function trackReferral(event) {
  if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
  const link = event.target.closest('a[href]');
  if (!link || link.origin !== 'https://www.hvoyai.com') return;
  const params = new URLSearchParams(link.search);
  const page = new URL(document.querySelector('link[rel="canonical"]').href).pathname;
  const isRecharge = link.pathname === '/recharge/';
  const language = document.documentElement.lang === 'en' ? 'en' : 'zh';
  window.dataLayer ??= [];
  window.dataLayer.push({
    event: 'modelradar_outbound', source: 'modelradar', language, page,
    destination: link.pathname,
    placement: isRecharge ? 'header-recharge' : params.get('utm_content'),
    item: params.get('utm_term') || '',
  });
}
document.addEventListener('click', trackReferral);
document.addEventListener('auxclick', trackReferral);

// Only offline file previews need explicit filenames. Handle newly rendered rows too.
if (location.protocol === 'file:') {
  const localize = root => {
    for (const a of root.querySelectorAll('a[href]')) {
      if (a.protocol === 'file:' && a.pathname.endsWith('/')) a.pathname += 'index.html';
    }
  };
  localize(document);
  const changes = new MutationObserver(entries => {
    for (const entry of entries) localize(entry.target);
  });
  for (const id of ['matrixRows','historyRows','compare-scores','compare-prices']) {
    if ($(id)) changes.observe($(id), {childList:true});
  }
}
