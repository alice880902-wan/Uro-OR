const B=require('../study-bank.js');const assert=require('assert');let n=0;const t=(m,f)=>{f();n++;console.log('✓ '+m)};
t('CSV 解析：引號、逗號、換行、BOM、CRLF、Tab 與分號', () => {
  const r=B.parseCsv('﻿題目,A,B\r\n"有,逗號\n和換行","he said ""hi""",乙\r\n');
  assert.deepStrictEqual(r,[['題目','A','B'],['有,逗號\n和換行','he said "hi"','乙']]);
  assert.deepStrictEqual(B.parseCsv('題目\tA\n甲\t乙'),[['題目','A'],['甲','乙']]);
  assert.deepStrictEqual(B.parseCsv('題目;A\n甲;乙'),[['題目','A'],['甲','乙']]);
});
t('筆試題：欄位別名、全形答案、選項 JSON、缺欄位給清楚的錯誤', () => {
  let r=B.mcqFromCsv('題幹,選項A,選項B,選項C,正確答案,類別,年份,題號\n假題？,甲,乙,丙,Ｂ,結石,114,3\n');
  assert.strictEqual(r.err,'');assert.deepStrictEqual(r.rows[0],{q:'假題？',opts:['甲','乙','丙'],ans:'B',topic:'結石',year:'114',no:'3',exp:'',src:''});
  r=B.mcqFromCsv('題目,選項,答案\n假題？,"[""甲"",""乙""]",a\n');assert.deepStrictEqual(r.rows[0].opts,['甲','乙']);assert.strictEqual(r.rows[0].ans,'A');
  assert.ok(/缺少欄位：答案/.test(B.mcqFromCsv('題目,A,B\n x,甲,乙').err));
  assert.ok(/缺少欄位：題目/.test(B.mcqFromCsv('A,B,答案\n甲,乙,A').err));
  assert.ok(/沒有資料/.test(B.mcqFromCsv('題目,A,B,答案').err));
});
t('口試題與範本：範本讀得回來', () => {
  const r=B.oralFromCsv('問題,答案要點,類別\n假口試題？,先引流,結石\n');assert.deepStrictEqual(r.rows[0],{q:'假口試題？',pts:'先引流',topic:'結石',year:'',src:''});
  assert.ok(/缺少欄位：題目/.test(B.oralFromCsv('要點\n x').err));
  const m=B.mcqFromCsv(B.mcqTemplate());assert.strictEqual(m.err,'');assert.strictEqual(m.rows.length,2);assert.strictEqual(m.rows[0].ans,'A');assert.strictEqual(m.rows[0].opts.length,5);
  const o=B.oralFromCsv(B.oralTemplate());assert.strictEqual(o.err,'');assert.strictEqual(o.rows.length,2);
});
t('病例：欄位別名、必填、範本讀得回來', () => {
  const r=B.caseFromCsv(B.caseTemplate());assert.strictEqual(r.err,'');assert.strictEqual(r.rows.length,1);
  assert.strictEqual(r.rows[0].q,'（範例）青少年突發陰囊疼痛');assert.strictEqual(r.rows[0].img,'左睪丸血流消失');assert.strictEqual(r.rows[0].status,'已審');
  assert.ok(/缺少欄位：主訴與病史/.test(B.caseFromCsv('標題\n甲').err));
});
t('影像：欄位別名、必填、範本讀得回來', () => {
  const r=B.imgFromCsv(B.imgTemplate());assert.strictEqual(r.err,'');assert.strictEqual(r.rows.length,1);assert.strictEqual(r.rows[0].kind,'CT');assert.ok(r.rows[0].url.startsWith('https://'));
  assert.ok(/缺少欄位：答案/.test(B.imgFromCsv('圖片連結\nhttps://a.b/c.png').err));
});
t('NotebookLM：出題指令有欄位與 12 類、貼回 CSV 區塊或 Markdown 表格都讀得到', () => {
  const p=B.nblmPrompt('mcq',99,'結石');assert.ok(/50 題/.test(p)&&/題目,A,B,C,D,E,答案,主題,解析,出處/.test(p)&&/主題限定「結石」/.test(p)&&/外傷/.test(p));
  assert.ok(/類別,題目,要點,出處/.test(B.nblmPrompt('oral',10,'')));
  let r=B.mcqFromCsv(B.pasteToCsv('好的，以下是題目：\n```csv\n題目,A,B,C,D,E,答案,主題,解析,出處\n"假題，有逗號？",甲,乙,丙,丁,戊,B,結石,因為乙,EAU 2026 p.3\n```\n希望有幫助'));
  assert.strictEqual(r.err,'');assert.deepStrictEqual([r.rows[0].q,r.rows[0].ans,r.rows[0].src],['假題，有逗號？','B','EAU 2026 p.3']);
  r=B.mcqFromCsv(B.pasteToCsv('| 題目 | A | B | 答案 | 出處 |\n|---|---|---|---|---|\n| 假題？ | 甲 | 乙<br>續 | A | AUA p.1 |\n'));
  assert.strictEqual(r.err,'');assert.deepStrictEqual([r.rows[0].q,r.rows[0].opts,r.rows[0].ans],['假題？',['甲','乙 續'],'A']);
  r=B.oralFromCsv(B.pasteToCsv('以下：\n類別,題目,要點,出處\n結石,假口試題？,先引流；再抗生素,EAU p.9\n'));
  assert.strictEqual(r.err,'');assert.strictEqual(r.rows[0].pts,'先引流；再抗生素');
});
console.log('\n全部通過（'+n+' 項）');
