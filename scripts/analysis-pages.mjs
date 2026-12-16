import { esc, fmt, panel, table, titleCase } from './layout.mjs';
import { hvLink } from './links.mjs';

const model = (ctx, data, id) => ctx.link(`model/${data.paths[id]}/`, data.models[id]);
const run = (ctx, r) => ctx.link(`round/${r.path}/`, r.time);
const note = text => `<p class="note">${esc(text)}</p>`;
const signed = n => n > 0 ? `+${fmt(n)}` : fmt(n);
const difference = (a, b) => Number.isFinite(a) && Number.isFinite(b) ? Math.round((a - b) * 10) / 10 : null;
const counts = values => [values.filter(v => v > 0).length, values.filter(v => v === 0).length, values.filter(v => v < 0).length];
const handoff = (ctx, label, path, text) => `<aside class="handoff row"><div>${esc(label)}</div>${hvLink(ctx, path, 'analysis', text)}</aside>`;

export function performancePage(ctx, { data }) {
  const { t, link } = ctx;
  const ids = Object.keys(data.models);
  const recent = data.rounds.slice(-7);
  const latest = recent.at(-1);
  // Pair the original rounds before filtering: neither a gap nor a boundary can be skipped.
  const pairs = recent.slice(1).map((r, i) => {
    const prev = recent[i];
    const boundary = prev.segment !== r.segment;
    const changes = new Map();
    if (!boundary) for (const id of ids) {
      const d = difference(r.scores[id]?.high, prev.scores[id]?.high);
      if (d != null) changes.set(id, d);
    }
    return { r, prev, boundary, changes };
  });
  const current = pairs.at(-1);
  const status = !current ? t('只有一轮记录，尚无上一轮。', 'There is no previous round yet.')
    : current.boundary ? t('本轮切换评分协议，不能与上一轮算涨跌。', 'The protocol changed. No change can be calculated against the previous round.')
    : !current.changes.size ? t('相邻两轮没有共同的 High 得分。', 'No model has High scores in both rounds.')
    : t(`本轮有 ${current.changes.size} 个模型可与上轮比较 High 得分。`, `${current.changes.size} models have comparable High scores in the latest two rounds.`);
  const rows = pairs.map(({ r, prev, boundary, changes }) => [run(ctx, r), run(ctx, prev),
    boundary ? t('协议变更', 'Protocol change') : changes.size || t('无共同得分', 'No overlap'),
    ...(changes.size ? counts([...changes.values()]) : ['—', '—', '—'])]).reverse();
  const reason = current?.boundary && latest.boundary?.[t('zh', 'en')];
  let body = panel(t(`最近 ${recent.length} 轮 · High 得分变化`, `Recent High scores · ${recent.length} rounds`),
    (reason ? `<p>${esc(reason)}</p>` : '') +
    (rows.length ? table([t('本轮 (UTC+8)', 'Round (UTC+8)'), t('上一轮', 'Previous'), t('可比模型', 'Matched models'), t('上升', 'Up'), t('持平', 'Flat'), t('下降', 'Down')], rows) : run(ctx, latest)) +
    note(t('只比较同一协议段内、相邻两轮都有 High 得分的同一模型。用原始分数相减，保留一位小数后判断涨跌。缺测不补零，也不回溯补分。',
      'Each pair requires the same model, High effort and protocol in consecutive rounds. Changes use raw scores rounded after subtraction to one decimal. Missing scores are never zero-filled or carried forward.')), link('method/', t('评分方法', 'Scoring method')));

  const index = pairs.findLastIndex(p => p.changes.size);
  if (index >= 0) {
    const { r, prev, changes } = pairs[index];
    const prior = pairs[index - 1]?.changes;
    const matched = [...changes.keys()].filter(id => prior?.has(id));
    const twice = matched.filter(id => prior.get(id) < 0 && changes.get(id) < 0);
    const down = counts([...changes.values()])[2];
    const summary = t(`这两轮可比的 ${changes.size} 个模型中，${down} 个得分下降。`, `High scores fell for ${down} of ${changes.size} matched models.`) +
      (matched.length ? t(`往前再看一轮，${matched.length} 个模型连续三轮可比，其中 ${twice.length} 个连续两次下降。`, ` Of the ${matched.length} models with three consecutive comparable scores, ${twice.length} fell twice in a row.`) : '');
    body += panel(t('最近一对可比轮次 · High', 'Last comparable High pair'),
      `<p>${run(ctx, prev)} → ${run(ctx, r)} (UTC+8)</p><p>${summary}</p>` +
      table([t('模型', 'Model'), t('前一轮得分', 'Earlier score'), t('后一轮得分', 'Later score'), t('本次变化', 'Change'), t('上一次变化', 'Prior change')],
        ids.filter(id => prev.scores[id]?.high != null || r.scores[id]?.high != null).map(id => [model(ctx, data, id),
          fmt(prev.scores[id]?.high), fmt(r.scores[id]?.high), signed(changes.get(id)), signed(prior?.get(id))])) +
      note(t('「—」表示缺测或没有可比的相邻轮。若你遇到相似问题，固定提示词、上下文和推理强度复测，记录具体哪一步开始出错。',
        'A dash means a missing score or no comparable pair. To investigate a regression, repeat the same prompt with the same context and effort, and record the first step that fails.')), link('weekly/', t('按自然日看周报', 'Seven-day report')));
  }
  return {
    title: t('GPT / Codex 最近降智了吗？相邻轮次表现对比', 'Has GPT or Codex performance declined?'),
    description: t(`${latest.time}（北京时间）${status}单轮分数下降不能证明模型整体能力退化。`, `${latest.time} UTC+8. ${status} A single drop does not establish overall degradation.`),
    body: body + handoff(ctx, t('核对其他推理强度的测评记录', 'Check results at other reasoning efforts'), '/codex-radar/', t('禾维 AI 雷达', 'Hvoy AI Radar'))
  };
}

export function effortPage(ctx, { data }) {
  const { t, link } = ctx;
  const { rounds, efforts, models, max } = data;
  const latest = rounds.at(-1);
  const ids = Object.keys(models).filter(id => efforts.some(e => Number.isFinite(latest.scores[id]?.[e])));
  const scores = ids.map(id => {
    const row = latest.scores[id];
    const best = Math.max(...Object.values(row).filter(Number.isFinite));
    const leaders = efforts.filter(e => row[e] === best);
    return [model(ctx, data, id), ...efforts.map(e => fmt(row[e])), leaders.map(titleCase).join(' / ')];
  });
  const comparisons = efforts.map(e => {
    const covered = ids.filter(id => Number.isFinite(latest.scores[id][e]));
    const deltas = covered.map(id => difference(latest.scores[id][e], latest.scores[id].high)).filter(Number.isFinite);
    return { effort: e, coverage: `${covered.length} / ${ids.length}`, paired: deltas.length, results: counts(deltas) };
  });
  const example = comparisons.findLast(row => row.effort !== 'high' && row.paired);
  const finding = example ? t(
    `同轮测过 ${titleCase(example.effort)} 和 High 的 ${example.paired} 个模型中，${example.results[0]} 个在 ${titleCase(example.effort)} 下得分更高。`,
    `${titleCase(example.effort)} beat High on ${example.results[0]} of ${example.paired} models tested at both settings.`)
    : t('没有其他档位可与 High 配对。', 'No other effort could be paired with High.');
  const body = panel(t('同一模型在哪一档得分最高？', 'Which effort scored highest for each model?'),
    (scores.length ? table([t('模型', 'Model'), ...efforts.map(titleCase), t('得分最高的档位', 'Top scoring effort')], scores) : t('本轮没有有效得分。', 'No scores in this round.')) +
    note(t(`满分 ${max}。按原始分数列出所有并列最高档位。「—」表示本轮缺测，不代表模型不支持该档，也不是 0 分。`,
      `Scores are out of ${max}. All ties use unrounded scores. A dash means unmeasured, not unsupported or zero.`)), run(ctx, latest)) +
    panel(t('换一档，得分比 High 高吗？', 'How often did another effort beat High?'),
      table([t('推理强度', 'Effort'), t('覆盖模型', 'Coverage'), t('与 High 配对', 'Paired with High'), t('更高', 'Higher'), t('持平', 'Even'), t('更低', 'Lower')],
        comparisons.map(({ effort, coverage, paired, results }) => [titleCase(effort), ids.length ? coverage : '—',
          effort === 'high' ? t('基准', 'Baseline') : paired, ...(effort !== 'high' && paired ? results : ['—', '—', '—'])])) +
      note(t('覆盖率以本轮至少有一档得分的模型为分母。每行只比较同一模型在该档和 High 都有分的样本，原始分差保留一位小数后计数。各行可能不是同一批模型。',
        'Coverage uses models scored at any effort this round. Counts compare each model with its own High score, rounding the difference to one decimal. The set of matched models can vary by row.')), link('compare/', t('固定强度比较两个模型', 'Compare two models at one effort'))) +
    panel(t('怎样选日常档位', 'Choosing a default effort'),
      `<p>${t('先选一个能通过你日常验收用例的档位。若复杂任务仍出错，从同一行挑一个得分更高的档位，重跑同一组失败用例，比较通过次数、耗时和费用。测评分数不含后两项，不能据此认定强度越高越好。',
        'Start with an effort that passes your routine tests. If difficult tasks fail, try a better-scoring effort from the same row on those failures. Compare pass counts, elapsed time and cost. The score measures neither time nor cost, so higher effort is not automatically a better choice.')}</p>`, link('prices/', t('API 报价', 'API prices'))) +
    handoff(ctx, t('按目标模型核对渠道和计费单价', 'Check providers and token rates for your model'), '/leaderboard/', t('禾维 AI 渠道榜', 'Hvoy AI providers'));
  return {
    title: t('GPT / Codex 推理强度怎么选？各档实测对比', 'Choosing GPT and Codex reasoning effort: benchmark results'),
    description: t(`${latest.time}（北京时间）共 ${ids.length} 个模型有分。${finding}`,
      `${latest.time} UTC+8. ${ids.length} models scored. ${finding}`),
    body
  };
}

export function weeklyPage(ctx, { data }) {
  const { t, link } = ctx;
  const { rounds, models } = data;
  // data.time is already Beijing wall time. Use UTC only for arithmetic on the date label.
  const date = r => r.time.slice(0, 10);
  const end = date(rounds.at(-1));
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(end) - i * 86400000).toISOString().slice(0, 10));
  const week = rounds.filter(r => date(r) >= days.at(-1));
  const byDay = Map.groupBy(week, date);
  const segments = Map.groupBy(week, r => r.segment);
  const ids = Object.keys(models);
  const calendar = days.flatMap(day => {
    if (!byDay.has(day)) return [[day, t('无测评', 'No round'), '—', '—', '—']];
    return byDay.get(day).toReversed().map(r => {
      const scored = ids.filter(id => Number.isFinite(r.scores[id]?.high));
      const best = scored.length ? Math.max(...scored.map(id => r.scores[id].high)) : null;
      const leaders = scored.filter(id => r.scores[id].high === best);
      return [run(ctx, r), r.segment, scored.length, leaders.map(id => model(ctx, data, id)).join(' / ') || '—', fmt(best)];
    });
  });
  let body = panel(t('逐日记录 · High', 'Daily log · High effort'),
    table([t('北京时间', 'Start (UTC+8)'), t('协议段', 'Segment'), t('有分模型', 'Scored models'), t('当轮最高分模型', 'Round leaders'), t('最高分', 'Best score')], calendar) +
    note(t('同日多轮分别列出。最高分只看当轮有 High 得分的模型，按原始分数判断并列。参测名单和评分规则会变，不把每轮最高分连成趋势。',
      'Each round is listed separately, including repeat runs on the same day. Leaders are tied on raw High scores within a round. The field and scoring rules can change, so these peaks are not a trend.')), link('round/', t('全部轮次', 'All rounds')));
  for (const [segment, runs] of [...segments].reverse()) {
    if (runs.length < 2) continue;
    const rows = [];
    for (const id of ids) {
      const values = runs.map(r => r.scores[id]?.high).filter(Number.isFinite);
      if (!values.length) continue;
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      rows.push([model(ctx, data, id), `${values.length} / ${runs.length}`, fmt(mean), fmt(Math.min(...values)), fmt(Math.max(...values)), fmt(runs.at(-1).scores[id]?.high)]);
    }
    if (rows.length) body += panel(t(`协议段 ${segment} · High 得分`, `Segment ${segment} · High scores`),
      table([t('模型', 'Model'), t('有分轮次', 'Scored rounds'), t('轮均分', 'Mean'), t('最低', 'Min'), t('最高', 'Max'), t('段内末轮', 'Last round')], rows),
      `<span>${run(ctx, runs[0])} – ${run(ctx, runs.at(-1))}</span>`);
  }
  body += panel(t('哪些轮次能放在一起看？', 'Which rounds can be summarized together?'),
    `<p>${t('仅汇总窗口内至少有两轮的协议段。单轮只看当次结果。每个模型按有分轮次等权计算均值，同日多测会占更大权重。末轮缺测显示「—」，不沿用旧分。样本不同，不能用均分判断模型胜负或跨段推断升降。',
      'Only segments with at least two rounds in the window get a summary. Each observed round has equal weight, so busy days count more. A missing final score stays blank (—). Different samples and protocols rule out a pooled weekly ranking or a cross-segment trend.')}</p>`, link('performance/', t('查看相邻轮次涨跌', 'Check consecutive rounds'))) +
    handoff(ctx, t('查看周报之外的 Codex 测评', 'Explore further Codex results'), '/codex-radar/', t('打开禾维 AI 雷达', 'Open Hvoy AI Radar'));
  return {
    title: t(`GPT / Codex 近 7 天表现周报 · 截至 ${end}`, `GPT and Codex weekly report through ${end}`),
    description: t(`${days.at(-1)} 至 ${end}（北京时间），7 个自然日中有 ${byDay.size} 天测评，共 ${week.length} 轮、${segments.size} 个协议段。按段查看各模型 High 得分，不跨协议合并。`,
      `${days.at(-1)} to ${end} (UTC+8): ${week.length} rounds on ${byDay.size} of 7 calendar days, across ${segments.size} protocol segments. High scores are summarized separately by segment.`),
    body
  };
}
