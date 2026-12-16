export function slug(value) {
  const result = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!result) throw new Error(`Invalid path: ${value}`);
  return result;
}

export function localTime(iso) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short'
  }).format(Date.parse(iso));
}

// Keep the source order: two runs on the same date are distinct measurements.
export function prepare(source) {
  const { models, batches, score_max: max } = source;
  const validEffort = e => typeof e === 'string' && /^[a-z]+$/.test(e) && !Object.hasOwn(Object.prototype, e);
  if (source.schema !== 'intelligence-trends/1' || !batches?.length || !Array.isArray(source.efforts) || !source.efforts.includes('high') || !(max > 0)) {
    throw new Error('Unsupported trend data');
  }
  if (!Number.isFinite(max) || !Object.keys(models).length ||
      Object.entries(models).some(([id, name]) => !/^[a-z0-9][a-z0-9.-]*$/.test(id) || typeof name !== 'string' || !name.trim()) ||
      source.efforts.some(e => !validEffort(e)) || new Set(source.efforts).size !== source.efforts.length) {
    throw new Error('Invalid model or effort');
  }
  // The feed can publish points (e.g. persistent) before updating its list.
  // Preserve declared order and append validated names in first-seen order.
  const efforts = [...source.efforts];
  const paths = Object.fromEntries(Object.keys(models).map(id => [id, slug(id)]));
  let previous = -Infinity;
  let segment = 0;
  const rounds = batches.map((batch, i) => {
    const time = Date.parse(batch.started_at);
    if (!batch.compatibility_key || batch.score_max !== max || !(time > previous)) {
      throw new Error(`Invalid round: ${batch.id}`);
    }
    previous = time;
    if (batch.compatibility_key !== batches[i - 1]?.compatibility_key) segment++;
    const scores = Object.create(null);
    for (const { model, effort, score } of batch.points) {
      if (!Object.hasOwn(models, model) || !validEffort(effort) ||
          (score !== null && !(Number.isFinite(score) && score >= 0 && score <= max))) {
        throw new Error(`Invalid point: ${batch.id}/${model}/${effort}`);
      }
      if (!efforts.includes(effort)) efforts.push(effort);
      const row = scores[model] ??= Object.create(null);
      if (Object.hasOwn(row, effort)) throw new Error(`Duplicate point: ${batch.id}/${model}/${effort}`);
      row[effort] = score;
    }
    const weights = batch.task_weights;
    if (!batch.protocol || !weights || !Object.values(weights).every(w => Number.isFinite(w) && w >= 0) ||
        Object.values(weights).reduce((a,b) => a+b, 0) !== max) throw new Error(`Invalid scoring rules: ${batch.id}`);
    return { path: slug(batch.id), time: localTime(batch.started_at), segment, scores,
      weights, protocol:batch.protocol, boundary:batch.boundary_reason ?? null };
  });
  if (new Set(Object.values(paths)).size !== Object.keys(models).length ||
      new Set(rounds.map(r => r.path)).size !== rounds.length) throw new Error('Duplicate page path');
  return { models, paths, efforts, max, rounds };
}

export function catalog(trends, quota, boards) {
  const data = prepare(trends);
  if (quota.contract !== 'deng-quota-estimates/1' || quota.unit !== 'api_equivalent_micro_usd' ||
      !quota.enabled || !quota.groups?.length || !Number.isFinite(Date.parse(quota.asOf))) throw new Error('Invalid quota feed');
  for (const g of quota.groups) {
    if (!g.vendor || !(g.window?.minutes > 0) || !Number.isInteger(g.priceVersion) ||
        (g.dataStatus === 'available' && (!Number.isFinite(g.capMicroUsd) || g.capMicroUsd < 0))) {
      throw new Error('Invalid quota group');
    }
  }
  if (boards.schemaVersion !== 1 || !Object.keys(boards.models).length || !Number.isFinite(Date.parse(boards.generatedAt))) {
    throw new Error('Invalid price feed');
  }
  const offers = new Map();
  for (const id of Object.keys(data.models)) {
    const board = boards.models[id.replace(/[.-]/g, '')];
    if (!board || board.modelType !== 'text') continue;
    const priced = board.offers.filter(o => o.price?.currency === 'CNY' && o.price.perTokens === 1_000_000);
    for (const o of priced) {
      if (!/^[a-z0-9-]+$/.test(o.siteSlug) || !o.siteName ||
          ![o.price.input, o.price.output].every(n => Number.isFinite(n) && n >= 0)) throw new Error(`Invalid price: ${id}`);
    }
    if (priced.length) offers.set(id, priced.sort((a,b) => a.price.input - b.price.input || a.price.output - b.price.output));
  }
  return { data, quota, offers, priceTime: localTime(boards.generatedAt) };
}
