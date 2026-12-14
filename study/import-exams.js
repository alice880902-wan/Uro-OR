#!/usr/bin/env node
// 考古題匯入工具（本機執行；程式放 repo，**考題內容不放 repo**，只放在你的私人題庫試算表）。
// 用法：先把考卷 PDF 轉成文字：  pdftotext -layout 110年.pdf 110.txt
//   node study/import-exams.js 輸出.csv exam:110:110.txt exam:111:111.txt exam:110f:110釋疑後.txt bank:108題庫.txt
//   exam:年度:檔案   年度考卷（年度後面加 f＝釋疑後版本，例如 110f）
//   bank:檔案        108 年考古題庫（每題有 答案／年度／類別／參考資料）
//   --personal       輸出「個人題庫格式」（網站「題庫」分頁上傳用，只有你自己看得到），不加＝管理者匯入公用題庫試算表用
// 輸出的 CSV 欄位和題庫試算表「題目」分頁的前 19 欄一樣，匯入到「題目」分頁最後（檔案 → 匯入 → 附加到工作表）。
// 規格見 study/規格.md 4B；說明見 study/開發說明.md「考古題匯入」。測試：node test/study-import-test.js（假資料）。
const fs = require('fs');

// 學會 12 類與題號區間（規格 1.1，109～112 年一致；1–120 新題、121–150 考古題）
const CATS = [['結石', 1, 12], ['前列腺疾病含癌症', 13, 24], ['腎臟／輸尿管／膀胱腫瘤', 25, 37], ['腎上腺＆外生殖器腫瘤', 38, 46], ['生理解剖', 47, 55], ['排尿功能障礙＆女性泌尿', 56, 68],
  ['男性學（含生殖）', 69, 80], ['小兒泌尿', 81, 89], ['移植', 90, 96], ['感染', 97, 104], ['手術及併發症', 105, 114], ['外傷', 115, 120]];
const UNSURE_YEARS = ['109'];   // 109 年題號邊界略有不同：類別標「待確認」
const HEADER = ['id', '類型', '章號', '章名', '主題', '題目', '選項', '答案', '解析', '頁碼', '來源', '建立日期', '狀態', '待查原因', '年度', '原題號', '區段', '出現年度', '釋疑'];

function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('00000000' + h.toString(16)).slice(-8); }
const norm = s => String(s || '').replace(/[\s　，。、；：？！,.;:?!()（）「」『』"'\-—_]/g, '');
const dedupKey = q => norm(q).slice(0, 30);

// 依題號找類別與區段
function catOfNo(no, year) {
  if (no >= 121) return { zone: '考古題', cat: '' };
  if (UNSURE_YEARS.indexOf(String(year).replace(/f$/, '')) >= 0) return { zone: '新題', cat: '待確認' };
  const c = CATS.find(x => no >= x[1] && no <= x[2]);
  return { zone: '新題', cat: c ? c[0] : '待確認' };
}
// 108 年題庫的類別文字 → 12 類（對不上標待確認）
function catNorm(t) {
  t = String(t || '');
  const hit = CATS.find(c => t.indexOf(c[0]) >= 0);
  if (hit) return hit[0];
  const R = [[/結石/, '結石'], [/前列腺|攝護腺|BPH/, '前列腺疾病含癌症'], [/腎上腺|外生殖|睪丸|陰莖/, '腎上腺＆外生殖器腫瘤'], [/腫瘤|膀胱癌|腎癌|UTUC/, '腎臟／輸尿管／膀胱腫瘤'],
    [/生理|解剖/, '生理解剖'], [/排尿|女性|尿失禁/, '排尿功能障礙＆女性泌尿'], [/男性|不孕|生殖/, '男性學（含生殖）'], [/小兒|兒童/, '小兒泌尿'], [/移植/, '移植'], [/感染/, '感染'], [/手術|併發症/, '手術及併發症'], [/外傷/, '外傷']];
  const r = R.find(x => x[0].test(t));
  return r ? r[1] : '待確認';
}

// 把整份文字切成每題一塊：行首「題號.」且題號是前一題 +1 才算新題（避免選項裡的數字被誤切）
function splitBlocks(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let cur = null, next = 1;
  lines.forEach(line => {
    const m = line.match(/^\s*(\d{1,3})\s*\\?[.、．)）]\s*(.*)$/);
    if (m && +m[1] === next) { if (cur) blocks.push(cur); cur = { no: +m[1], lines: [m[2]] }; next++; }
    else if (cur) cur.lines.push(line);
  });
  if (cur) blocks.push(cur);
  return blocks;
}

// Word 檔 Symbol／Wingdings 字型的字元（私用區）→ 一般字元（和 Study.gs 的 STUDY_PUA 一樣）
const PUA = { '\uf061': 'α', '\uf062': 'β', '\uf067': 'γ', '\uf064': 'δ', '\uf044': 'Δ', '\uf06d': 'μ', '\uf0b3': '≥', '\uf0a3': '≤', '\uf0b1': '±', '\uf0b4': '×', '\uf0e0': '→', '\uf0e8': '→', '\uf022': '→', '\uf0ae': '→' };
function fixPua(s) { return String(s || '').replace(/[\ue000-\uf8ff]/g, c => PUA[c] || ''); }
// 答案：A、或更正後的「A or C」→「A/C」（任一個都算對）；送分、超出選項數 → 空白（標待查）
function ansNorm(raw, n) {
  const t = String(raw || '').toUpperCase().replace(/[Ａ-Ｅ]/g, c => 'ABCDE'[c.charCodeAt(0) - 0xFF21]).replace(/\s*(OR|或|\/|,|，|、|\s)\s*/g, '');
  if (!/^[A-E]{1,4}$/.test(t)) return '';
  const L = Array.from(new Set(t.split(''))).sort();
  return L.every(x => 'ABCDE'.indexOf(x) < (n || 5)) ? L.join('/') : '';
}

// 一題的文字 → { answer, q, opts, meta }（選項 (A)～(E) 依序找；答案字母在題號後面或「答案：」）
function parseBlock(b) {
  let t = b.lines.join('\n');
  let answer = '';
  const meta = {};
  // 題庫格式的 答案／年度／類別／參考資料
  const grab = (re) => { const m = t.match(re); if (m) { t = t.replace(m[0], '\n'); return m[1].trim(); } return ''; };
  const a2 = grab(/答案\s*[:：]?\s*([A-E]|送分|全給分|＊|\*)/);
  meta.year = grab(/年度\s*[:：]?\s*(\d{2,3})/);
  meta.cat = grab(/類別\s*[:：]?\s*([^\s　]+)/);
  meta.ref = grab(/參考(?:資料)?\s*[:：]?\s*([^\n]+)/);
  t = t.replace(/^\s+/, '');
  const m1 = t.match(/^[(（]\s*([A-E]|送分|全給分|＊|\*)\s*[)）]\s*/) || t.match(/^([A-EＡ-Ｅ](?:\s+or\s+[A-E])*|送分|全給分)(?=\s+[^\s(（])\s*/);
  if (m1) { answer = m1[1].replace(/[Ａ-Ｅ]/, c => 'ABCDE'[c.charCodeAt(0) - 0xFF21]); t = t.slice(m1[0].length); }
  if (!answer && a2) answer = a2;
  // 選項：依序找 (A)(B)(C)(D)(E)
  const pos = [];
  let from = 0;
  for (const L of 'ABCDE') {
    const re = new RegExp('[(（]\\s*' + L + '\\s*[)）]');
    const m = re.exec(t.slice(from));
    if (!m) break;
    pos.push(from + m.index);
    from = from + m.index + m[0].length;
  }
  let q = t, opts = [];
  if (pos.length >= 2) {
    q = t.slice(0, pos[0]);
    opts = pos.map((p, i) => t.slice(p, i + 1 < pos.length ? pos[i + 1] : t.length).replace(/^[(（]\s*[A-E]\s*[)）]\s*/, ''));
  }
  const clean = s => fixPua(s).replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return { no: b.no, answer: ansNorm(answer, opts.length), ansRaw: answer, q: clean(q), opts: opts.map(clean), meta: meta };
}

// 年度考卷：year 例如 '110' 或 '110f'（釋疑後）
function parseExam(text, year) {
  const y = String(year).replace(/f$/, ''), final = /f$/.test(year);
  return splitBlocks(text).map(parseBlock).map(p => {
    const c = catOfNo(p.no, y);
    return { year: y, no: p.no, zone: c.zone, cat: c.cat, q: p.q, opts: p.opts, answer: p.answer, ansRaw: p.ansRaw, exp: '', src: '考古題 ' + y, final: final };
  });
}
// 108 年考古題庫：年度、類別、參考資料都在每題裡
function parseBank(text) {
  return splitBlocks(text).map(parseBlock).map(p => ({ year: p.meta.year || '108', no: p.no, zone: '考古題', cat: catNorm(p.meta.cat), q: p.q, opts: p.opts, answer: p.answer, ansRaw: p.ansRaw,
    exp: p.meta.ref ? '參考資料：' + p.meta.ref : '', src: '考古題 ' + (p.meta.year || '108') + '（108 考古題庫）', final: false }));
}

// 去重：題目前 30 字相同視為同一題，保留最新年度（同年度釋疑後優先），記錄出現年度
function dedupe(items) {
  const g = {}, order = [];
  items.forEach(it => {
    const k = dedupKey(it.q);
    if (!k) return;
    (g[k] = g[k] || (order.push(k), [])).push(it);
  });
  return order.map(k => {
    const L = g[k];
    const best = L.slice().sort((a, b) => (+b.year - +a.year) || ((b.final ? 1 : 0) - (a.final ? 1 : 0)))[0];
    const years = Array.from(new Set(L.map(x => x.year))).sort((a, b) => a - b);
    const exp = best.exp || (L.find(x => x.exp) || {}).exp || '';
    // 考古題區（121～150）沒有類別：同一題在別的年度出在新題區，就沿用那邊的類別
    const cat = (best.cat && best.cat !== '待確認') ? best.cat : ((L.find(x => x.cat && x.cat !== '待確認') || {}).cat || best.cat);
    return Object.assign({}, best, { years: years, exp: exp, cat: cat, disputed: L.some(x => x.final) });
  });
}

// → 題庫「題目」分頁的列（前 19 欄）
function toRow(it, date) {
  const bad = !it.answer || it.opts.length < 2 || !it.q;
  const reason = !it.q ? '沒讀到題目' : it.opts.length < 2 ? '選項沒切出來' : !it.answer ? (it.ansRaw ? '答案是「' + it.ansRaw + '」（送分／更正）' : '沒讀到答案') : it.cat === '待確認' ? '類別待確認' : '';
  return ['ex-' + hash(dedupKey(it.q)), 'mcq', '', '', it.cat, it.q, JSON.stringify(it.opts), it.answer, it.exp, '', it.src, date, bad ? '待查' : '啟用', reason,
    it.year, it.no, it.zone, it.years.join(','), it.disputed ? '是' : '否'];
}

const csvCell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
const toCsv = rows => '﻿' + [HEADER].concat(rows).map(r => r.map(csvCell).join(',')).join('\n') + '\n';

function summary(items, rows) {
  const by = {};
  items.forEach(i => { by[i.year] = (by[i.year] || 0) + 1; });
  return `共 ${rows.length} 題（去重前 ${items.length}）｜各年度：${Object.keys(by).sort().map(y => y + ' 年 ' + by[y]).join('、')}｜待查 ${rows.filter(r => r[12] === '待查').length}（看「待查原因」欄）｜類別待確認 ${rows.filter(r => r[4] === '待確認').length}`;
}

// 個人題庫格式（網站「題庫」分頁上傳用）：題目,A,B,C,D,E,答案,主題,年度,題號,解析,來源
function toPersonal(items) {
  const H = ['題目', 'A', 'B', 'C', 'D', 'E', '答案', '主題', '年度', '題號', '解析', '來源'];
  const rows = items.map(it => [it.q, it.opts[0] || '', it.opts[1] || '', it.opts[2] || '', it.opts[3] || '', it.opts[4] || '', it.answer || it.ansRaw || '',
    it.cat === '待確認' ? '' : it.cat, it.year, it.no, it.exp, it.src]);
  return '﻿' + [H].concat(rows).map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

function run(out, specs, date, personal) {
  let items = [];
  specs.forEach(sp => {
    const m = sp.match(/^(exam|bank):(?:(\d{2,3}f?):)?(.+)$/);
    if (!m) throw new Error('參數格式不對：' + sp + '（exam:110:檔案 或 bank:檔案）');
    const text = fs.readFileSync(m[3], 'utf8');
    if (m[1] === 'exam') { if (!m[2]) throw new Error('exam 要寫年度：exam:110:檔案'); items = items.concat(parseExam(text, m[2])); }
    else items = items.concat(parseBank(text));
  });
  const dd = dedupe(items);
  const rows = dd.map(i => toRow(i, date));
  fs.writeFileSync(out, personal ? toPersonal(dd) : toCsv(rows));
  return summary(items, rows);
}

module.exports = { toPersonal, CATS, HEADER, catOfNo, catNorm, splitBlocks, parseBlock, parseExam, parseBank, dedupe, toRow, toCsv, run };

if (require.main === module) {
  const personal = process.argv.indexOf('--personal') >= 0;
  const a = process.argv.slice(2).filter(x => x !== '--personal');
  if (a.length < 2) { console.error('用法：node study/import-exams.js 輸出.csv exam:110:110.txt [exam:110f:…] [bank:108.txt]\n（先用 pdftotext -layout 把 PDF 轉成文字）'); process.exit(1); }
  console.log(run(a[0], a.slice(1), new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10), personal));
}
