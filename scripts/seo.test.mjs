import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import radarViews from '../assets/views.js';
import compareView from '../assets/compare.js';
import { context, layout } from './layout.mjs';
import { performancePage, weeklyPage } from './analysis-pages.mjs';
import { quotaPage } from './pages.mjs';
import { prepare } from './data.mjs';

test('a new effort may precede its declaration without weakening score validation', () => {
  const point = {model:'a', effort:'persistent', score:0};
  const batch = {id:'new', started_at:'2026-12-12T01:00:00Z', compatibility_key:'one',
    protocol:'test', score_max:10, task_weights:{task:10}, points:[point]};
  const source = {schema:'intelligence-trends/1', models:{a:'Model A'}, efforts:['high','ultra'],
    score_max:10, batches:[batch]};
  const result = prepare(source);
  assert.deepEqual(result.efforts,['high','ultra','persistent']);
  assert.equal(result.rounds[0].scores.a.persistent,0);
  assert.deepEqual(source.efforts,['high','ultra']);
  assert.deepEqual(prepare({...source,efforts:result.efforts}).efforts,result.efforts);
  for (const invalid of [{score:11},{model:'b'},{effort:null},{effort:'<tag>'},{effort:'constructor'}]) {
    assert.throws(() => prepare({...source,batches:[{...batch,points:[{...point,...invalid}]}]}),/Invalid point/);
  }
  assert.throws(() => prepare({...source,batches:[{...batch,points:[point,point]}]}),/Duplicate point/);
});

const round = (date, segment, a, b) => ({time:`2026-12-${date} 08:00`,path:`sample-${date}`,
  scores:{a:{high:a},b:{high:b}},segment});
function sample() {
  return { rounds:[round('02',1,0,1),round('09',1,8,8),round('10',1,0,8)],
    models:{a:'Model A',b:'Model B'},paths:{a:'a',b:'b'},efforts:['high'],max:10,
    links:{},directory:'https://www.hvoyai.com/leaderboard/' };
}
const state = {a:'a',b:'b',effort:'high',count:7,slots:['a','b',null]};

test('round changes distinguish zero, missing data, ties and a protocol break', () => {
  const data = sample();
  const view = radarViews(data,state);
  assert.equal(view.ranking()[1].change,-8);
  assert.match(view.html().reading,/1 个下降/);
  data.rounds[2].scores.a.high = 8;
  assert.match(view.html().reading,/并列/);
  data.rounds[2].segment = 2;
  assert.equal(view.ranking()[0].change,null);
  assert.doesNotMatch(view.html().summary,/↗ 0/);
  assert.match(performancePage(context(false,'performance/'),{data}).description,/切换评分协议/);
  data.rounds[2].scores.a.high = null;
  assert.equal(view.ranking().length,1);
});

test('comparison requires paired scores and never aggregates across segments', () => {
  const data = sample();
  data.entries = {a:{name:'A',model:'A'},b:{name:'B',model:'B'}};
  data.rounds[0].segment = 0;
  data.rounds[1].scores.a.high = null;
  const {status,scores} = compareView(data,state);
  assert.match(status,/1\/2/);
  assert.match(status,/− B）-8.0/);
  assert.match(scores,/仅一轮共同有分/);
});

test('weekly uses seven calendar dates, preserves two rounds in one day', () => {
  const data = sample();
  data.rounds.push({...round('10',2,8,2),time:'2026-12-10 19:00',path:'evening'});
  const report = weeklyPage(context(true,'weekly/'),{data});
  assert.match(report.description,/3 rounds on 2 of 7 calendar days, across 2 protocol segments/);
  assert.doesNotMatch(report.body,/2026-12-02/);
});

test('quota pages regain indexability with published samples, not merely a vendor name', () => {
  const ctx = context(false,'quota/openai/');
  const quota = {asOf:'2026-12-01T00:00:00Z',groups:[]};
  const render = () => layout(ctx,quotaPage(ctx,{quota},'openai'));
  assert.match(render(),/noindex,follow/);
  quota.groups.push({vendor:'openai',window:{minutes:300},priceVersion:2,dataStatus:'limited_data'});
  assert.match(render(),/noindex,follow/);
  Object.assign(quota.groups[0],{dataStatus:'available',capMicroUsd:1_000_000,sampleCount:5});
  assert.doesNotMatch(render(),/noindex/);
  assert.match(render(),/hreflang="en"/);
});

test('outbound events distinguish top-up from ranking without recording user queries',async () => {
  const src = await readFile(new URL('../assets/site.js',import.meta.url),'utf8');
  const handlers = {}, window = {};
  const document = {documentElement:{lang:'zh-Hans',dataset:{}}, getElementById:()=>({setAttribute(){}}),
    querySelector:()=>({href:'https://modelradar.github.io/compare/'}),addEventListener:(event,fn)=>handlers[event]=fn};
  vm.runInNewContext(src,{document,window,URL,URLSearchParams,location:{protocol:'https:'}});
  for (const href of ['https://codexradar.com/','https://www.hvoyai.com/recharge/',
    'https://www.hvoyai.com/leaderboard/a/?utm_content=zh-compare-prices&utm_term=a']) {
    const dest = new URL(href);
    handlers.click({target:{closest:()=>dest}});
    assert.equal(dest.href,href);
  }
  assert.equal(window.dataLayer.length,2);
  assert.equal(window.dataLayer[0].placement,'header-recharge');
  assert.equal(window.dataLayer[1].item,'a');
  assert.equal(window.dataLayer[1].page,'/compare/');
});
