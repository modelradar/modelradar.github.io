'use strict';
const data = JSON.parse($('snapshot').textContent);
const { max, efforts, state } = data;
const { html, chosen, windowed, score, swatch, names, ids, fmt, t, slots } = radarViews(data, state);
try {
  const saved = JSON.parse(localStorage.getItem('radar-watch'));
  if (Array.isArray(saved) && saved.length === 3 && saved.some(Boolean) &&
      saved.every(id => id === null || ids.includes(id)) && new Set(saved.filter(Boolean)).size === saved.filter(Boolean).length) {
    slots.splice(0, 3, ...saved);
  }
} catch {}

// X is the ordinal round, not the day; identical dates may occur more than once.
function draw() {
  const data = windowed();
  const w = $('plot').clientWidth;
  const h = $('plot').clientHeight;
  const right = w - (w < 520 ? 16 : 138);
  const left = 36;
  const x = i => left + (right - left) * i / Math.max(1, data.length - 1);
  const values = data.flatMap(r => chosen().map(id => score(r, id))).filter(Number.isFinite);
  const min = Math.max(0, Math.min(max - 40, Math.floor(Math.min(...values) / 20) * 20));
  const step = Math.ceil((max - min) / 50) * 10;
  const y = value => 16 + (max - value) * (h - 51) / (max - min);
  let svg = '';
  for (let v = max; v >= min; v -= step) {
    svg += `<path class="gridline" d="M${left} ${y(v)}H${right}"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
  }
  const ticks = Math.min(data.length, Math.max(2, Math.floor((right-left) / 78)));
  for (let n = 0; n < ticks; n++) {
    const i = Math.round(n * (data.length - 1) / Math.max(1, ticks - 1));
    const align = n === ticks - 1 ? 'end' : n === 0 ? 'start' : 'middle';
    svg += `<text x="${x(i)}" y="${h-7}" text-anchor="${align}">${data[i].time.slice(5,10).replace('-', '/')}</text>`;
  }
  data.forEach((r, i) => {
    if (i && r.segment !== data[i-1].segment) svg += `<path class="break" d="M${x(i-.5)} 8V${h-29}"/>`;
  });
  const labels = [];
  for (const id of chosen()) {
    let line = '', points = '';
    const slot = slots.indexOf(id);
    data.forEach((r, i) => {
      const v = score(r, id);
      if (v == null) return;
      const join = i > 0 && r.segment === data[i-1].segment && score(data[i-1], id) != null;
      line += `${join ? 'L' : 'M'}${x(i)} ${y(v)}`;
      const shape = ['<circle r="4"/>','<rect x="-4" y="-4" width="8" height="8"/>','<path d="M0 -6L6 0 0 6 -6 0Z"/>'][slot];
      const single = !join && (data[i+1]?.segment !== r.segment || score(data[i+1], id) == null);
      if (single || data.length <= 14 || i === data.length-1) points += `<g transform="translate(${x(i)} ${y(v)})">${shape}</g>`;
      if (i === data.length-1) labels.push({ id, top: y(v), slot });
    });
    svg += `<g class="s${slot}"><path d="${line}" class="series"/><g class="dots">${points}</g></g>`;
  }
  if (w >= 520) {
    labels.sort((a,b) => a.top-b.top);
    let last = 0;
    for (const label of labels) {
      last = label.pos = Math.max(last + 21, label.top);
    }
    for (let i = labels.length - 1; i >= 0; i--) {
      const label = labels[i];
      label.pos = Math.min(label.pos, (labels[i+1]?.pos ?? h-9)-21);
      svg += `<path class="series s${label.slot}" d="M${right+6} ${label.top}L${right+20} ${label.pos}"/><text class="end" x="${right+25}" y="${label.pos+4}">${names[label.id]}</text>`;
    }
  }
  if (!values.length) svg += `<text x="${w/2}" y="${h/2}" text-anchor="middle">${t('所选范围内无得分','No scores in this range')}</text>`;
  $('chart').innerHTML = svg;
  let cursor = null;
  const hide = () => { $('tip').hidden = $('guide').hidden = true; cursor = null; };
  hide();
  function inspect(i) {
    cursor = Math.min(data.length-1, Math.max(0, i));
    const r = data[cursor];
    $('guide').style.left = x(cursor) + 'px';
    $('tip').innerHTML = `<b>${r.time} ${t('北京时间','UTC+8')}</b>` + chosen().map(id => `<div>${swatch(id)}${names[id]}<strong>${fmt(score(r,id))}</strong></div>`).join('');
    $('tip').hidden = $('guide').hidden = false;
    const width = $('tip').offsetWidth;
    $('tip').style.left = Math.max(0, x(cursor)+width+12 > w ? x(cursor)-width-12 : x(cursor)+12) + 'px';
  }
  $('plot').onpointermove = $('plot').onpointerdown = event => inspect(Math.round((event.clientX - $('plot').getBoundingClientRect().left - left) * (data.length-1) / (right-left)));
  $('plot').onpointerleave = $('plot').onblur = hide;
  $('plot').onkeydown = e => {
    if (e.key === 'Escape') hide();
    if (['ArrowRight','ArrowLeft'].includes(e.key)) {
      e.preventDefault();
      inspect(cursor == null ? data.length-1 : cursor + (e.key === 'ArrowRight' ? 1 : -1));
    }
  };
}

function render() {
  for (const [id, content] of Object.entries(html())) $(id).innerHTML = content;
  draw();
}

for (const group of ['efforts','ranges']) {
  const buttons = [...$(group).children];
  buttons.forEach((btn, i) => btn.onclick = () => {
    if (group === 'efforts') state.effort = efforts[i];
    else state.count = Number(btn.dataset.count);
    buttons.forEach(b => b.setAttribute('aria-pressed', b === btn));
    render();
  });
}
function toggle(id) {
  if (slots.includes(id)) {
    if (chosen().length === 1) return;
    slots[slots.indexOf(id)] = null;
  } else if (slots.includes(null)) slots[slots.indexOf(null)] = id;
  else slots[2] = id;
  try { localStorage.setItem('radar-watch', JSON.stringify(slots)); } catch {}
  render();
}
$('rankRows').onclick = e => {
  const button = e.target.closest('button');
  if (!button) return;
  toggle(ids[button.dataset.index]);
  $('rankRows').querySelector(`[data-index="${button.dataset.index}"]`).focus({preventScroll:true});
};
$('legend').onclick = e => {
  if (e.target.dataset.remove != null) toggle(ids[e.target.dataset.remove]);
};
render();
new ResizeObserver(draw).observe($('plot'));
