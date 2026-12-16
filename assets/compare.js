'use strict';

// Slice by rounds first: missing scores and protocol changes must not extend the window.
function compareSegments(rounds, { a, b, effort, count }) {
  const groups = [];
  for (const round of rounds.slice(-count).reverse()) {
    if (round.segment !== groups.at(-1)?.segment) {
      groups.push({ segment: round.segment, latest: round, samples: [] });
    }
    groups.at(-1).samples.push([round.scores[a]?.[effort], round.scores[b]?.[effort]]);
  }
  return groups.map(({ segment, latest, samples }) => {
    const pairs = samples.filter(pair => pair.every(Number.isFinite));
    const n = pairs.length;
    const columns = [0, 1].map(i => pairs.map(pair => pair[i]));
    return {
      segment, latest, total: samples.length, n, last: samples[0],
      mean: columns.map(values => n ? values.reduce((sum, v) => sum + v, 0) / n : null),
      range: columns.map(values => n > 1 ? Math.max(...values) - Math.min(...values) : null)
    };
  });
}

// Text and links from the catalog are escaped once by the static page module.
function compareView(data, state) {
  const t = (zh, english) => data.en ? english : zh;
  const models = [data.entries[state.a], data.entries[state.b]];
  const groups = compareSegments(data.rounds, state);
  const current = groups[0];
  const effort = state.effort[0].toUpperCase() + state.effort.slice(1);
  const count = Math.min(state.count, data.rounds.length);
  const format = value => Number.isFinite(value) ? value.toFixed(1) : '—';
  const difference = ([a, b]) => {
    if (![a, b].every(Number.isFinite)) return '—';
    const value = Number((a - b).toFixed(1));
    return (value > 0 ? '+' : '') + format(value);
  };
  const status = `${models[0].name} vs ${models[1].name} · ${effort} · ` +
    t(`近 ${count} 轮，最新协议段共同有分 ${current.n}/${current.total} 轮，均分差（A − B）${difference(current.mean)}。`,
      `Last ${count} rounds. Latest segment: ${current.n}/${current.total} paired, mean difference (A − B): ${difference(current.mean)}.`) +
    (groups.length > 1 ? t(`评分规则有变，${groups.length} 个协议段分开统计。`, ` Scoring changed. The ${groups.length} segments are reported separately.`) : '');

  function table(label, rows, scores = false) {
    const headers = [label, `A · ${models[0].model}`, `B · ${models[1].model}`];
    if (scores) headers.push('A − B');
    return `<table><thead><tr>${headers.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([name, ...cells]) =>
      `<tr><th scope="row">${name}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  function segmentView({ segment, latest, total, n, last, mean, range }) {
    const warning = n === 0 ? t('没有共同得分，无法比较。', 'No paired scores to compare.') :
      n === 1 ? t('仅一轮共同有分，无法判断波动。', 'Only one paired round. Range is unavailable.') :
      n < 3 ? t('样本较少，波动仅供参考。', 'Small sample. Interpret the range with caution.') : '';
    const metrics = [[t('平均分', 'Mean'), mean], [t('波动幅度', 'Range'), range], [t('最新分', 'Latest'), last]];
    return `<div class="compare-segment"><div class="row"><h3>${t(`协议段 ${segment}`, `Segment ${segment}`)} · ${t(`共同有分 ${n}/${total} 轮`, `${n}/${total} paired`)}</h3>
      <span class="muted">${t('段内最新轮', 'Latest in segment')} · ${latest.run}</span></div>${warning ? `<p>${warning}</p>` : ''}
      ${table(t('指标', 'Metric'), metrics.map(([label, values]) => [label, ...values.map(format), difference(values)]), true)}</div>`;
  }
  const scores = segmentView(current) + (groups.length > 1 ?
    `<details><summary>${t('查看较早协议段', 'View earlier segments')} (${groups.length - 1})</summary>${groups.slice(1).map(segmentView).join('')}</details>` : '');
  const price = value => `¥${Number(value.toFixed(6))}`;
  const quotes = models.map(model => model.quote);
  const prices = table(t('报价明细', 'Offer'), [
    [t('站点 / 渠道', 'Provider / channel'), ...quotes.map(q => q ? [q.provider, q.channel].filter(Boolean).join(' / ') : t('暂无匹配报价', 'No matching offer'))],
    [t('输入', 'Input'), ...quotes.map(q => q ? price(q.input) : '—')],
    [t('输出', 'Output'), ...quotes.map(q => q ? price(q.output) : '—')],
    [t('禾维 AI', 'Hvoy AI'), ...quotes.map(q => q?.board ?? '—')]
  ]);
  return { status, scores, prices };
}

function mountCompare(root) {
  const data = JSON.parse(root.getElementById('compare-data').textContent);
  const controls = root.getElementById('compare-controls');
  const storageKey = 'radar-compare';
  let state = data.state;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && saved.a !== saved.b && [saved.a, saved.b].every(id => typeof id === 'string' && Object.hasOwn(data.entries, id)) &&
        data.efforts.includes(saved.effort) && [7, 30].includes(saved.count)) state = saved;
  } catch {}

  function update() {
    for (const select of controls.querySelectorAll('select')) select.value = state[select.name];
    for (const button of controls.querySelectorAll('button')) button.setAttribute('aria-pressed', Number(button.dataset.count) === state.count);
    const view = compareView(data, state);
    const scores = root.getElementById('compare-scores');
    const expanded = scores.querySelector('details')?.open;
    for (const [key, html] of Object.entries(view)) root.getElementById(`compare-${key}`).innerHTML = html;
    if (expanded) scores.querySelector('details')?.setAttribute('open', '');
  }
  function change(key, value) {
    if (state[key] === value) return;
    // Picking the opposite model swaps the slots, preserving two distinct choices.
    if (key === 'a' || key === 'b') {
      const other = key === 'a' ? 'b' : 'a';
      if (state[other] === value) state[other] = state[key];
    }
    state[key] = value;
    update();
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }
  for (const select of controls.querySelectorAll('select')) select.addEventListener('change', () => change(select.name, select.value));
  for (const button of controls.querySelectorAll('button')) button.addEventListener('click', () => change('count', Number(button.dataset.count)));
  if (state !== data.state) update();
}

if (typeof module !== 'undefined') module.exports = compareView;
if (typeof document !== 'undefined' && document.getElementById('compare-controls')) mountCompare(document);
