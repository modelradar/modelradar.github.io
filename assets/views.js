// These pure views render both the static HTML and subsequent filter changes.
function radarViews(data, state) {
  const { rounds, models, max, efforts, paths, en, links } = data;
  const t = (zh, english) => en ? english : zh;
  const latest = rounds.at(-1);
  const ids = Object.keys(models);
  const names = Object.fromEntries(ids.map(id => [id, models[id].replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')]));
  const title = s => s[0].toUpperCase() + s.slice(1);
  const fmt = n => n == null ? '—' : n.toFixed(1);
  const score = (round, id) => round?.scores[id]?.[state.effort];
  const windowed = () => rounds.slice(-state.count);
  const slots = state.slots;
  const chosen = () => slots.filter(Boolean);
  const swatch = id => `<i class="s${slots.indexOf(id)}"></i>`;
  const link = (href, text) => `<a href="${href.replaceAll('&', '&amp;')}" target="_blank" rel="noopener">${text} ↗</a>`;
  function ranking() {
    const previous = rounds.at(-2);
    return ids.map(id => {
      const now = score(latest, id);
      const before = score(previous, id);
      const change = previous?.segment === latest.segment && now != null && before != null
        ? Math.round((now - before) * 10) / 10 : null;
      return { id, now, change };
    }).filter(row => row.now != null).sort((a, b) => b.now - a.now);
  }
  function reading(rows, tied) {
    const effort = title(state.effort);
    if (!rows.length) return t(`本轮 ${effort} 档没有有效得分。`,`No ${effort} scores were recorded in this round.`);
    const best = tied.map(({id}) => names[id]).join(t('、',', '));
    const points = fmt(rows[0].now);
    const sentences = [t(`${effort} 档共 ${rows.length} 个模型有分，${best} 以 ${points} 分${tied.length > 1 ? '并列' : ''}领先。`,
      `${rows.length} models scored at ${effort}. ${best} ${tied.length > 1 ? 'tied for first' : 'led'} with ${points}.`)];
    const comparable = rows.filter(r => r.change != null);
    if (!comparable.length) sentences.push(t('与上轮没有同一评分规则下的配对分数，暂不比较涨跌。','No comparable scores from the preceding round under the same protocol.'));
    else {
      const up = comparable.filter(r => r.change > 0).length;
      const down = comparable.filter(r => r.change < 0).length;
      const flat = comparable.length - up - down;
      sentences.push(t(`与上轮可比的 ${comparable.length} 个模型中，${up} 个上升，${down} 个下降，${flat} 个持平。`,
        `Of ${comparable.length} comparable models, ${up} rose, ${down} fell and ${flat} were unchanged.`));
      for (const sign of [1,-1]) {
        const size = Math.max(...comparable.map(r => sign * r.change));
        if (size <= 0) continue;
        const leaders = comparable.filter(r => sign * r.change === size).map(r => names[r.id]).join(t('、',', '));
        sentences.push(t(`${sign > 0 ? '升幅' : '降幅'}最大的是 ${leaders}（${fmt(size)} 分）。`,
          `Largest ${sign > 0 ? 'gain' : 'drop'}: ${leaders} (${fmt(size)} points).`));
      }
    }
    return sentences.join(t('',' '));
  }
  function html() {
    const rows = ranking();
    const compared = rows.some(r => r.change != null);
    const up = rows.filter(r => r.change > 0).length;
    const down = rows.filter(r => r.change < 0).length;
    const tied = rows.filter(r => r.now === rows[0].now);
    const lead = tied.find(row => links[row.id]);
    const headline = !tied.length ? t('暂无得分','No scores') : tied.length > 1 ? t(`${tied.length} 个模型并列`,`${tied.length} tied`) : names[tied[0].id];
    const chartData = windowed();
    const order = [...new Set([...rows.map(row => row.id), ...ids])];
    let rank = 0;
    return {
      reading: reading(rows, tied),
      summary: `<div><span>${t(`本轮 ${title(state.effort)} 档最高分`,`Best · ${title(state.effort)}`)}</span><strong>${fmt(rows[0]?.now)}<small> / ${max}</small></strong><b>${headline}</b></div>
        <div><span>${t('评分上升','Improved')}</span><strong class="up">${compared ? `↗ ${up}` : '—'}</strong></div>
        <div><span>${t('评分下降','Declined')}</span><strong class="down">${compared ? `↘ ${down}` : '—'}</strong></div>
        <div><span>${t('本轮有分模型','Models scored')}</span><strong>${rows.length}<small> / ${ids.length}</small></strong></div>`,
      handoff: lead ? `<div><b>${names[lead.id]}</b><span>${t('比较不同渠道的输入价、输出价和检测结果','Compare input and output pricing and test results across providers')}</span></div>
        ${link(links[lead.id].top,t('去禾维 AI 看渠道榜','Compare on Hvoy AI'))}` :
        `<div>${t('查找支持目标模型的 API 渠道','Find API providers by model')}</div>${link(data.directory,t('查看禾维 AI 榜单','Browse Hvoy AI'))}`,
      rankLabel: `${title(state.effort)} · ${t(`${max} 分制`,`out of ${max}`)}`,
      rankRows: rows.map(({id, now, change}, i) => {
        if (now !== rows[i - 1]?.now) rank = i + 1;
        const delta = change > 0 ? '+' + fmt(change) : fmt(change);
        return `<tr><th scope="row"><button data-index="${ids.indexOf(id)}" aria-pressed="${slots.includes(id)}"><span>${rank}</span>${swatch(id)}${names[id]}</button></th><td>${fmt(now)}</td>
          <td class="${change > 0 ? 'up' : change < 0 ? 'down' : ''}">${delta}</td><td>${links[id] ? link(links[id].rank,t('比价','Prices')) : '—'}</td></tr>`;
      }).join('') || `<tr><td colspan="4">${t('本轮没有该强度的测评','No scores for this effort')}</td></tr>`,
      matrixHead: `<tr><th>${t('模型','Model')}</th>` + efforts.map(e => `<th>${title(e)}</th>`).join('') + '</tr>',
      matrixRows: order.map(id => `<tr><th scope="row"><a href="model/${paths[id]}/">${names[id]}</a></th>${efforts.map(e => {
        const value = latest.scores[id]?.[e];
        return `<td style="--level:${value == null ? 0 : Math.round(38 * (value / max) ** 2)}%">${fmt(value)}</td>`;
      }).join('')}</tr>`).join(''),
      historyLabel: `${title(state.effort)} · ${chartData.length} ${t('轮','rounds')}`,
      historyHead: `<tr><th>${t('测评开始时间（北京）','Start (UTC+8)')}</th><th>${t('协议段','Segment')}</th>` + chosen().map(id => `<th>${names[id]}</th>`).join('') + '</tr>',
      historyRows: chartData.reverse().map(r => `<tr><th scope="row"><a href="round/${r.path}/">${r.time}</a></th><td>${r.segment}</td>` + chosen().map(id => `<td>${fmt(score(r, id))}</td>`).join('') + '</tr>').join(''),
      legend: chosen().map(id => `<span>${swatch(id)}${names[id]}<button class="js-only" data-remove="${ids.indexOf(id)}" aria-label="${t('移除','Remove')} ${names[id]}" ${chosen().length === 1 ? 'disabled' : ''}>×</button></span>`).join('')
    };
  }
  return { html, ranking, chosen, windowed, score, swatch, names, ids, title, fmt, t, slots };
}
if (typeof module !== 'undefined') module.exports = radarViews;
