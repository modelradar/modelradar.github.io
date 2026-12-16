import { anchor, esc, fmt, panel, table, titleCase } from './layout.mjs';
import { board, hvLink } from './links.mjs';
import { localTime, slug } from './data.mjs';

const vendors = {openai:'OpenAI', anthropic:'Anthropic', google:'Google', moonshot:'Moonshot', xai:'xAI', 'source:zcode':'ZCode'};
export const quotaVendors = quota => [...new Set([...Object.keys(vendors), ...quota.groups.map(g => g.vendor)])].sort();
const vendorName = v => vendors[v] ?? v;
const plans = {openai:'openai_codex', anthropic:'anthropic_claude'};
const usd = micro => micro == null ? '—' : '$' + (micro / 1_000_000).toFixed(2);
const cny = amount => `¥${Number(amount.toFixed(6))}`;
const recent = list => [...list].reverse();
const timeLabel = t => t('测评时间 (UTC+8)','Start (UTC+8)');
const scored = (r,id) => Object.values(r.scores[id] ?? {}).some(Number.isFinite);
const roundLink = (ctx,r) => ctx.link(`round/${r.path}/`,r.time);
const modelLink = (ctx,data,id) => ctx.link(`model/${data.paths[id]}/`,data.models[id]);
const vendorPath = v => `quota/${slug(v)}/`;
const modelAction = (ctx,id,placement) => hvLink(ctx, board(id), placement,ctx.t('禾维 AI 渠道榜','Hvoy AI providers'),id);
const action = (label,cta) => `<aside class="handoff row"><div>${esc(label)}</div>${cta}</aside>`;
const catalogAction = ctx => action(ctx.t('对比 API 中转站的在线率、模型支持和价格','Compare relay uptime, model support and pricing'),
  hvLink(ctx,'/leaderboard/','directory',ctx.t('查看禾维 AI 榜单','Browse Hvoy AI')));

const channelNote = t => t('渠道名称由商家自述，并非本站实测结果。','Channel names are supplied by merchants, not verified by ModelRadar tests.');
const note = text => `<p class="note">${esc(text)}</p>`;
const englishList = new Intl.ListFormat('en');
const joinNames = (t,names) => t(names.join('、'),englishList.format(names));

// Rank before formatting: different raw scores can display the same tenth.
function ranking(keys, score) {
  const rows = keys.map(key => ({key, value:score(key)})).filter(row => Number.isFinite(row.value))
    .sort((a,b) => b.value - a.value);
  const best = rows[0]?.value;
  const leaders = rows.filter(row => row.value === best).map(row => row.key);
  return {rows,best,leaders};
}
function change(r, prev, id, effort) {
  const a = r?.scores[id]?.[effort];
  const b = prev?.scores[id]?.[effort];
  if (!Number.isFinite(a) || !Number.isFinite(b) || r.segment !== prev.segment) return null;
  return Math.round((a-b)*10)/10;
}
const signed = n => n > 0 ? `+${fmt(n)}` : fmt(n);

function scoreTable(ctx, {data, offers}, r, prev, effort) {
  const {t} = ctx;
  const ids = Object.keys(data.models).filter(id => scored(r,id));
  const delta = effort && prev?.segment === r.segment;
  const extra = delta ? [titleCase(effort) + t(' 较上轮',' vs previous')] : [];
  return table([t('模型','Model'),...data.efforts.map(titleCase),...extra,t('当前报价','Current prices')], ids.map(id => [
    modelLink(ctx,data,id), ...data.efforts.map(e => fmt(r.scores[id][e])),
    ...(delta ? [signed(change(r,prev,id,effort))] : []), offers.has(id) ? modelAction(ctx,id,'matrix') : '—'
  ]));
}

export function modelIndex(ctx, site) {
  const {t,link} = ctx;
  const {rounds,models} = site.data;
  const rows = Object.keys(models).map(id => {
    const history = rounds.filter(r => scored(r,id));
    const offers = site.offers.get(id);
    return [modelLink(ctx,site.data,id), history.length, history.length ? roundLink(ctx,history.at(-1)) : '—',
      offers ? cny(offers[0].price.input) : '—', offers ? modelAction(ctx,id,'overview') : '—'];
  });
  const latest = rounds.at(-1);
  const count = Object.keys(models).filter(id => scored(latest,id)).length;
  return {
    title:t('Codex 模型评分与推理强度对比','Codex model scores by reasoning effort'), type:'CollectionPage',
    description:t(`共收录 ${rows.length} 个模型、${rounds.length} 轮测评。${latest.time}（UTC+8）这轮有 ${count} 个模型得分，满分 ${site.data.max}，缺测不计为零。`,`The archive covers ${rows.length} models over ${rounds.length} rounds. At ${latest.time} UTC+8, ${count} models scored out of ${site.data.max}. Missing scores are not zeros.`),
    body:panel(t('本轮评分','Latest scores'),scoreTable(ctx,site,latest),link('compare/',t('模型对比','Compare models'))) +
      panel(t('模型档案','Model archive'),table([t('模型','Model'),t('有分轮次','Runs'),t('最近测评','Last scored'),t('最低输入价 / 百万 Token','Min input / 1M tokens'),t('渠道','Providers')],rows)) + catalogAction(ctx)
  };
}

export function modelDetail(ctx, site, id) {
  const {t,link} = ctx;
  const {models,rounds,efforts} = site.data;
  const name = models[id];
  const history = rounds.filter(r => scored(r,id));
  const latest = rounds.at(-1);
  const last = history.at(-1);
  // Look up the actual predecessor, not the previous non-empty observation.
  const prev = last && rounds[rounds.indexOf(last)-1];
  const quotes = site.offers.get(id);
  const {rows,best,leaders} = ranking(efforts,e => last?.scores[id][e]);
  const comparable = prev && prev.segment === last.segment;
  const deltas = rows.filter(row => change(last,prev,id,row.key) != null);
  const focus = deltas.find(row => row.key === 'high') ?? deltas[0] ?? rows.find(row => row.key === 'high') ?? rows[0];
  let description = t(`${name} 在收录的 ${rounds.length} 轮测评中暂无得分，缺测不代表零分。`,`${name} has no score in the ${rounds.length} archived rounds. Missing results are not zeros.`);
  let analysis = '';
  if (last) {
    const label = titleCase(focus.key);
    const delta = change(last,prev,id,focus.key);
    const diff = delta == null ? '' : t(`，较前一轮 ${signed(delta)} 分`,` (${signed(delta)} vs the preceding round)`);
    description = t(`${name} 有 ${history.length} 轮得分。最近有分的轮次开始于 ${last.time}（UTC+8），${label} 得 ${fmt(focus.value)}/${site.data.max} 分${diff}。`,
      `${name} scored in ${history.length} rounds. Last scored round: ${last.time} UTC+8. ${label}: ${fmt(focus.value)}/${site.data.max}${diff}.`);
    const names = joinNames(t,leaders.map(titleCase));
    const high = rows.length === 1 ? t(`仅 ${names} 有分，无法比较强度。`,`Only ${names} has a score, so efforts cannot be compared.`)
      : leaders.length > 1 ? t(`${names} 并列最高，各得 ${fmt(best)} 分。`,`${names} tied for the top score at ${fmt(best)}.`)
      : t(`${names} 得分最高，为 ${fmt(best)} 分。`,`${names} had the highest score, ${fmt(best)}.`);
    analysis = `<p>${esc(t(`最近有分的轮次中，${efforts.length} 档强度有 ${rows.length} 档得分。`,`Scores are available for ${rows.length} of ${efforts.length} effort levels. `) + high)}</p>`;
    if (!comparable) analysis += note(prev ? t('前一轮属于另一协议段，不计算变化。','The preceding round belongs to a different segment. No change is calculated.')
      : t('这是档案中最早一轮，没有前一轮可比。','This is the first archived round.'));
    else analysis += note(t(`与前一轮（${prev.time}，UTC+8）有 ${deltas.length} 档强度可以对照。缺测处不计算差值。`,`There are ${deltas.length} matched effort levels with the preceding round (${prev.time} UTC+8). Missing scores have no delta.`));
  }
  if (last !== latest) analysis = `<p>${t('全站最新一轮','Latest site round')} ${roundLink(ctx,latest)} (UTC+8) · ${t('该模型无分','No score for this model')}</p>` + analysis;
  const current = efforts.map(e => [titleCase(e),fmt(last?.scores[id][e]),
    ...(comparable ? [fmt(prev.scores[id]?.[e]),signed(change(last,prev,id,e))] : [])]);
  const compare = quotes ? action(t(`${name} · ${quotes.length} 条报价，输入价 ${cny(quotes[0].price.input)} / 百万 Token 起`,`${name} · ${quotes.length} offers from ${cny(quotes[0].price.input)} per 1M input tokens`),
    hvLink(ctx,board(id),'model',t('去禾维 AI 查价格与检测记录','See pricing and tests on Hvoy AI'),id)) : catalogAction(ctx);
  const priceSection = quotes ? panel(t('中转报价 · 按输入价排序','Relay prices by input cost'),
    `<p class="note">${site.priceTime} (UTC+8) · ${t('人民币 / 百万 Token，输入价最低的 5 条，不代表总费用最低。','CNY per 1M tokens. The five lowest input rates may not have the lowest total cost.')}</p>` +
    table([t('站点','Provider'),t('渠道','Channel'),t('输入','Input'),t('输出','Output')], quotes.slice(0,5).map(o => [
      hvLink(ctx,`/sites/${o.siteSlug}/`,'provider',o.siteName,id),esc(o.channel),cny(o.price.input),cny(o.price.output)
    ])) + note(channelNote(t)),modelAction(ctx,id,'prices')) : note(channelNote(t));
  const headers = [t('强度','Effort'),t('最近有分轮次','Last scored round'),...(comparable ? [t('前一轮','Previous round'),t('变化','Change')] : [])];
  return {
    title:t(`${name} 推理强度与历史评分`,`${name} scores by effort and round`),description,
    body:panel(t('最近一次有分的测评','Last scored benchmark'),analysis + (last ? table(headers,current) : '') +
      `<div class="row">${link('effort/',t('推理强度说明','Reasoning effort guide'))}${link('compare/',t('对比其他模型','Compare models'))}</div>`,last ? roundLink(ctx,last) : '') +
      compare + priceSection +
      panel(t('测评历史','Score history'),table([timeLabel(t),t('协议段','Segment'),...efforts.map(titleCase)],recent(history).map(r => [roundLink(ctx,r),r.segment,...efforts.map(e => fmt(r.scores[id][e]))])),link('models/',t('全部模型','All models')))
  };
}

export function roundIndex(ctx, site) {
  const {t} = ctx;
  const {rounds,models} = site.data;
  const rows = recent(rounds).map(r => {
    const ids = Object.keys(models).filter(id => scored(r,id));
    const {best,leaders} = ranking(ids,id => r.scores[id].high);
    return [roundLink(ctx,r),r.segment,ids.length,leaders.map(id => modelLink(ctx,site.data,id)).join(' · ') || '—',fmt(best)];
  });
  return {title:t('Codex 历史测评轮次','Codex benchmark archive'),type:'CollectionPage',
    description:t(`${rounds[0].time} 至 ${rounds.at(-1).time}（UTC+8）共 ${rows.length} 轮。表中按 High 列出每轮最高分和所有同分模型，点击时间查看其他强度。`,`${rows.length} rounds from ${rounds[0].time} to ${rounds.at(-1).time} UTC+8. The table includes all High leaders, including ties. Select a time for other efforts.`),
    body:panel(t('按开始时间倒序','Newest first'),table([timeLabel(t),t('协议段','Segment'),t('有分模型数','Models scored'),t('High 领先模型','High leaders'),t('最高分','Best High')],rows),ctx.link('weekly/',t('每周回顾','Weekly review'))) + catalogAction(ctx)};
}

export function roundDetail(ctx, site, i) {
  const {t,link} = ctx;
  const {rounds,max,models,efforts} = site.data;
  const r = rounds[i];
  const prev = rounds[i-1];
  const ids = Object.keys(models).filter(id => scored(r,id));
  const adjacent = [prev,rounds[i+1]].filter(Boolean);
  const e = ['high',...efforts].find(e => ids.some(id => Number.isFinite(r.scores[id][e]))) ?? 'high';
  const {rows,best,leaders} = ranking(ids,id => r.scores[id][e]);
  const label = titleCase(e);
  const names = joinNames(t,leaders.map(id => models[id]));
  const start = `${r.time} (UTC+8)`;
  let result = t('本轮没有可用得分。','No scores were reported.');
  if (rows.length === 1) result = t(`${label} 仅 ${names} 有分，得 ${fmt(best)}/${max} 分。`,`Only ${names} scored at ${label}: ${fmt(best)}/${max}.`);
  else if (rows.length) result = leaders.length > 1
    ? t(`${label} 有 ${rows.length} 个模型得分，${names} 以 ${fmt(best)}/${max} 分并列最高。`,`${rows.length} models scored at ${label}. ${names} tied for first at ${fmt(best)}/${max}.`)
    : t(`${label} 有 ${rows.length} 个模型得分，最高为 ${names} 的 ${fmt(best)}/${max} 分。`,`${names} led the ${rows.length} models at ${label} with ${fmt(best)}/${max}.`);
  const findings = [t(`协议段 ${r.segment}，共 ${ids.length} 个模型在至少一档强度有分。`,`Segment ${r.segment}: ${ids.length} models scored at one or more efforts.`)];
  if (rows.length && e !== 'high') findings.push(t('本轮 High 缺测。','High has no scores this round.'));
  const next = rows[leaders.length];
  if (next) {
    const others = joinNames(t,rows.filter(row => row.value === next.value).map(row => models[row.key]));
    const gap = best-next.value < 0.1 ? t('不足 0.1','less than 0.1') : fmt(best-next.value);
    findings.push(t(`${label} 次高分为 ${fmt(next.value)}（${others}），与最高分相差 ${gap} 分。`,
      `The next distinct ${label} score was ${fmt(next.value)} (${others}), ${gap} points below the top score.`));
  }
  if (prev && prev.segment !== r.segment) {
    findings.push(t('本轮是新协议段的起点，不能与前一轮直接比较。','This round starts a new segment. Scores are not directly comparable with the preceding round.'));
    const reason = r.boundary?.[t('zh','en')];
    if (reason) findings.push(t(`上游说明：${reason}`,`Source note: ${reason}`));
  } else if (prev && rows.length) {
    const matches = rows.filter(row => change(r,prev,row.key,e) != null);
    const id = matches[0]?.key;
    findings.push(id ? t(`与前一轮相比，${label} 有 ${matches.length} 个模型可比。例如 ${models[id]} 从 ${fmt(prev.scores[id][e])} 到 ${fmt(r.scores[id][e])} 分，变化 ${signed(change(r,prev,id,e))} 分。`,
      `${matches.length} models have ${label} scores in both rounds. For example, ${models[id]} scored ${fmt(prev.scores[id][e])} then ${fmt(r.scores[id][e])} (${signed(change(r,prev,id,e))}).`)
      : t(`没有模型在本轮和前一轮均有 ${label} 得分。`,`No model has a ${label} score in both this and the preceding round.`));
  }
  const headline = rows.length > 1 ? t(`${label} 最高 ${fmt(best)} 分`,`${label} top score: ${fmt(best)}`) : t('各强度得分','Scores by effort');
  return {title:t(`${r.time} Codex 测评 · ${headline}`,`Codex ${r.time} · ${headline}`),
    description:`${start} · ${result}`,
    body:panel(t('本轮各强度得分','Scores by effort'),`<p>${esc(findings.join(t('',' ')))}</p>` + scoreTable(ctx,site,r,prev,rows.length ? e : null) +
      note(t('按原始分数判定并列和计算差值，显示到一位小数。「—」表示无数据或不可比。渠道链接为当前报价，并非历史报价。','Ties and differences use unrounded scores. Values display to one decimal. A dash means missing or not comparable. Provider links show current prices, not historical ones.')),link('round/',t('全部轮次','All rounds'))) +
      panel(t('相邻轮次','Adjacent rounds'),`<div class="row">${adjacent.map(other => `<span>${roundLink(ctx,other)} · ${other.segment === r.segment ? t('同一协议段','Same segment') : t('不同协议段，不可直接比较','Different segment; not comparable')}</span>`).join('')}${link('performance/',t('表现分析','Performance analysis'))}</div>`) +
      action(t('想看更多 Codex 的测评结果？','Looking for more Codex results?'),hvLink(ctx,'/codex-radar/','radar',t('打开禾维 AI 雷达','Open Hvoy AI Radar'),r.path))};
}

export function priceIndex(ctx, site) {
  const {t} = ctx;
  const rows = [...site.offers].map(([id,quotes]) => {
    const first = quotes[0];
    return [modelLink(ctx,site.data,id),quotes.length,esc(first.siteName),cny(first.price.input),cny(first.price.output),modelAction(ctx,id,'offers')];
  });
  return {title:t('GPT 模型 API 中转报价对比','GPT API relay prices'),
    description:t(`${site.priceTime} (UTC+8) · 人民币 / 百万 Token。每行列出输入价最低的渠道及该渠道的输出价，实际费用取决于用量。`,`${site.priceTime} UTC+8 · CNY per million tokens. Each row pairs the lowest input price with the same offer’s output rate. Your total depends on usage.`),
    body:panel(t('按模型查看报价','Prices by model'),rows.length ? table([t('模型','Model'),t('报价数','Offers'),t('站点','Provider'),t('输入','Input'),t('输出','Output'),t('全部渠道','All offers')],rows) + note(channelNote(t)) : t('暂无匹配报价','No matching offers')) + catalogAction(ctx)};
}

function windowLabel(t,{minutes,name}) {
  const length = minutes%1440===0 ? `${minutes/1440}${t(' 天','d')}` : minutes%60===0 ? `${minutes/60}${t(' 小时','h')}` : `${minutes}${t(' 分钟',' min')}`;
  return [name,length].filter(Boolean).join(' ');
}
function planLabel(t,g) {
  const label = [g.plan,g.tier].filter(Boolean).map(s => titleCase(s.replaceAll('_',' '))).join(' / ');
  return (label || t('套餐未注明','Unspecified plan')) + (g.planMayBeInferred ? t('（可能为推断）',' (possibly inferred)') : '');
}
const weightedMedian = quota => quota.method === 'confidence_coverage_weighted_median_p10_low_p90_high';
function quotaExample(t,published) {
  // Compare rate versions only within the exact same source grouping.
  const versions = new Map();
  for (const g of published) {
    const key = JSON.stringify([g.vendor,g.plan,g.tier,g.window.kind,g.window.name,g.window.minutes]);
    if (!versions.has(key)) versions.set(key,[]);
    versions.get(key).push(g);
  }
  const groups = [...versions.values()];
  const sample = groups.find(list => list.length > 1) ?? groups[0];
  const first = sample[0];
  const label = `${vendorName(first.vendor)} · ${planLabel(t,first)} · ${windowLabel(t,first.window)}`;
  const figures = sample.map(g => `v${g.priceVersion} ${usd(g.capMicroUsd)} (${t(`样本 ${g.sampleCount ?? '—'}`,`n=${g.sampleCount ?? '—'}`)})`);
  const caveat = [];
  if (sample.length > 1) caveat.push(t('各价格版本的样本不一定相同，金额差异不能说明套餐额度发生了变化。','Samples can differ by rate version. Different estimates do not establish a change in plan limits.'));
  if (!first.plan) caveat.push(t('上游未标明套餐，不能将此金额归给具体套餐。','The source does not identify a plan for this estimate.'));
  return `<p>${esc(label)}${t('：',': ')}${esc(figures.join(t('，',', ')))}${t('。','. ')}${esc(caveat.join(t('',' ')))}</p>`;
}

export function quotaPage(ctx, site, vendor) {
  const {t,link} = ctx;
  const {groups,asOf} = site.quota;
  const providers = quotaVendors(site.quota);
  const selected = groups.filter(g => !vendor || g.vendor === vendor);
  const published = selected.filter(g => g.dataStatus === 'available');
  const provider = vendor ? vendorName(vendor) : t('全部厂商','All providers');
  const heading = vendor === 'openai' ? t('OpenAI Codex 与 ChatGPT 额度估算','OpenAI Codex and ChatGPT quota estimates')
    : vendor ? t(`${provider} 套餐额度与样本统计`,`${provider} quota estimates and samples`) : t('AI 套餐额度估算与价格版本','AI plan quota estimates by rate version');
  const scope = vendor === 'openai' ? t('OpenAI Codex 与 ChatGPT','OpenAI Codex and ChatGPT') : provider;
  const snapshot = `${localTime(asOf)} (UTC+8)`;
  const windows = joinNames(t,[...new Set(published.map(g => windowLabel(t,{minutes:g.window.minutes})))]);
  const description = !selected.length ? t(`${snapshot} · ${scope} 在本次快照中没有上报记录，暂无额度估算。`,`${snapshot} · No records were reported for ${scope} in this snapshot.`) : published.length ? t(`${snapshot} · ${scope} 的 ${windows}窗口有 ${published.length} 组额度估算。金额为样本用量的 API 等值美元，不是个人余额或官方承诺。`,
    `${snapshot} · ${scope}: ${published.length} published estimates for ${windows} windows. API-equivalent USD, not your account balance or a guaranteed limit.`)
    : t(`${snapshot} · ${scope} 的 ${selected.length} 组记录均无已发布估算。可按窗口和价格版本核对样本，缺少估算不代表额度为零。`,
      `${snapshot} · No estimates published for ${scope} across ${selected.length} groups. Check window and rate version below. Missing estimates do not mean zero quota.`);
  const tabs = [['quota/',t('所有厂商','All')],...providers.map(v => [vendorPath(v),vendorName(v)])];
  const plan = plans[vendor];
  const cta = action(t('比较订阅价格、用量限制和不同套餐','Compare subscription costs and usage limits'),
    hvLink(ctx,plan ? `/coding-plans/${plan}/product_subscription/` : '/coding-plans/','plans',t('去禾维 AI 比较套餐','Compare plans on Hvoy AI'),vendor));
  function groupTable(list,available) {
    const headers = [t('厂商','Provider'),t('套餐 / 档位','Plan / tier'),t('窗口','Window'),t('价格版本','Rate version'),t('有效样本','Samples used'),t('上报账号样本','Reported account samples')];
    const range = available && weightedMedian(site.quota);
    headers.push(available ? t('API 等值','API equivalent') : t('状态','Status'));
    if (range) headers.push('P10 – P90');
    return table(headers,list.map(g => {
      const status = g.dataStatus === 'limited_data' ? t('数据有限','Limited data') : g.dataStatus === 'insufficient_samples' ? t('样本不足','Insufficient samples') : g.dataStatus;
      const row = [link(vendorPath(g.vendor),vendorName(g.vendor)),esc(planLabel(t,g)),esc(windowLabel(t,g.window)),
        `v${g.priceVersion}`,esc(g.sampleCount ?? '—'),esc(g.reportedAccountSamples ?? '—'),available ? usd(g.capMicroUsd) : esc(status)];
      if (range) row.push(`${usd(g.lowMicroUsd)} – ${usd(g.highMicroUsd)}`);
      return row;
    }));
  }
  const missing = selected.filter(g => g.dataStatus !== 'available');
  const guidance = note(t('按套餐、窗口和价格版本分别查看，不要把不同组的金额或样本数相加。有效样本是参与估算的样本，不等于所有上报账号样本。',
    'Read each plan, window and rate version separately. Do not add amounts or sample counts across groups. Only a subset of reported account samples may be used.'));
  return { title:heading,description,noindex:Boolean(vendor) && published.length === 0,
    body:`<div class="tabs">${tabs.map(([path,name]) => path===ctx.path ? `<strong>${esc(name)}</strong>` : link(path,name)).join('')}</div>` +
      panel(t('已发布估算','Published estimates'),(published.length ? quotaExample(t,published) + groupTable(published,true)
        : note(t('请在厂商账户页查询个人用量和重置时间。','For personal usage and reset times, consult your provider account.'))) + guidance,
        link('method/',t('样本统计方法','How samples are counted'))) + cta +
      (missing.length ? panel(t('暂无估算的窗口','Windows without estimates'),`<details${published.length ? '' : ' open'}><summary>${t('查看数据状态与样本数','Data status and sample counts')} (${missing.length})</summary>${groupTable(missing,false)}</details>`) : '') };
}

export function method(ctx, site) {
  const {t} = ctx;
  const {data, quota, priceTime} = site;
  const last = data.rounds.at(-1);
  const tasks = ['combined','pompeii','pelican','candy'];
  const weights = tasks.every(key => Number.isFinite(last.weights?.[key]))
    ? tasks.map(key => `${titleCase(key)} ${last.weights[key]}`).join(t(' 分、',', ')) + t(' 分',' points') : '';
  const segments = data.rounds.filter((r,i) => r.segment !== data.rounds[i-1]?.segment);
  const sources = [
    anchor('https://codexradar.com/','codexradar.com'),
    anchor('https://codexradar.com/data/intelligence-trends.json',t('测评轮次与原始分数 (JSON)','Benchmark rounds and scores (JSON)')),
    anchor('https://speed-api.codexradar.com/api/agent-speed/public/quota-estimates',t('额度估算与样本 (JSON)','Quota estimates and samples (JSON)')),
    t('渠道报价来自禾维 AI 的公开数据。','Relay prices come from Hvoy AI’s public listings.')
  ];
  const sampleBasis = quota.selfReported && quota.accountDeduplicated && quota.sampleUnit === 'device_current_window' && quota.groups.every(g => g.sampleBasis === 'account_window')
    ? t('设备自行上报当前窗口用量，上游按账号去重，按账号窗口统计。','Devices self-report current-window usage. The source deduplicates accounts and counts account windows.') : '';
  const threshold = Number.isInteger(quota.minimumDevices) ? t(`上游最低设备数为 ${quota.minimumDevices}，设备数不等于有效样本数。`,`The source specifies a minimum of ${quota.minimumDevices} devices. Device count is not sample count.`) : '';
  const estimate = weightedMedian(quota) ? t('估算值为按置信度和覆盖度加权的中位数。P10 和 P90 为第 10 和第 90 百分位数，不是保证上下限。',
    'Estimates use a median weighted by confidence and coverage. P10 and P90 are the 10th and 90th percentiles, not guaranteed limits.') : '';
  return {title:t('Codex 评分方法、额度统计与数据来源','Codex scoring, quota estimates and sources'),description:t('ModelRadar 使用公开测评快照，不读取你的账号、密钥或用量。','ModelRadar uses published snapshots, not your account, API keys or usage.'),
    body:panel(t('四项任务如何计分','Four-task scoring'),`<p>${esc(t(`最近一轮开始于 ${last.time}（UTC+8），满分 ${data.max}。`,`The latest round started at ${last.time} UTC+8, with ${data.max} points possible. `))}${esc(last.protocol)}${weights ? ` · ${esc(weights)}` : ''}</p>
    <p>${t('各强度分别展示上游总分，不跨强度求和。High 是首页默认推理强度，不代表模型最高分。先按原始分数判定并列、计算差值，再显示到一位小数，因此显示相同不一定并列。',
      'Each effort has its own published total. High is the default effort, not a model’s best score. Ties and changes use unrounded values. Two scores displayed to one decimal can look identical without being tied.')}</p>`,roundLink(ctx,last)) +
    panel(t('哪些轮次可以比较','Which rounds are comparable?'),`<p>${t(`共 ${segments.length} 个协议段。相邻轮次的 compatibility_key 改变时就开始新段，即使 protocol 名称和权重相同。仅在同段相邻两轮都有同一模型、同一推理强度的分数时计算变化。缺测或换段时曲线断开，不跨过缺测补算。「—」不是零分，单次下降不能证明模型能力退化。`,
      `There are ${segments.length} segments. A change in compatibility_key between adjacent rounds starts a segment even if the protocol name and weights match. Deltas require the same model and effort in consecutive rounds of one segment. Gaps and segment changes break the line. A dash is not zero, and one decline does not prove degradation.`)}</p>
    <p>${t('曲线按轮次等距排列，时间均按 UTC+8 显示。选择的对比模型与主题只保存在当前浏览器。','Runs are spaced equally and times use UTC+8. The selected models and theme are stored in this browser only.')}</p>`,ctx.link('round/',t('查看协议段','Browse segments'))) +
    panel(t('套餐额度','Quota estimates'),`<p>${localTime(quota.asOf)} (UTC+8) · ${esc([sampleBasis,threshold,estimate].filter(Boolean).join(t('',' ')))}</p>
    <p>${t('有效样本取 sampleCount，上报账号样本取 reportedAccountSamples。仅展示状态为 available 的金额，将 capMicroUsd 除以 1,000,000 换算为 API 等值美元。套餐、档位、窗口和价格版本分列，不累加。金额不是个人余额、剩余请求数或重置倒计时。',
      'Samples used come from sampleCount, reported account samples from reportedAccountSamples. Only available groups show amounts: capMicroUsd divided by 1,000,000 gives API-equivalent USD. Do not add plans, tiers, windows or rate versions. These figures are not balances, requests left or reset timers.')}</p>`,ctx.link('quota/',t('按厂商查看','Browse providers'))) +
    panel(t('中转报价','Pricing'),`<p>${priceTime} (UTC+8) · ${t('来自禾维 AI，按每百万 Token 的人民币输入价排序，同价按输出价排序。渠道报价不参与模型评分。','Hvoy AI quotes in CNY per million tokens are ordered by input price, then output price. Prices do not affect scores.')} ${channelNote(t)}</p>`) +
    panel(t('核对上游数据','Check the source data'),`<ul>${sources.map(s => `<li>${s}</li>`).join('')}</ul>` + note(t('上游数据会更新，核对时请先确认轮次开始时间或快照时间。','Sources change over time. Match the round start or snapshot timestamp before comparing.'))) + catalogAction(ctx)};
}
