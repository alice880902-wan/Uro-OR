/* 個人題庫上傳：把使用者的 CSV 轉成要送給伺服器的列（只在瀏覽器處理，格式說明見 study/題庫格式.md） */
(function(root){
function parseCsv(text){
 text=String(text||'').replace(/^﻿/,'').replace(/\r\n?/g,'\n');
 var first=text.split('\n')[0]||'',d=','; // 分隔符號自動判斷：逗號、Tab、分號
 var cnt={',':(first.match(/,/g)||[]).length,'\t':(first.match(/\t/g)||[]).length,';':(first.match(/;/g)||[]).length};
 if(cnt['\t']>cnt[d])d='\t';if(cnt[';']>cnt[d])d=';';
 var rows=[],r=[],c='',q=false;
 for(var i=0;i<text.length;i++){var ch=text[i];
  if(q){if(ch==='"'){if(text[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}
  else if(ch==='"'&&c==='')q=true;
  else if(ch===d){r.push(c);c=''}
  else if(ch==='\n'){r.push(c);rows.push(r);r=[];c=''}
  else c+=ch}
 if(c!==''||r.length){r.push(c);rows.push(r)}
 return rows.filter(function(x){return x.some(function(v){return String(v).trim()!==''})})}
var norm=function(s){return String(s||'').replace(/[\s　()（）*＊]/g,'').toUpperCase()};
function findCol(head,names){for(var i=0;i<head.length;i++){var h=norm(head[i]);for(var j=0;j<names.length;j++)if(h===norm(names[j]))return i}return -1}
var OPT=['A','B','C','D','E'];
function mcqFromCsv(text){
 var rows=parseCsv(text);if(rows.length<2)return{rows:[],err:'檔案裡沒有資料（第一列要是欄位名稱）'};
 var h=rows[0],cq=findCol(h,['題目','題幹','問題']),ca=findCol(h,['答案','正確答案','ANS']);
 var co=OPT.map(function(L){return findCol(h,[L,'選項'+L])}),cj=findCol(h,['選項','OPTIONS']);
 var miss=[];if(cq<0)miss.push('題目');if(ca<0)miss.push('答案');
 if(co.filter(function(x){return x>=0}).length<2&&cj<0)miss.push('選項 A～E（欄位名稱 A、B、C、D、E）');
 if(miss.length)return{rows:[],err:'缺少欄位：'+miss.join('、')+'。第一列欄位名稱請照 study/題庫格式.md'};
 var ct=findCol(h,['主題','類別','分類']),cy=findCol(h,['年度','年份']),cn=findCol(h,['題號','原題號']),ce=findCol(h,['解析','詳解']),cs=findCol(h,['來源','出處','參考資料']);
 var g=function(r,i){return i>=0&&r[i]!=null?String(r[i]).trim():''};
 var out=rows.slice(1).map(function(r){
  var opts=co.some(function(x){return x>=0})?co.map(function(i){return g(r,i)}).filter(Boolean):[];
  if(!opts.length&&cj>=0){try{var a=JSON.parse(g(r,cj));if(Array.isArray(a))opts=a.map(String)}catch(e){}}
  var ans=g(r,ca).replace(/[Ａ-Ｅ]/g,function(c){return 'ABCDE'[c.charCodeAt(0)-0xFF21]}).toUpperCase();
  return{q:g(r,cq),opts:opts,ans:ans,topic:g(r,ct),year:g(r,cy),no:g(r,cn),exp:g(r,ce),src:g(r,cs)}});
 return{rows:out,err:''}}
function oralFromCsv(text){
 var rows=parseCsv(text);if(rows.length<2)return{rows:[],err:'檔案裡沒有資料（第一列要是欄位名稱）'};
 var h=rows[0],cq=findCol(h,['題目','問題']);
 if(cq<0)return{rows:[],err:'缺少欄位：題目。第一列欄位名稱請照 study/題庫格式.md'};
 var cp=findCol(h,['要點','參考答案','答案要點','解答']),ct=findCol(h,['類別','主題','分類']),cy=findCol(h,['年份','年度']),cs=findCol(h,['出處','來源']);
 var g=function(r,i){return i>=0&&r[i]!=null?String(r[i]).trim():''};
 return{rows:rows.slice(1).map(function(r){return{q:g(r,cq),pts:g(r,cp),topic:g(r,ct),year:g(r,cy),src:g(r,cs)}}),err:''}}
function caseFromCsv(text){
 var rows=parseCsv(text);if(rows.length<2)return{rows:[],err:'檔案裡沒有資料（第一列要是欄位名稱）'};
 var h=rows[0],ct=findCol(h,['標題','病例標題','題目']),ch=findCol(h,['主訴與病史','主訴','病史']);
 var miss=[];if(ct<0)miss.push('標題');if(ch<0)miss.push('主訴與病史');
 if(miss.length)return{rows:[],err:'缺少欄位：'+miss.join('、')+'。第一列欄位名稱請照 study/題庫格式.md'};
 var C={topic:['類別','主題','分類'],ddx:['鑑別診斷'],work:['檢查與理由','檢查'],img:['影像／檢驗判讀','影像/檢驗判讀','影像檢驗判讀','影像判讀'],stage:['分期分級','分期'],tx:['治療選擇','治療'],comp:['併發症處理','併發症'],fu:['追蹤'],src:['出處','來源'],status:['狀態']},ix={};
 for(var k in C)ix[k]=findCol(h,C[k]);
 var g=function(r,i){return i>=0&&r[i]!=null?String(r[i]).trim():''};
 return{rows:rows.slice(1).map(function(r){var o={q:g(r,ct),hx:g(r,ch)};for(var k in ix)o[k]=g(r,ix[k]);return o}),err:''}}
function imgFromCsv(text){
 var rows=parseCsv(text);if(rows.length<2)return{rows:[],err:'檔案裡沒有資料（第一列要是欄位名稱）'};
 var h=rows[0],cu=findCol(h,['圖片連結','圖片','網址','連結','URL']),ca=findCol(h,['答案','解答','診斷']);
 var miss=[];if(cu<0)miss.push('圖片連結');if(ca<0)miss.push('答案');
 if(miss.length)return{rows:[],err:'缺少欄位：'+miss.join('、')+'。第一列欄位名稱請照 study/題庫格式.md'};
 var ct=findCol(h,['類別','主題','分類']),ck=findCol(h,['影像種類','種類']),cq=findCol(h,['題目','問題']),cs=findCol(h,['出處','來源']);
 var g=function(r,i){return i>=0&&r[i]!=null?String(r[i]).trim():''};
 return{rows:rows.slice(1).map(function(r){return{url:g(r,cu),ans:g(r,ca),topic:g(r,ct),kind:g(r,ck),q:g(r,cq),src:g(r,cs)}}),err:''}}
function imgTemplate(){return csv([['圖片連結','類別','影像種類','題目','答案','出處'],
 ['https://example.com/範例影像.png','結石','CT','（範例）這張 CT 的重點發現與診斷？','左輸尿管近端結石合併水腎','範例：教科書圖 12.3']])}
var q=function(s){return /[",\n\t;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
function csv(rows){return '﻿'+rows.map(function(r){return r.map(q).join(',')}).join('\r\n')+'\r\n'}
// 範本用假題目，只示範格式
function mcqTemplate(){return csv([['題目','A','B','C','D','E','答案','主題','年度','題號','解析','來源'],
 ['（範例）下列何者是最常見的腎結石成分？','草酸鈣','尿酸','胱胺酸','磷酸銨鎂','黃嘌呤','A','結石','114','1','草酸鈣約占八成','範例'],
 ['（範例）關於某檢查的敘述何者正確？','甲說法','乙說法','丙說法','丁說法','戊說法','C','生理解剖','','','','']])}
function oralTemplate(){return csv([['類別','題目','要點','出處','年份'],
 ['結石','（範例）病人腰痛合併發燒，影像看到輸尿管結石與水腎，你怎麼處理？','先引流（輸尿管支架或經皮腎造廔）再抗生素；感染控制後再處理結石','範例','113'],
 ['','（範例）只寫題目、不寫要點也可以','','','']])}
function caseTemplate(){return csv([['類別','標題','主訴與病史','鑑別診斷','檢查與理由','影像／檢驗判讀','分期分級','治療選擇','併發症處理','追蹤','出處','狀態'],
 ['男性學（含生殖）','（範例）青少年突發陰囊疼痛','16 歲男性，突發左陰囊劇痛 3 小時，無發燒。','睪丸扭轉；副睪炎；睪丸附屬物扭轉','陰囊超音波都卜勒；不要為了等檢查延誤手術','左睪丸血流消失','','緊急手術探查，扭轉解開後固定雙側睪丸','睪丸壞死、對側睪丸固定','術後追蹤睪丸大小與生育','範例／回憶錄 113','已審']])}
// NotebookLM 出題：複製這段指令貼到 NotebookLM，回覆（CSV、Markdown 表格都可以）整段貼回網站
var CATS=['結石','前列腺疾病含癌症','腎臟／輸尿管／膀胱腫瘤','腎上腺＆外生殖器腫瘤','生理解剖','排尿功能障礙＆女性泌尿','男性學（含生殖）','小兒泌尿','移植','感染','手術及併發症','外傷'];
function nblmPrompt(kind,n,topic){n=Math.max(5,Math.min(50,+n||20));
 var scope=topic?'主題限定「'+topic+'」。':'主題分散在來源涵蓋的範圍。';
 var rules='規則：只能根據這本筆記本的來源出題，每題都要能在來源裡找到根據；不要出現任何真實病人姓名、病歷號、日期、醫院；不要抄考古題原文。'+scope+'「主題」欄只能填這 12 類之一：'+CATS.join('、')+'。「出處」欄寫來源檔名與頁碼或段落（例如：EAU Prostate Cancer 2026 p.45）。整個回覆只輸出一個 CSV 程式碼區塊，第一列是欄位名稱，欄位裡有逗號或換行就整格用雙引號包起來。';
 if(kind==='oral')return '請出 '+n+' 題台灣泌尿科專科醫師口試的問題（臨床情境＋追問）。'+rules+'\n欄位：類別,題目,要點,出處\n「要點」寫考官期待的答題重點，用分號分開。';
 return '請出 '+n+' 題台灣泌尿科專科醫師筆試風格的單選題（A～E 五個選項，只有一個正確答案）。'+rules+'\n欄位：題目,A,B,C,D,E,答案,主題,解析,出處\n「答案」只寫一個字母；選項內文不要加 (A) 之類的前綴；「解析」2～3 句說明為什麼正確、其他選項錯在哪。'}
// 貼上的回覆 → CSV 文字：去掉 ``` 區塊標記；Markdown 表格（| a | b |）轉成 Tab 分隔
function pasteToCsv(text){text=String(text||'').replace(/\r\n?/g,'\n');
 var m=text.match(/```[a-zA-Z]*\n([\s\S]*?)```/);if(m)text=m[1];
 var lines=text.split('\n').filter(function(l){return l.trim()!==''});
 var md=lines.filter(function(l){return /^\s*\|/.test(l)});
 if(md.length>=2&&md.length>=lines.length*0.6)return md.filter(function(l){return !/^\s*\|?\s*:?-{3,}/.test(l)}).map(function(l){
  return l.trim().replace(/^\|/,'').replace(/\|$/,'').split('|').map(function(c){return c.trim().replace(/<br\s*\/?>/gi,' ').replace(/\t/g,' ')}).join('\t')}).join('\n')+'\n';
 // 第一列之前的說明文字（例如「以下是題目：」）去掉：從含「題目」的那一列開始
 for(var i=0;i<lines.length;i++)if(/題目|題幹|問題/.test(lines[i])&&/[,\t;]/.test(lines[i]))return lines.slice(i).join('\n')+'\n';
 return text}
var api={nblmPrompt:nblmPrompt,pasteToCsv:pasteToCsv,imgFromCsv:imgFromCsv,imgTemplate:imgTemplate,caseFromCsv:caseFromCsv,caseTemplate:caseTemplate,parseCsv:parseCsv,mcqFromCsv:mcqFromCsv,oralFromCsv:oralFromCsv,mcqTemplate:mcqTemplate,oralTemplate:oralTemplate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BANK=api;
})(typeof window!=='undefined'?window:this);
