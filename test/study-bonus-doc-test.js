// 測試專科讀書「加分」：產生官方附件4 Word 檔（study-bonus-doc.js 的 makeDoc）、貼論文自動帶入（lookup，用假的 PubMed／Crossref 回應）、
// 以及瀏覽器整頁操作（貼 PMID → 加入一筆、顯示算法 → 按「產生附件4」下載 Word）。全部假資料、不連網。
// 用法：node test/study-bonus-doc-test.js
const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const B = require('../study-bonus.js'), D = require('../study-bonus-doc.js');
const TPL = path.join(__dirname, '..', 'study', 'bonus-form-115.docx');
const inflate = u => zlib.inflateRawSync(u);
const text = x => (x.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map(t => t.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')).join('');
let n = 0; const ok = m => { n++; console.log('✓ ' + m); };

// 假的 PubMed／Crossref
const PUB = {
  '11111111': { title: 'Silodosin for distal ureteral stones: a randomized trial (fake).', fulljournalname: 'Urological Science', authors: [{ name: 'Lin CH' }, { name: 'Wang YT' }], pubdate: '2024 Mar', pubtype: ['Journal Article', 'Randomized Controlled Trial'], articleids: [{ idtype: 'doi', value: '10.1000/fake.1' }] },
  '22222222': { title: 'Fake review of BCG.', fulljournalname: 'European Urology', authors: [{ name: 'Chen A' }, { name: 'Lin CH' }, { name: 'Wu B' }], pubdate: '2017', pubtype: ['Journal Article', 'Review'], articleids: [] },
  '33333333': { title: 'A fake case.', source: 'Urol Case Rep', authors: [{ name: 'Lin CH' }], pubdate: '2025', pubtype: ['Case Reports'], articleids: [] }
};
const res = (o, st) => ({ ok: (st || 200) < 300, status: st || 200, json: async () => o });
const fakeFetch = async u => {
  u = String(u);
  if (/esummary/.test(u)) { const id = u.match(/id=(\d+)/)[1]; return res({ result: PUB[id] ? { [id]: PUB[id] } : { [id]: { error: 'x' } } }); }
  if (/esearch/.test(u)) {
    const t = decodeURIComponent(u.match(/term=([^&]*)/)[1]);
    const id = /10\.1000\/fake\.1\[doi\]/.test(t) ? '11111111' : /review of BCG/i.test(t) ? '22222222' : '';
    return res({ esearchresult: { idlist: id ? [id] : [] } });
  }
  if (/crossref/.test(u)) return res({ message: { title: ['Crossref only paper'], 'container-title': ['Journal of Fake Urology'], author: [{ family: 'Lin', given: 'Chih-Hung' }], type: 'journal-article', issued: { 'date-parts': [[2023, 5]] } } });
  return res({}, 404);
};

(async () => {
  // ---- zip ----
  const files = await D.unzip(new Uint8Array(fs.readFileSync(TPL)), inflate);
  assert.ok(files.find(f => f.name === 'word/document.xml'));
  const again = await D.unzip(D.zip(files), inflate);
  assert.deepStrictEqual(again.map(f => f.name), files.map(f => f.name));
  assert.ok(Buffer.from(again[2].data).equals(Buffer.from(files[2].data)));
  assert.strictEqual(D.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  ok('docx 讀寫：解開再包回去內容不變');

  // ---- 填表 ----
  const st = B.defaults(); st.name = '王小明';
  st.items = [
    { sec: 'journal', kind: 0, cat: 0, authors: 1, title: 'Paper A <fake>', jname: 'Urological Science', page: 'P.1-5' },
    { sec: 'journal', kind: 1, cat: 1, authors: 2, cofirst: true, title: 'Review B', jname: 'BJU International', page: 'P.6' },
    { sec: 'intl', mode: 1, title: 'Poster C', year: '2025/4', place: 'Las Vegas', page: 'P.7' },
    { sec: 'intl', mode: 0, video: true, title: 'Video D', meet: 'AUA 2025', half: true },
    { sec: 'local', mode: 0, title: 'Oral E', meet: 'TUA 年會', year: '2025', place: '台北' },
    { sec: 'local', mode: 1, title: 'Poster F', meet: 'TUA 年會', year: '2025' }];
  const out = await D.makeDoc(new Uint8Array(fs.readFileSync(TPL)), st, B, inflate);
  const got = await D.unzip(out, inflate), xml = new TextDecoder().decode(got.find(f => f.name === 'word/document.xml').data);
  const tbls = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g), rows = t => (t.match(/<w:tr[ >][\s\S]*?<\/w:tr>/g) || []).map(text);
  assert.strictEqual(tbls.length, 5);
  assert.deepStrictEqual(rows(tbls[0]), [rows(tbls[0])[0], '1Paper A <fake>Urological Science2.UROLOGICAL SCIENCE1.原著論文否P.1-53', '2Review BBJU International1.SCI2.文獻回顧是P.60.67', '分項原始加分總分3.67']);
  assert.ok(/&lt;fake&gt;/.test(xml), '特殊字元要跳脫');
  assert.deepStrictEqual(rows(tbls[1]).slice(1), ['1Poster CAUA2025/4Las Vegas2.討論式海報P.71.5', '2Video D（與期刊發表同一篇，會議分數折半）AUA 20253.影片發表1', '分項原始加分總分2.5']);
  assert.deepStrictEqual(rows(tbls[2]).slice(1), ['1', '分項原始加分總分0'], '沒有資料：留一列空白、不留「不敷使用」');
  assert.deepStrictEqual(rows(tbls[3]).slice(1), ['1Oral ETUA 年會2025台北1.口頭報告0.3', '2Poster FTUA 年會20252.討論式海報0.2', '分項原始加分總分0.5']);
  assert.deepStrictEqual(rows(tbls[4]).slice(1), ['壹、期刊投稿3.67無上限3.67', '貳、國際（AUA、EAU）會議2.5無上限2.5', '參、其它國際會議0３分0', '肆、國內會議0.50.4', 'Total（筆試加分上限10分）6.57']);
  assert.ok(!/w14:paraId="([^"]+)"[\s\S]*w14:paraId="\1"/.test(xml.slice(xml.indexOf(tbls[0]), xml.indexOf(tbls[0]) + tbls[0].length)), '複製的列不留重複 paraId');
  const hdr = new TextDecoder().decode(got.find(f => /header/.test(f.name)).data);
  assert.ok(/考生姓名：<\/w:t><\/w:r><w:r[^>]*>(?:<w:rPr>[\s\S]*?<\/w:rPr>)?<w:t[^>]*>王小明</.test(hdr), '頁首寫上考生姓名');
  ok('附件4：四個表逐筆填好、分項總分、自評加分表、頁首姓名');
  await assert.rejects(D.makeDoc(D.zip([{ name: 'a.txt', data: 'x' }]), st, B, inflate), /不是附件4/);
  ok('不是附件4 的檔會說清楚');

  // ---- 貼論文 ----
  assert.deepStrictEqual(D.parseRef('https://doi.org/10.1016/j.eururo.2025.01.001.'), { doi: '10.1016/j.eururo.2025.01.001' });
  assert.deepStrictEqual(D.parseRef('https://pubmed.ncbi.nlm.nih.gov/12345678/'), { pmid: '12345678' });
  assert.deepStrictEqual(D.parseRef('PMID: 12345678'), { pmid: '12345678' });
  assert.deepStrictEqual(D.parseRef('  A study of  stones '), { q: 'A study of stones' });
  assert.ok(D.parseRef('https://example.com/x').url);
  assert.strictEqual(D.catOf(['Journal Article', 'Review']), 1); assert.strictEqual(D.catOf(['Case Reports']), 4);
  assert.strictEqual(D.catOf(['Letter']), 3); assert.strictEqual(D.catOf(['Editorial']), 5); assert.strictEqual(D.catOf(['Journal Article']), 0);
  assert.strictEqual(D.authorPos(['Chen A', 'Lin CH'], 'Lin CH'), 2); assert.strictEqual(D.authorPos(['Lin CH'], 'lin c'), 1); assert.strictEqual(D.authorPos(['Lin CH'], 'Wang'), 0);
  ok('認得 DOI、PMID、PubMed 網址、篇名；文章類型對應論著類別；找自己的作者順序');

  let o = await D.lookup('https://pubmed.ncbi.nlm.nih.gov/11111111/', fakeFetch);
  assert.strictEqual(o.title, 'Silodosin for distal ureteral stones: a randomized trial (fake)');
  assert.strictEqual(o.kind, 0, 'Urological Science 直接是前 34%'); assert.strictEqual(o.cat, 0); assert.strictEqual(o.year, '2024');
  o = await D.lookup('10.1000/fake.1', fakeFetch); assert.strictEqual(o.pmid, '11111111', 'DOI 先找 PubMed');
  o = await D.lookup('Fake review of BCG', fakeFetch); assert.strictEqual(o.cat, 1); assert.strictEqual(o.kind, null, '其他期刊 JCR 要自己選');
  o = await D.lookup('doi 10.2000/only.crossref', fakeFetch); assert.strictEqual(o.journal, 'Journal of Fake Urology'); assert.deepStrictEqual(o.authors, ['Lin CH']);
  await assert.rejects(D.lookup('nothing matches this', fakeFetch), /找不到/);
  ok('貼 PMID／DOI／篇名查 PubMed，PubMed 沒有改查 Crossref');

  // ---- 瀏覽器整頁 ----
  let chromium; try { ({ chromium } = require('playwright')); } catch (e) { console.log('（沒有 playwright，略過瀏覽器測試）'); return done(); }
  const browser = await chromium.launch(), page = await browser.newPage({ acceptDownloads: true });
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.protocol === 'file:') return route.continue();
    if (u.hostname === 'cdn.jsdelivr.net' && /bonus-form-115\.docx$/.test(u.pathname)) return route.fulfill({ body: fs.readFileSync(TPL), contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' } });
    if (u.hostname === 'eutils.ncbi.nlm.nih.gov' || u.hostname === 'api.crossref.org') { const r = await fakeFetch(u.href); return route.fulfill({ status: r.status, contentType: 'application/json', body: JSON.stringify(await r.json()), headers: { 'access-control-allow-origin': '*' } }); }
    if (u.hostname === 'script.google.com') return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: false, err: 'fake' }) });
    return route.abort();
  });
  await page.addInitScript(() => { window.confirm = () => true; window.__alerts = []; window.alert = m => window.__alerts.push(m);
    const c = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl = this.download; return c.call(this); }; });
  await page.goto('file://' + path.join(__dirname, '..', 'study.html') + '#bonus');
  await page.waitForSelector('text=貼上論文自動帶入');
  await page.fill('[data-b=name]', '測試醫師'); await page.press('[data-b=name]', 'Tab');
  await page.fill('[data-b=ename]', 'Lin CH'); await page.press('[data-b=ename]', 'Tab');
  await page.fill('#bref', 'https://pubmed.ncbi.nlm.nih.gov/11111111/\nFake review of BCG\nnothing matches this');
  await page.click('[data-b=ref]');
  await page.waitForSelector('text=加入 2 篇');
  const body = await page.textContent('#main');
  assert.ok(/1 筆沒加/.test(body), '查不到的列出來');
  assert.ok(/JCR 前 34%（含 Urological Science） × 原著論文 3 分 ＝ 3 分/.test(body), '顯示算法：' + body.slice(0, 600));
  assert.ok(/✓ 第一作者/.test(body) && /最後作者|第 2 作者/.test(body), '作者順序');
  assert.ok(/2017 年發表，可能超過筆試前 5 年/.test(body), '超過 5 年提醒');
  assert.ok(/JCR 分級要自己確認/.test(body), '非 Urological Science 要確認 JCR');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  ok('瀏覽器：貼 PMID 與篇名一次加入兩篇，顯示算法、作者順序、年份與 JCR 提醒');

  await page.fill('#bref', '11111111'); await page.click('[data-b=ref]');
  await page.waitForSelector('text=已經有了');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-b=doc]')]);
  assert.strictEqual(await page.evaluate(() => window.__dl), '附件4_論文發表清單及自評分數表_測試醫師.docx', '檔名（file:// 下 Chromium 不給建議檔名，改看 download 屬性）');
  const dxml = new TextDecoder().decode((await D.unzip(new Uint8Array(fs.readFileSync(await dl.path())), inflate)).find(f => f.name === 'word/document.xml').data);
  assert.ok(/Silodosin for distal ureteral stones/.test(dxml) && /European Urology/.test(dxml), '下載的 Word 有剛加入的論文');
  assert.deepStrictEqual(await page.evaluate(() => window.__alerts), []);
  assert.deepStrictEqual(errs, []);
  ok('瀏覽器：重複的論文不再加；按「產生附件4」下載填好的 Word');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
function done() { console.log('\n全部通過（' + n + ' 項）'); }
