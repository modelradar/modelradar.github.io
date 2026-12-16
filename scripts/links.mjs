export const esc = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

// Build destinations once, including the links the browser reorders by effort.
export function outbound(ctx, route, placement, item = '') {
  const url = new URL(ctx.hv + route);
  const page = ctx.path.split('/')[0] || 'home';
  url.search = new URLSearchParams({
    utm_source: 'modelradar', utm_medium: 'referral', utm_campaign: 'model-selection',
    utm_content: `${ctx.t('zh','en')}-${page}-${placement}`,
    ...(item ? {utm_term: item} : {})
  });
  return url.href;
}
export const board = id => `/leaderboard/${id.replace(/[.-]/g, '')}/`;
export function hvLink(ctx, route, placement, text, item = '', css = '') {
  return `<a class="${css}" href="${esc(outbound(ctx, route, placement, item))}" target="_blank" rel="noopener">${esc(text)} ↗</a>`;
}
