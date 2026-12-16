import radarViews from '../assets/views.js';
import { json, titleCase } from './layout.mjs';
import { board, outbound, hvLink } from './links.mjs';

export function home(ctx, { data, offers }) {
  const { t, en, link } = ctx;
  const { rounds, efforts } = data;
  const latest = rounds.at(-1);
  const available = Object.keys(data.models).filter(id => latest.scores[id]?.high != null);
  const defaults = ['gpt-6.2-sol', 'gpt-6-astra', 'gpt-6-sol'].filter(id => available.includes(id));
  const slots = [...new Set([...defaults, ...available, ...Object.keys(data.models)])].slice(0,3);
  while (slots.length < 3) slots.push(null);
  const state = { effort:'high', count:14, slots };
  const links = Object.fromEntries([...offers.keys()].map(id => [id, {
    top: outbound(ctx,board(id),'top',id), rank: outbound(ctx,board(id),'ranking',id)
  }]));
  const snapshot = { ...data, en, links, directory:outbound(ctx,'/leaderboard/','top'), state };
  const view = radarViews(snapshot,state).html();
  const ranges = [7,14,30,0].map(n => `<button data-count="${n}" aria-pressed="${n===14}">${n ? t(`近 ${n} 轮`,`${n} rounds`) : t('全部','All')}</button>`).join('');
  const title = t('GPT 雷达与 Codex 雷达｜模型评分趋势、推理强度对比','GPT Radar & Codex Radar — Scores by Reasoning Effort');
  const description = t(`最近测评 ${latest.time}（北京时间）。用 GPT 雷达与 Codex 雷达比较 ${rounds.length} 轮模型评分，查看 High、Max、Ultra 等推理强度的变化、套餐额度估算和 API 渠道报价。`, `Compare ${rounds.length} rounds of Codex scores across ${efforts.length} reasoning effort levels. Latest run: ${latest.time} UTC+8. Explore quota estimates and API prices.`);
  const body = `<div class="heading row">
    <div><h1>${t('GPT 雷达 <span>/</span> Codex 雷达','GPT Radar <span>/</span> Codex Radar')}</h1><p id="stamp">${t('最近测评','Latest run')}: ${latest.time} (UTC+8) · ${rounds.length} ${t('轮','rounds')}</p></div>
    <div class="effort js-only"><span>${t('推理强度','Effort')}</span><div id="efforts" class="switch" role="group" aria-label="${t('推理强度','Reasoning effort')}">${efforts.map(e => `<button aria-pressed="${e === state.effort}">${titleCase(e)}</button>`).join('')}</div></div>
  </div>
  <div class="summary panel" id="summary" aria-live="polite">${view.summary}</div>
  <aside id="handoff" class="handoff row">${view.handoff}</aside>
  <div class="grid">
    <section class="panel js-only" id="trend">
      <div class="row"><h2>${t('评分趋势','Score trends')}</h2><div class="switch" id="ranges" role="group" aria-label="${t('轮次范围','Rounds')}">${ranges}</div></div>
      <div id="legend" class="row">${view.legend}</div>
      <div id="plot" tabindex="0" role="group" aria-label="${t('评分折线图，左右方向键浏览轮次，Esc 退出。','Score history. Use arrow keys to inspect rounds, Escape to close.')}">
        <svg id="chart" aria-hidden="true"></svg><div id="guide" hidden></div><div id="tip" hidden aria-live="polite"></div>
      </div>
      <div class="note row"><span>${t('虚线分隔评分规则，缺测不连线。','Dashed lines mark protocol changes. Gaps indicate missing scores.')}</span><a href="#history">${t('查看数据表','Table view')} ↓</a></div>
    </section>
    <section class="panel" id="ranking">
      <div class="row"><h2>${t('本轮排名','Latest scores')}</h2><span class="muted" id="rankLabel">${view.rankLabel}</span></div>
      <table><thead><tr><th>${t('模型','Model')}</th><th>${t('得分','Score')}</th><th>${t('较上轮','Δ')}</th><th>${t('禾维 AI','Hvoy AI')}</th></tr></thead><tbody id="rankRows">${view.rankRows}</tbody></table>
      <p class="note js-only">${t('点击模型对比，已选满 3 个时替换第三条曲线。','Select models to compare. A fourth pick replaces the third line.')}</p>
    </section>
  </div>
  <section class="panel detail recap">
    <div class="row"><h2>${t('本轮测评解读','Round highlights')}</h2>${link(`round/${latest.path}/`,t('本轮完整记录 →','All scores →'))}</div>
    <p id="reading" aria-live="polite">${view.reading}</p>
    <p class="note">${t('单轮变化不代表模型整体能力升降。切换推理强度，查看同一档位下的变化。','A single round cannot establish a change in overall ability. Switch effort to compare like with like.')}</p>
    <div class="tools">${link('compare/',t('两款模型对比','Compare two models'))}${link('performance/',t('如何判断评分下降','Investigate score drops'))}${link('effort/',t('推理强度怎么选','Choose effort'))}${link('weekly/',t('近七天测评周报','Seven-day review'))}</div>
  </section>
  <section class="panel" id="matrix">
    <div class="row"><h2>${t('推理强度对比','Reasoning effort')}</h2>${link('models/',t('全部模型详情 →','All models →'))}</div>
    <div class="scroll"><table><thead id="matrixHead">${view.matrixHead}</thead><tbody id="matrixRows">${view.matrixRows}</tbody></table></div>
  </section>
  <section class="panel" id="history">
    <div class="row"><h2>${t('历史轮次','History')}</h2><span id="historyLabel" class="muted">${view.historyLabel}</span>${link('round/',t('全部轮次 →','All rounds →'))}</div>
    <div class="scroll"><table><thead id="historyHead">${view.historyHead}</thead><tbody id="historyRows">${view.historyRows}</tbody></table></div>
  </section>
  <section id="method"><h2>${t('评分方法与来源','Scoring and sources')}</h2>
    <p><a href="https://codexradar.com/">codexradar.com ↗</a> · ${t('分数来自四项任务，不代表所有使用场景。仅在相邻两轮的模型、推理强度和评分规则一致时计算涨跌。','Scores cover four tasks, not every use case. Changes compare adjacent rounds with the same model, effort and protocol.')} ${link('method/',t('了解计算方法','Scoring details'))}</p>
    <p>${hvLink(ctx,'/codex-radar/','radar',t('在禾维 AI 查看 Codex 雷达','View Codex Radar on Hvoy AI'))}</p>
  </section><script type="application/json" id="snapshot">${json(snapshot)}</script>`;
  return { title, description, body };
}
