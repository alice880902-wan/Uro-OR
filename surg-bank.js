/* 外科讀書（surg.html）的上傳檔案處理：重點 CSV、下載範本。筆試題 CSV 共用 study-bank.js 的 mcqFromCsv。
   只在瀏覽器處理，範本只放假題目。格式說明見 surg/說明.md */
(function(root){
// study-bank.js 可能比這個檔晚載入（Google 網址版從 jsDelivr 補載），用到時才找
var bank=function(){return root.BANK||(typeof require!=='undefined'?require('./study-bank.js'):null)};
var norm=function(s){return String(s||'').replace(/[\s　()（）*＊]/g,'').toUpperCase()};
function findCol(head,names){for(var i=0;i<head.length;i++){var h=norm(head[i]);for(var j=0;j<names.length;j++)if(h===norm(names[j]))return i}return -1}
function noteFromCsv(text){
 var rows=bank().parseCsv(text);if(rows.length<2)return{rows:[],err:'檔案裡沒有資料（第一列要是欄位名稱）'};
 var h=rows[0],cx=findCol(h,['重點','內容','必背','筆記']);
 if(cx<0)return{rows:[],err:'缺少欄位：重點（第一列欄位名稱寫「主題、重點、出處」）'};
 var ct=findCol(h,['主題','類別','分類','章節']),cs=findCol(h,['出處','來源','頁碼']);
 var g=function(r,i){return i>=0&&r[i]!=null?String(r[i]).trim():''};
 return{rows:rows.slice(1).map(function(r){return{topic:g(r,ct),text:g(r,cx),src:g(r,cs)}}),err:''}}
var q=function(v){v=String(v==null?'':v);return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
function csv(rows){return '﻿'+rows.map(function(r){return r.map(q).join(',')}).join('\r\n')+'\r\n'}
var EX={
 surg:{t1:'上消化道',t2:'外傷與重症'},
 atls:{t1:'初步評估與處置',t2:'休克'}};
function mcqTemplate(exam){var e=EX[exam]||EX.surg;return csv([['題目','A','B','C','D','E','答案','主題','年度','題號','解析','來源'],
 ['（範例假題）下列何者正確？','甲說法','乙說法','丙說法','丁說法','','B',e.t1,'114','1','（假解析）乙說法正確，因為……','範例'],
 ['（範例假題）學會更正後兩個答案都給分的寫法','甲','乙','丙','丁','戊','A/C',e.t2,'','','','']])}
function noteTemplate(exam){var e=EX[exam]||EX.surg;return csv([['主題','重點','出處'],
 [e.t1,'（範例假重點）一句話一個重點，可以換行寫成條列','自己的筆記 p.1'],
 [e.t2,'（範例假重點）口訣、數字、分級表都可以放','']])}
var api={noteFromCsv:noteFromCsv,mcqTemplate:mcqTemplate,noteTemplate:noteTemplate,csv:csv};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SBANK=api;
})(typeof window!=='undefined'?window:this);
