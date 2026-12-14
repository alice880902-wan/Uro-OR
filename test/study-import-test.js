// 測試考古題匯入工具（study/import-exams.js）：只用假的題目，不放真實考題。用法：node test/study-import-test.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const X = require('../study/import-exams.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('✓ ' + name); };

// 假的年度考卷（pdftotext -layout 的樣子）：題號後面接答案字母，選項 (A)～(E)，有的選項在同一行、有的分行
const EXAM = `
 111 年專科醫師筆試   泌尿科
 1. (B) 這是第一題假題目，關於測試用的虛構疾病甲，
       下列何者最適當？
    (A) 選項甲一   (B) 選項乙一   (C) 選項丙一
    (D) 選項丁一   (E) 選項戊一
 2. (E) 假題目二，數字 3. 5 mm 的虛構結構。
    (A) 一
    (B) 二
    (C) 三
    (D) 四
    (E) 五
 3. 　C　假題目三，答案字母沒有括號。
    (A) 甲 (B) 乙 (C) 丙 (D) 丁 (E) 戊
 4. (送分) 假題目四，後來更正送分。
    (A) 甲 (B) 乙 (C) 丙 (D) 丁 (E) 戊
`;
const BANK = `
1. 這是第一題假題目，關於測試用的虛構疾病甲，下列何者最適當？
(A) 選項甲一 (B) 選項乙一 (C) 選項丙一 (D) 選項丁一 (E) 選項戊一
答案：B  年度：106  類別：結石  參考資料：假書 第 9 章
2. 只在題庫裡的假題目五？
(A) 甲 (B) 乙 (C) 丙 (D) 丁
答案：D  年度：105  類別：攝護腺癌  參考資料：假指引
`;

t('切題：題號要接續，選項裡的數字不會被當成新題', () => {
  const B = X.splitBlocks(EXAM);
  assert.deepStrictEqual(B.map(b => b.no), [1, 2, 3, 4]);
});

t('年度考卷：答案、選項（同行或分行）、題幹換行合併、送分', () => {
  const L = X.parseExam(EXAM, '111');
  assert.strictEqual(L.length, 4);
  assert.deepStrictEqual([L[0].answer, L[0].opts.length, L[0].q], ['B', 5, '這是第一題假題目，關於測試用的虛構疾病甲， 下列何者最適當？']);
  assert.deepStrictEqual(L[0].opts, ['選項甲一', '選項乙一', '選項丙一', '選項丁一', '選項戊一']);
  assert.deepStrictEqual([L[1].answer, L[1].opts], ['E', ['一', '二', '三', '四', '五']]);
  assert.strictEqual(L[2].answer, 'C');
  assert.deepStrictEqual([L[3].answer, L[3].ansRaw], ['', '送分']);
});

t('類別與區段：1–120 依題號區間、121 以後是考古題、109 年標待確認', () => {
  assert.deepStrictEqual([X.catOfNo(1, '110'), X.catOfNo(12, '110'), X.catOfNo(13, '110')].map(c => c.cat), ['結石', '結石', '前列腺疾病含癌症']);
  assert.deepStrictEqual([X.catOfNo(120, '110'), X.catOfNo(121, '110')], [{ zone: '新題', cat: '外傷' }, { zone: '考古題', cat: '' }]);
  assert.strictEqual(X.catOfNo(5, '109').cat, '待確認');
  assert.strictEqual(X.catOfNo(5, '109f').cat, '待確認');
  assert.strictEqual(X.catNorm('攝護腺癌'), '前列腺疾病含癌症'); assert.strictEqual(X.catNorm('結石'), '結石'); assert.strictEqual(X.catNorm('亂寫'), '待確認');
});

t('108 題庫：答案／年度／類別／參考資料對應欄位', () => {
  const L = X.parseBank(BANK);
  assert.deepStrictEqual([L[0].answer, L[0].year, L[0].cat, L[0].exp, L[0].zone], ['B', '106', '結石', '參考資料：假書 第 9 章', '考古題']);
  assert.deepStrictEqual([L[1].answer, L[1].cat, L[1].opts.length], ['D', '前列腺疾病含癌症', 4]);
});

t('去重：前 30 字相同算同一題，留最新年度、記錄出現年度、釋疑後優先', () => {
  const items = X.parseExam(EXAM, '111').concat(X.parseBank(BANK), X.parseExam(EXAM, '111f'));
  const D = X.dedupe(items);
  assert.strictEqual(D.length, 5, '4 題＋題庫獨有 1 題，第一題重複合併');
  const first = D.find(d => /第一題假題目/.test(d.q));
  assert.deepStrictEqual(first.years, ['106', '111']); assert.strictEqual(first.year, '111'); assert.strictEqual(first.disputed, true);
  assert.ok(first.exp.indexOf('假書') >= 0, '題庫的參考資料補進解析');
});

t('輸出列：19 欄、id 穩定、答案不明的標待查、CSV 可被讀回', () => {
  const D = X.dedupe(X.parseExam(EXAM, '111').concat(X.parseBank(BANK)));
  const rows = D.map(d => X.toRow(d, '2026-12-13'));
  rows.forEach(r => assert.strictEqual(r.length, X.HEADER.length));
  assert.strictEqual(X.HEADER.length, 19);
  const r0 = rows.find(r => /第一題/.test(r[5]));
  assert.ok(/^ex-[0-9a-f]{8}$/.test(r0[0])); assert.strictEqual(r0[0], X.toRow(D.find(d => /第一題/.test(d.q)), 'x')[0]);
  assert.deepStrictEqual([r0[1], r0[4], r0[7], r0[10], r0[12], r0[14], r0[15], r0[16], r0[17], r0[18]], ['mcq', '結石', 'B', '考古題 111', '啟用', '111', 1, '新題', '106,111', '否']);
  assert.deepStrictEqual(JSON.parse(r0[6]).length, 5);
  const bad = rows.find(r => /第四|題目四/.test(r[5]));
  assert.deepStrictEqual([bad[12], bad[13]], ['待查', '答案是「送分」（送分／更正）']);
  const csv = X.toCsv(rows);
  assert.ok(csv.startsWith('﻿"id","類型"')); assert.ok(csv.split('\n').length >= 6);
});

t('整個流程：讀檔 → CSV', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exams-'));
  fs.writeFileSync(path.join(dir, 'a.txt'), EXAM); fs.writeFileSync(path.join(dir, 'b.txt'), BANK);
  const msg = X.run(path.join(dir, 'o.csv'), ['exam:111:' + path.join(dir, 'a.txt'), 'bank:' + path.join(dir, 'b.txt')], '2026-12-13');
  assert.ok(/共 5 題/.test(msg), msg);
  assert.ok(fs.readFileSync(path.join(dir, 'o.csv'), 'utf8').indexOf('第一題假題目') > 0);
  assert.throws(() => X.run(path.join(dir, 'o.csv'), ['exam:' + path.join(dir, 'a.txt')], 'x'), /exam 要寫年度|參數格式/);
});

t('網頁轉出的排版：1\\. Ｃ 題目、答案後接數字、多答案、送分', () => {
  const txt = '1\\. Ｃ 假的第一題？\n\n(A) 甲 (B) 乙 (C) 丙 (D) 丁 (E) 戊\n\n2\\.\n\nE 55 歲假病人的第二題？\n\n(A) 甲 (B) 乙 (C) 丙 (D) 丁 (E) 戊\n\n3\\. A or C 假的第三題？\n\n(A) 甲 (B) 乙 (C) 丙 (D) 丁 (E) 戊\n\n4\\. 送分 假的第四題？\n\n(A) 甲 (B) 乙 (C) 丙 (D) 丁 (E) 戊\n';
  const L = X.parseExam(txt, '999').map ? X.parseExam(txt, '999') : X.parseExam(txt, '999').items;
  const a = L.map(x => x.answer);
  assert.deepStrictEqual(a, ['C', 'E', 'A/C', '']);   // 更正後兩個都給分 → A/C；送分 → 待查
  assert.strictEqual(L[0].opts.length, 5);
});

t('Symbol 字型字元轉回 α、→；考古題區沿用新題區的類別', () => {
  const p = X.parseBlock({ no: 1, lines: ['A \uf061-blocker 假題目 1\uf0e02？', '(A) 甲 (B) 乙'] });
  assert.ok(/α-blocker/.test(p.q) && /1→2/.test(p.q), p.q);
  const d = X.dedupe([{ year: '110', no: 5, cat: '結石', q: '同一個假題目的題幹內容超過三十個字元以上這樣才會被當成同一題喔', opts: ['a', 'b'], answer: 'A' },
    { year: '112', no: 130, cat: '', q: '同一個假題目的題幹內容超過三十個字元以上這樣才會被當成同一題喔', opts: ['a', 'b'], answer: 'A' }]);
  assert.strictEqual(d.length, 1); assert.strictEqual(d[0].year, '112'); assert.strictEqual(d[0].cat, '結石');
});

t('--personal：輸出個人題庫格式，網站的 CSV 解析讀得回來', () => {
  const B = require('../study-bank.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exams-'));
  fs.writeFileSync(path.join(dir, 'a.txt'), EXAM);
  X.run(path.join(dir, 'p.csv'), ['exam:111:' + path.join(dir, 'a.txt')], '2026-12-13', true);
  const r = B.mcqFromCsv(fs.readFileSync(path.join(dir, 'p.csv'), 'utf8'));
  assert.strictEqual(r.err, ''); assert.ok(r.rows.length >= 2);
  assert.ok(r.rows.every(x => x.q && x.opts.length >= 2 && x.year === '111'));
});

console.log(`\n全部通過（${n} 項）`);
