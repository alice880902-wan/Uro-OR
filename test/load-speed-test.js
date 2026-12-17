// 載入速度測試（專科讀書 study.html、研究論文 research.html、外科讀書 surg.html）：
// 假的 Apps Script 每次回應都故意延遲 DELAY 毫秒（真的大約 1–3 秒），檢查
//   ① 已經登入過的人：打開就先畫本機上次的資料，不會停在「載入中」
//   ② 不用先等登入設定（authcfg）回來才送資料請求（少一次來回）
//   ③ 背景讀到最新資料後會換上新的；已經在作答就不換題目
//   ④ 登出會清掉本機的資料
// 用 jsdom（沒有就略過）。後端用真的 Study.gs／Surg.gs 跑在假的試算表上，全部是假資料，不連網。用法：node test/load-speed-test.js
const path = require('path'), fs = require('fs'), assert = require('assert');
let JSDOM, ResourceLoader;
try { ({ JSDOM, ResourceLoader } = require('jsdom')); } catch (e) { console.log('（沒有 jsdom，略過載入速度測試）'); process.exit(0); }
const root = path.join(__dirname, '..');
const DELAY = 400;
let n = 0;
const ok = name => { n++; console.log('✓ ' + name); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 只讀 repo 裡的檔案；字型、Google 登入等外部資源一律不連
const HOST = 'https://uro.test/';
class Local extends ResourceLoader {
  fetch(url) {
    if (!url.startsWith(HOST)) return null;
    const f = path.join(root, decodeURIComponent(new URL(url).pathname.slice(1)));
    if (!f.startsWith(root) || !fs.existsSync(f)) return null;
    const p = Promise.resolve(fs.readFileSync(f)); p.abort = () => {}; return p;
  }
}

async function open(file, hash, seed, server) {
  const calls = [];
  const t0 = Date.now();
  const dom = await new Promise(res => {
    const d = new JSDOM(fs.readFileSync(path.join(root, file), 'utf8'), {
      url: HOST + file + (hash || ''), runScripts: 'dangerously', resources: new Local(), pretendToBeVisual: true,
      beforeParse(w) {
        Object.entries(seed || {}).forEach(([k, v]) => w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)));
        w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.confirm = () => true; w.alert = () => {}; w.scrollTo = () => {};
        w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
        w.fetch = async (u, o) => {
          const url = new URL(String(u), HOST), body = o && o.body ? JSON.parse(o.body) : null;
          const what = body ? body.action || body.op || body.key : url.searchParams.get('action') || url.searchParams.get('key') || url.searchParams.get('keys');
          calls.push({ what, at: Date.now() - t0 });
          if (url.href.startsWith(HOST)) return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
          await sleep(DELAY);
          if (!w.document) return new Promise(() => {});   // 視窗已關（換下一個情境），不再回應
          let j;
          try { j = server(url, body); } catch (e) { j = { ok: false, err: e.message }; }
          return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(j)) };
        };
      }
    });
    d.window.addEventListener('load', () => res(d));
  });
  return { dom, w: dom.window, calls, main: () => dom.window.document.querySelector('#main').textContent, t0 };
}
const authSeed = email => ({ 'or:auth': { token: 'sess1', exp: Date.now() + 864e5, me: { email, name: '測試', ok: true } }, 'or:authcfg': { on: true, client: 'fake' } });
const common = (url, body) => {
  const a = url.searchParams.get('action');
  if (a === 'authcfg') return { ok: true, value: { on: true, client: 'fake' } };
  if (a === 'me') return { ok: true, value: { email: 'r3@example.com', name: '測試', ok: true } };
  return null;
};

(async () => {
  // ---------- 專科讀書 ----------
  {
    const { makeEnv } = require('./study-env.js');
    const E = makeEnv({ today: new Date().toLocaleDateString('sv', { timeZone: 'Asia/Taipei' }) });
    E.studySetup();
    E.sessEmail_ = s => (s === 'sess1' ? 'r3@example.com' : '');
    const add = i => E.sheets['題目'].data.push([`q${i}`, 'mcq', 130, 'NMIBC', '', `假題目第 ${i} 題`, JSON.stringify(['甲', '乙', '丙']), 'A', '解析', 1, 'Campbell', '2026-12-01', '啟用', '']);
    for (let i = 1; i <= 3; i++) add(i);
    const server = (url, body) => common(url, body) || (body ? { ok: true, value: E.studyApi_(body) } : { ok: true, value: { list: [] } });

    // 第一次（本機沒有上次的資料）：題目讀到前是「載入中」，只等一次 Apps Script
    let P = await open('study.html', '', authSeed('r3@example.com'), server);
    assert.ok(/載入中/.test(P.main()), '沒有快取時先顯示載入中');
    const first = P.calls.find(c => c.what === 'study.today');
    assert.ok(first && first.at < DELAY, '不用等登入設定回來就送出今日題目請求（' + (first && first.at) + 'ms）');
    await sleep(DELAY + 300);
    assert.ok(/假題目第 \d 題/.test(P.main()), '一次來回後就有題目：' + P.main().slice(0, 120));
    ok('第一次打開：今日題目和登入設定同時送出，不再一個等一個');
    const saved = P.w.localStorage.getItem('study:c:today');
    assert.ok(saved && /假題目第 \d 題/.test(saved), '題目存進本機');
    // 答一題：本機那份拿掉這題（下次打開從還沒做的開始）
    P.w.document.querySelector('[data-opt="A"]').click();
    const st = JSON.parse(P.w.localStorage.getItem('study:c:today'));
    assert.strictEqual(st.v.items.length, 2, '答過的題目從本機那份拿掉');
    assert.strictEqual(st.v.done, 1);
    const seed2 = Object.assign(authSeed('r3@example.com'), { 'study:c:today': P.w.localStorage.getItem('study:c:today') });
    ok('作答後本機那份同步拿掉答過的題目');
    P.w.close();

    // 第二次：伺服器多了新題目；打開馬上畫上次的題目，背景讀到後換成新的
    add(4); add(5);
    P = await open('study.html', '', seed2, server);
    await sleep(30);
    assert.ok(!/載入中/.test(P.main()) && /假題目/.test(P.main()), '打開馬上看到上次的題目：' + P.main().slice(0, 80));
    ok('再次打開：不到 0.1 秒就畫出上次的今日題目');
    await sleep(DELAY + 300);
    const fresh = JSON.parse(P.w.localStorage.getItem('study:c:today'));
    assert.ok(fresh.v.items.some(x => x.id === 'q5'), '背景讀到的新題目存進本機');
    assert.ok(P.main().includes(`第 1 / ${fresh.v.items.length} 題`), '畫面換成最新的題目：' + P.main().slice(0, 60));
    ok('背景讀到最新的今日題目後換上並存起來');
    P.w.close();

    // 換了帳號：不用別人的資料
    P = await open('study.html', '', Object.assign(authSeed('r4@example.com'), { 'study:c:today': seed2['study:c:today'] }), (u, b) => common(u, b) || { ok: false, err: 'study-denied' });
    await sleep(30);
    assert.ok(!/假題目/.test(P.main()), '別的帳號看不到上一個人本機的題目');
    ok('換帳號不會看到上一個人存在本機的題目');
    P.w.close();

    // 已經在做本機那份時，新資料回來不換題目；登出清掉本機資料
    P = await open('study.html', '', seed2, server);
    await sleep(30);
    const before = P.main().match(/假題目第 \d 題/)[0];
    P.w.document.querySelector('[data-opt="B"]').click();
    await sleep(DELAY + 300);
    assert.ok(P.main().includes(before) && /答錯了/.test(P.main()), '作答中的題目沒有被換掉');
    ok('已經開始作答：背景資料回來不會把題目換掉');
    await P.w.AUTH.logout();
    assert.ok(!Object.keys(P.w.localStorage).some(k => k.startsWith('study:c:')), '登出後本機讀書資料清掉');
    ok('登出會清掉本機的讀書資料');
    P.w.close();
  }

  // ---------- 研究論文 ----------
  {
    const R = { me: 'r3@example.com', admin: false, papers: [{ id: 'p1', title: '假論文：測試題目', st: '撰寫', ts: 1 }], data: [], ideas: [], dl: [], wins: [], cfg: {} };
    const server = (url, body) => common(url, body) || (body && body.action === 'rs.load' ? { ok: true, value: R } : { ok: true, value: null });
    let P = await open('research.html', '#papers', authSeed('r3@example.com'), server);
    const first = P.calls.find(c => c.what === 'rs.load');
    assert.ok(first && first.at < DELAY, '不用等登入設定就送出論文進度請求（' + (first && first.at) + 'ms）');
    await sleep(DELAY + 300);
    assert.ok(/假論文/.test(P.main()), '一次來回後就有論文');
    const seed = Object.assign(authSeed('r3@example.com'), { 'rs:cache': P.w.localStorage.getItem('rs:cache') });
    assert.ok(seed['rs:cache'], '論文目錄存進本機');
    P.w.close();
    R.papers.push({ id: 'p2', title: '假論文：第二篇', st: '投稿', ts: 2 });
    P = await open('research.html', '#papers', seed, server);
    await sleep(30);
    assert.ok(/假論文：測試題目/.test(P.main()) && !/載入中/.test(P.main()), '打開馬上看到上次的論文進度');
    await sleep(DELAY + 300);
    assert.ok(/第二篇/.test(P.main()), '背景讀到後換上最新的');
    ok('論文進度：再次打開馬上顯示，背景更新');
    await P.w.AUTH.logout();
    assert.ok(!P.w.localStorage.getItem('rs:cache'), '登出清掉論文目錄');
    ok('論文進度：登出清掉本機資料');
    P.w.close();
  }

  // ---------- 外科讀書 ----------
  {
    const card = (id, q) => ({ id, topic: '假主題', q, opts: ['甲', '乙', '丙', '丁'], ans: 'A', src: '假出處', box: null });
    const info = { total: 12, pass: 0.6, topics: [{ topic: '假主題', n: 12 }], cats: [], mockN: 50 };
    let deck = [card('f1', '假背題第一張'), card('f2', '假背題第二張')];
    const server = (url, body) => common(url, body) || (body && body.action === 'surg.info' ? { ok: true, value: info }
      : body && body.action === 'surg.flash' ? { ok: true, value: { list: deck, left: { unknown: 0, due: 0, fresh: 2 } } }
      : body && body.action === 'surg.mark' ? { ok: true, value: {} } : { ok: true, value: null });
    let P = await open('surg.html', '', authSeed('r3@example.com'), server);
    const first = P.calls.find(c => c.what === 'surg.info'), fl = P.calls.find(c => c.what === 'surg.flash');
    assert.ok(first && first.at < DELAY, '不用等登入設定就送出外科讀書請求（' + (first && first.at) + 'ms）');
    assert.ok(fl && fl.at < DELAY, '背題卡和概況一起送出，不用等概況回來（' + (fl && fl.at) + 'ms）');
    await sleep(DELAY + 300);
    assert.ok(P.w.localStorage.getItem('surg:c:surg:info') && P.w.localStorage.getItem('surg:c:surg:flash'), '概況和背題卡存進本機');
    ok('外科讀書：第一次打開兩個請求同時送出，結果存在本機');
    const seed = Object.assign(authSeed('r3@example.com'), { 'surg:c:surg:info': P.w.localStorage.getItem('surg:c:surg:info'), 'surg:c:surg:flash': P.w.localStorage.getItem('surg:c:surg:flash') });
    P.w.close();

    deck = [card('f3', '假背題第三張')];
    P = await open('surg.html', '', seed, server);
    await sleep(30);
    assert.ok(/假背題第一張/.test(P.main()) && !/載入/.test(P.main()), '打開馬上看到上次的背題卡');
    P.w.document.querySelector('[data-act="fyes"]').click();   // 背題途中新資料才到
    await sleep(DELAY + 300);
    assert.ok(/假背題第二張/.test(P.main()), '已經開始背就不被新資料打斷');
    assert.ok(!/假背題第一張/.test(P.w.localStorage.getItem('surg:c:surg:flash')), '背過的卡從本機拿掉');
    ok('外科讀書：再次打開馬上顯示，背到一半不會被打斷');
    await P.w.AUTH.logout();
    assert.ok(!Object.keys(P.w.localStorage).some(k => k.startsWith('surg:c:')), '登出清掉外科讀書本機資料');
    ok('外科讀書：登出清掉本機資料');
    P.w.close();

    P = await open('surg.html', '', Object.assign(authSeed('r4@example.com'), { 'surg:c:surg:info': seed['surg:c:surg:info'], 'surg:c:surg:flash': seed['surg:c:surg:flash'] }), server);
    await sleep(30);
    assert.ok(!/假背題第一張/.test(P.main()), '換帳號看不到別人存的背題卡');
    ok('外科讀書：別的帳號看不到');
    P.w.close();
  }
  console.log(`\n全部通過（${n} 項）`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
