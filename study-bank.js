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
var q=function(s){return /[",\n\t;]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
function csv(rows){return '﻿'+rows.map(function(r){return r.map(q).join(',')}).join('\r\n')+'\r\n'}
// 範本用假題目，只示範格式
function mcqTemplate(){return csv([['題目','A','B','C','D','E','答案','主題','年度','題號','解析','來源'],
 ['（範例）下列何者是最常見的腎結石成分？','草酸鈣','尿酸','胱胺酸','磷酸銨鎂','黃嘌呤','A','結石','114','1','草酸鈣約占八成','範例'],
 ['（範例）關於某檢查的敘述何者正確？','甲說法','乙說法','丙說法','丁說法','戊說法','C','生理解剖','','','','']])}
function oralTemplate(){return csv([['類別','題目','要點','出處','年份'],
 ['結石','（範例）病人腰痛合併發燒，影像看到輸尿管結石與水腎，你怎麼處理？','先引流（輸尿管支架或經皮腎造廔）再抗生素；感染控制後再處理結石','範例','113'],
 ['','（範例）只寫題目、不寫要點也可以','','','']])}
var api={parseCsv:parseCsv,mcqFromCsv:mcqFromCsv,oralFromCsv:oralFromCsv,mcqTemplate:mcqTemplate,oralTemplate:oralTemplate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BANK=api;
})(typeof window!=='undefined'?window:this);
