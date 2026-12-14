// 測試專科讀書「讀書室」分頁（study.html 的 NotebookLM 筆記本連結）：網址檢查、病歷號擋下、合併與刪除，加上瀏覽器整頁操作。
// 全部是假資料，Apps Script 由測試攔截回應，不連網。用法：node test/study-nb-test.js
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const file = path.join(__dirname, '..', 'study.html');
const html = fs.readFileSync(file, 'utf8');
let n = 0;
const ok = name => { n++; console.log('✓ ' + name); };

// ---------- 純函式（/* ==NB== */ 區段）----------
const src = html.slice(html.indexOf('/* ==NB== */'), html.indexOf('/* ==NB end== */'));
assert.ok(src.length > 200, '找不到 NB 區段');
const C = { URL }; vm.createContext(C); vm.runInContext(src + '\nthis.nbUrl=nbUrl;this.nbBad=nbBad;this.nbMerge=nbMerge;', C);

assert.strictEqual(C.nbUrl(' https://notebooklm.google.com/notebook/abc-123 '), 'https://notebooklm.google.com/notebook/abc-123');
assert.strictEqual(C.nbUrl('http://notebooklm.google.com/notebook/x'), '', '要 https');
assert.strictEqual(C.nbUrl('https://notebooklm.google.com.evil.example/x'), '', '假網域');
assert.strictEqual(C.nbUrl('https://drive.google.com/file/d/x'), '', '只收 NotebookLM');
assert.strictEqual(C.nbUrl('javascript:alert(1)'), '');
assert.strictEqual(C.nbUrl(''), '');
ok('只收 https 的 NotebookLM 網址');

assert.ok(C.nbBad('個案 1234567 討論'), '7 位數字');
assert.ok(C.nbBad('病歷號 12-345'), '病歷號字樣');
assert.strictEqual(C.nbBad('EAU 2026 指引'), '');
ok('名稱、說明擋病歷號樣式');

{
  const now = Date.now();
  const a = { list: [{ id: 'a', title: '舊', ts: 1, ord: 1 }, { id: 'b', title: 'B', ts: 5, ord: 2 }] };
  const b = { list: [{ id: 'a', title: '新', ts: 2, ord: 1 }, { id: 'c', title: 'C', ts: 3, ord: 3 }, { id: 'old', del: 1, ts: now - 200 * 864e5 }, { id: 'b', del: 1, ts: now }] };
  const m = C.nbMerge(a, b);
  assert.deepStrictEqual([...m.list.map(x => x.id)], ['a', 'b', 'c']);
  assert.strictEqual(m.list[0].title, '新', '較新的覆蓋');
  assert.strictEqual(m.list[1].del, 1, '刪除留墓碑');
  assert.ok(!m.list.some(x => x.id === 'old'), '180 天前的墓碑清掉');
  ok('合併：新的覆蓋舊的、刪除留墓碑');
}

// ---------- 瀏覽器整頁 ----------
(async () => {
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('（沒有 playwright，略過瀏覽器測試）'); console.log(`\n全部通過（${n} 項）`); return; }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  let store = null; const posts = [];
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.protocol === 'file:') return route.continue();
    if (u.hostname !== 'script.google.com') return route.abort();
    const J = v => route.fulfill({ contentType: 'application/json', body: JSON.stringify(v) });
    if (route.request().method() === 'POST') {
      const b = JSON.parse(route.request().postData());
      if (b.key) { posts.push(b); store = b.value; return J({ ok: true }); }
      return J({ ok: false, err: 'fake' });
    }
    const p = u.searchParams;
    if (p.get('action') === 'authcfg') return J({ ok: true, value: { on: true, client: 'fake' } });
    if (p.get('action') === 'me') return J({ ok: true, value: { email: 'tester@example.com', name: '測試' } });
    if (p.get('key') === 'study/notebooks') return J({ ok: true, value: store });
    return J({ ok: false, err: 'fake' });
  });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1');
      localStorage.setItem('or:auth', JSON.stringify({ token: 'sess1', me: { email: 'tester@example.com', name: '測試' }, exp: Date.now() + 864e5 })); }
    window.confirm = () => true; window.__alerts = []; window.alert = m => window.__alerts.push(m);
  });
  await page.goto('file://' + file + '#nb');
  await page.waitForSelector('text=還沒有筆記本');
  assert.ok(await page.isVisible('text=泌尿腫瘤'), '空的時候列建議主題');
  assert.ok(await page.isVisible('nav >> text=讀書室'), '分頁列有讀書室');
  ok('空的讀書室：建議主題與新增按鈕');

  await page.click('[data-nb=new]');
  await page.fill('#nbt', '泌尿腫瘤指引'); await page.fill('#nbg', 'EAU'); await page.fill('#nbu', 'https://example.com/x');
  await page.click('[data-nb=save]');
  assert.match((await page.evaluate(() => window.__alerts)).pop(), /NotebookLM/);
  await page.fill('#nbu', 'https://notebooklm.google.com/notebook/fake-1');
  await page.fill('#nbd', '個案 7654321');
  await page.click('[data-nb=save]');
  assert.match((await page.evaluate(() => window.__alerts)).pop(), /病歷號/);
  await page.fill('#nbd', '前列腺癌、膀胱癌');
  await page.click('[data-nb=save]');
  assert.match((await page.evaluate(() => window.__alerts)).pop(), /病人資料/, '沒勾確認不能存');
  assert.strictEqual(posts.length, 0, '檢查沒過不送出');
  await page.check('#nbok'); await page.click('[data-nb=save]');
  await page.waitForSelector('text=開啟筆記本');
  assert.strictEqual(store.list.length, 1);
  assert.strictEqual(store.list[0].url, 'https://notebooklm.google.com/notebook/fake-1');
  assert.strictEqual(posts[0].sess, 'sess1', '帶登入');
  assert.strictEqual(await page.getAttribute('a:has-text("開啟筆記本")', 'href'), 'https://notebooklm.google.com/notebook/fake-1');
  ok('新增：擋非 NotebookLM 網址、病歷號、沒勾確認；存進 study/notebooks');

  await page.screenshot({ path: process.env.SHOT || path.join(require('os').tmpdir(), 'study-nb.png'), fullPage: true });

  // 別人同時新增了一本 → 存的時候不會蓋掉
  store.list.push({ id: 'other', title: '結石與內視鏡', url: 'https://notebooklm.google.com/notebook/fake-2', ts: Date.now(), ord: Date.now() });
  await page.click('[data-nb=edit]'); await page.fill('#nbt', '泌尿腫瘤（2026）'); await page.check('#nbok'); await page.click('[data-nb=save]');
  await page.waitForSelector('text=泌尿腫瘤（2026）');
  assert.ok(await page.isVisible('text=結石與內視鏡'), '先讀最新的再存');
  assert.strictEqual(store.list.length, 2);
  await page.click('.card:has-text("泌尿腫瘤（2026）") [data-nb=edit]'); await page.click('[data-nb=del]');
  await page.waitForSelector('text=泌尿腫瘤（2026）', { state: 'detached' });
  assert.strictEqual(store.list.find(x => x.title === '泌尿腫瘤（2026）').del, 1);
  ok('修改、刪除：先讀最新的合併，刪除留墓碑');

  // 資料被改成奇怪的網址：不顯示
  store.list.push({ id: 'bad', title: '壞連結', url: 'javascript:alert(1)', ts: Date.now() });
  await page.reload(); await page.waitForSelector('text=結石與內視鏡');
  assert.ok(!(await page.isVisible('text=壞連結')), '非 NotebookLM 網址不顯示');
  ok('同步資料裡的非 NotebookLM 網址不顯示');

  // 勾對應主題：存進 topics；解析下面的「到這本追問」只出現在同主題
  await page.click('.card:has-text("結石與內視鏡") [data-nb=edit]');
  await page.check('.nbtp[value="結石"]'); await page.check('#nbok'); await page.click('[data-nb=save]');
  await page.waitForSelector('text=對應：結石');
  assert.deepStrictEqual(store.list.find(x => x.id === 'other').topics, ['結石']);
  const links = await page.evaluate(() => [nbLinks('結石'), nbLinks('外傷')]);
  assert.ok(/到「結石與內視鏡」NotebookLM 追問/.test(links[0]) && /fake-2/.test(links[0]), links[0]);
  assert.strictEqual(links[1], '', '別的主題不出現');
  ok('對應主題：解析下面出現同主題的 NotebookLM 追問連結');

  assert.deepStrictEqual(errs, [], '沒有 JS 錯誤');
  await browser.close();
  console.log(`\n全部通過（${n} 項）`);
})().catch(e => { console.error(e); process.exit(1); });
