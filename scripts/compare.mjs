import compareView from '../assets/compare.js';
import { esc, json, panel, titleCase } from './layout.mjs';
import { board, hvLink } from './links.mjs';

export function compare(ctx, { data, offers, priceTime }) {
  const { t, en, link } = ctx;
  const { models, paths, efforts, rounds, max } = data;
  const title = t('Codex 模型对比：评分、波动与 API 价格', 'Compare Codex models: scores, variation and API prices');
  const description = t('选择两款模型和推理强度，比较近 7 或 30 轮的最新分、平均分和波动幅度，再查看各自的 API 输入价和输出价。',
    'Choose two models and a reasoning effort. Compare the latest score, mean and range over 7 or 30 rounds, then check API input and output prices.');
  const ids = Object.keys(models);
  if (ids.length < 2) return { title, description, body: link('models/', t('模型不足两款，查看模型档案', 'Fewer than two models available. Browse the model archive.')) };

  const latest = rounds.at(-1);
  const scored = ids.filter(id => Number.isFinite(latest.scores[id]?.high));
  const preferred = ['gpt-6.2-sol', 'gpt-6-astra'].filter(id => scored.includes(id));
  const [a, b] = new Set([...preferred, ...scored, ...ids]);
  const state = { a, b, effort: 'high', count: 7 };
  // The catalog sorts whole offers by input, then output. Never combine minima.
  const entries = Object.fromEntries(ids.map(id => {
    const offer = offers.get(id)?.[0];
    return [id, {
      name: esc(models[id]), model: link(`model/${paths[id]}/`, models[id]),
      quote: offer && {
        provider: esc(offer.siteName), channel: esc(offer.channel),
        input: offer.price.input, output: offer.price.output,
        board: hvLink(ctx, board(id), 'prices', t(`${models[id]} 渠道榜`, `${models[id]} providers`), id)
      }
    }];
  }));
  const snapshot = { en, state, entries, efforts, rounds: rounds.slice(-30).map(({ segment, time, path, scores }) => ({
    segment, scores, run: link(`round/${path}/`, time)
  })) };
  const view = compareView(snapshot, state);
  const select = (key, label, values, name) => `<label>${label}<select name="${key}">${values.map(value =>
    `<option value="${esc(value)}"${value === state[key] ? ' selected' : ''}>${esc(name(value))}</option>`).join('')}</select></label>`;
  const range = t('轮次范围', 'Window');
  const controls = `<div class="panel detail js-only" id="compare-controls">
    ${select('a', t('模型 A', 'Model A'), ids, id => models[id])}
    ${select('b', t('模型 B', 'Model B'), ids, id => models[id])}
    ${select('effort', t('推理强度', 'Reasoning effort'), efforts, titleCase)}
    <div>${range}<div class="switch" role="group" aria-label="${range}">${[7, 30].map(n =>
      `<button type="button" data-count="${n}" aria-pressed="${n === state.count}">${t(`近 ${n} 轮`, `Last ${n}`)}</button>`).join('')}</div></div>
  </div>`;
  const scores = panel(t('同协议评分对比', 'Scores by protocol'),
    `<p role="status" id="compare-status">${view.status}</p>
    <div id="compare-scores">${view.scores}</div>
    <p class="note">${t('均值和波动幅度（最高分减最低分）只统计同一协议段内双方都有分的轮次。最新分取该段最后一轮，缺测显示为「—」，不补零。差值按原始数值计算，再保留一位小数。',
      'Mean and range (maximum minus minimum) use only rounds where both models scored in the same segment. Latest scores come from the last round of each segment. A dash is not zero. Differences use unrounded values, then round to one decimal.')}</p>`,
    `<span class="muted">${t(`满分 ${max}`, `Out of ${max}`)} · UTC+8 · ${link('method/', t('评分方法', 'Method'))}</span>`);
  const prices = panel(t('禾维 AI 中转报价', 'Hvoy AI relay prices'),
    `<p class="note">${esc(priceTime)} (UTC+8) · ${t('人民币 / 百万 Token。每款模型取输入价最低的渠道，输出价来自同一条报价。实际费用取决于用量。渠道名称由商家提供，非本站实测结论。',
      'CNY per 1M tokens. Each model’s lowest input rate is paired with the output rate from that same offer. Total cost depends on usage. Channel names are provider claims, not test results.')}</p>
    <div id="compare-prices">${view.prices}</div>`, link('prices/', t('全部报价 →', 'All prices →')));
  return { title, description, body: `<div id="compare">${controls}${scores}${prices}</div><script type="application/json" id="compare-data">${json(snapshot)}</script>` };
}
