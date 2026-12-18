// 🆕 新功能通知（Push.gs pushNewFeatures_）測試：node test/push-news-test.js
// 第一次只記版本不推；台北 17–21 點才推；一天最多一則；只列沒通知過的版本；找不到上次版本時只列近 7 天；通知只有標題。
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..'), src = fs.readFileSync(path.join(ROOT, 'Push.gs'), 'utf8');
function mk(subs) {
  const props = {}, sent = [];
  const ctx = { console, BigInt,
    dataGet_: k => k === 'push/subs' ? JSON.stringify({ items: subs }) : '', dataSet_: () => {},
    Utilities: { formatDate: (d, tz, f) => { const t = new Date(d.getTime() + 8 * 3600e3).toISOString(); return f === 'H' ? String(+t.slice(11, 13)) : t.slice(0, 10) } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v) } }) },
  };
  vm.createContext(ctx); vm.runInContext(src, ctx);
  ctx.pushSend_ = (s, m) => { sent.push(m); return { sent: s.length } };
  return { ctx, props, sent };
}
const tp = s => new Date(s + '+08:00');   // 台北時間
const cl = L => 'window.CHANGELOG=[\n' + L.map(([v, d, t]) => ` {v:'${v}',d:'${d}',t:'${t}',s:['科務入口'],i:['x']},`).join('\n') + '\n];';
const SUB = [{ ep: 'https://fcm.googleapis.com/x' }];

// 實際的 changelog.js 解析得到、和 window.CHANGELOG 一致
{ const { ctx } = mk(SUB), real = fs.readFileSync(path.join(ROOT, 'changelog.js'), 'utf8');
  const w = { window: {} }; vm.runInNewContext(real, w);
  const L = ctx.clParse_(real); assert.strictEqual(L.length, w.window.CHANGELOG.length, '解析筆數和 changelog.js 一樣');
  L.slice(0, 30).forEach((c, i) => { assert.strictEqual(c.v, w.window.CHANGELOG[i].v); assert.strictEqual(c.t, w.window.CHANGELOG[i].t) });
  assert.strictEqual(ctx.clParse_("{v:'1',d:'2026-12-18',t:'有 \\'引號\\' 的標題'}")[0].t, "有 'ingress' 的標題".replace('ingress', '引號'), '跳脫的引號');
  console.log('✓ 解析 changelog.js（' + L.length + ' 筆）') }

{ const { ctx, props, sent } = mk(SUB);
  const v1 = cl([['2026.12.18', '2026-12-18', '舊功能']]);
  assert.strictEqual(ctx.pushNewFeatures_(v1, tp('2026-12-18T18:00')), 'init'); assert.strictEqual(sent.length, 0, '第一次不推');
  assert.strictEqual(props.PUSH_SEEN_CL, '2026.12.18');
  assert.strictEqual(ctx.pushNewFeatures_(v1, tp('2026-12-18T19:00')), 'none', '沒有新版本');
  const v3 = cl([['2026.12.19-2', '2026-12-19', '🆕 新功能 B'], ['2026.12.19', '2026-12-19', '💡 新功能 A'], ['2026.12.18', '2026-12-18', '舊功能']]);
  assert.strictEqual(ctx.pushNewFeatures_(v3, tp('2026-12-19T09:00')), 'wait', '白天不推');
  assert.strictEqual(ctx.pushNewFeatures_(v3, tp('2026-12-19T23:00')), 'wait', '太晚不推');
  assert.strictEqual(sent.length, 0);
  assert.strictEqual(ctx.pushNewFeatures_(v3, tp('2026-12-19T17:05')), 'sent');
  assert.strictEqual(sent.length, 1); assert.strictEqual(sent[0].t, '🆕 科務入口有 2 項新功能'); assert.strictEqual(sent[0].b, '🆕 新功能 B、💡 新功能 A');
  assert.strictEqual(sent[0].u, 'hub.html'); assert(!/舊功能/.test(sent[0].b), '只列沒通知過的');
  const v4 = cl([['2026.12.19-3', '2026-12-19', '新功能 C']].concat([['2026.12.19-2', '2026-12-19', 'B'], ['2026.12.19', '2026-12-19', 'A']]));
  assert.strictEqual(ctx.pushNewFeatures_(v4, tp('2026-12-19T20:00')), 'wait', '同一天第二次不推');
  assert.strictEqual(ctx.pushNewFeatures_(v4, tp('2026-12-20T18:00')), 'sent', '隔天傍晚再推');
  assert.strictEqual(sent[1].t, '🆕 科務入口有 1 項新功能'); assert.strictEqual(sent[1].b, '新功能 C');
  console.log('✓ 第一次只記版本、傍晚才推、一天最多一則、只列新的') }

{ const { ctx, props, sent } = mk(SUB); props.PUSH_SEEN_CL = '已經不在清單裡的版本';
  const L = cl([['n3', '2026-12-19', '甲'], ['n2', '2026-12-15', '乙'], ['n1', '2026-12-01', '丙']]);
  assert.strictEqual(ctx.pushNewFeatures_(L, tp('2026-12-19T18:00')), 'sent');
  assert.strictEqual(sent[0].b, '甲、乙', '找不到上次版本時只列近 7 天') }

{ const { ctx, sent } = mk([]); ctx.pushNewFeatures_(cl([['a', '2026-12-18', 'x']]), tp('2026-12-18T18:00'));
  assert.strictEqual(ctx.pushNewFeatures_(cl([['b', '2026-12-18', 'y'], ['a', '2026-12-18', 'x']]), tp('2026-12-18T18:00')), 'nosubs'); assert.strictEqual(sent.length, 0) }

{ const { ctx, sent } = mk(SUB); ctx.pushNewFeatures_(cl([['a', '2026-12-18', 'x']]), tp('2026-12-18T18:00'));
  const many = cl(Array.from({ length: 20 }, (_, i) => ['m' + i, '2026-12-19', '很長的新功能標題第' + i + '項']).concat([['a', '2026-12-18', 'x']]));
  ctx.pushNewFeatures_(many, tp('2026-12-19T18:00')); assert(sent[0].b.length <= 110 && sent[0].b.endsWith('…'), '內容太長會截斷');
  assert.strictEqual(sent[0].t, '🆕 科務入口有 20 項新功能') }

assert(/pushNewFeaturesRun_\(\)/.test(fs.readFileSync(path.join(ROOT, 'Updater.gs'), 'utf8')), 'ghAutoUpdate 每小時呼叫 pushNewFeaturesRun_');
console.log('新功能通知測試通過');
