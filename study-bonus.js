/* 專科甄審「筆試加分」試算（附件4 論文發表清單及自評分數表）
   只在瀏覽器計算，資料存在本機 localStorage，不上傳。
   各項分數依甄審簡章填，程式不內建數字。 */
(function(root){
var SEC={
 journal:{name:'壹、期刊投稿',kinds:['SCI','Urological Science'],cats:['原著論文','文獻回顧','病例分析','致編輯函','病例報告','短評']},
 intl:{name:'貳、國際（AUA、EAU）會議',modes:['口頭報告','討論式海報','影片發表']},
 other:{name:'參、其它國際會議',modes:['口頭報告','上台發表之討論式海報','影片發表']},
 local:{name:'肆、國內會議',modes:['口頭報告','討論式海報','非討論式海報','Senior Resident Debate 辯士','治療指引住院醫師擂台賽']}
};
function defaults(){return{
 pts:{journal:[[0,0,0,0,0,0],[0,0,0,0,0,0]],intl:[0,0,0],other:[0,0,0],local:[0,0,0,0,0]},
 caps:{total:10,other:3,otherMeeting:0.5,localMeeting:0.4,local:0},  // 0＝沒有上限
 items:[]}}
var num=function(x){x=parseFloat(x);return isFinite(x)&&x>0?x:0};
function itemPts(it,pts){
 var p=0;
 if(it.sec==='journal'){p=num(((pts.journal||[])[it.kind]||[])[it.cat])/Math.max(1,Math.floor(num(it.authors))||1)}
 else p=num((pts[it.sec]||[])[it.mode]);
 if(it.dup)return 0;            // 重複送審：皆不計分
 if(it.half)p/=2;               // 會議報告與雜誌同一篇：會議折半
 return p}
// 回傳 {secs:{journal,intl,other,local:{raw,capped}},rows:[{...,pts,used}],total,raw}
function calc(st){
 var pts=st.pts,caps=st.caps||{},rows=st.items.map(function(it){return Object.assign({},it,{pts:itemPts(it,pts),used:0})});
 var secs={};
 ['journal','intl','other','local'].forEach(function(s){
  var list=rows.filter(function(r){return r.sec===s}),raw=0,capped;
  list.forEach(function(r){raw+=r.pts});
  if(s==='other'||s==='local'){
   var mc=num(s==='other'?caps.otherMeeting:caps.localMeeting),by={};
   list.forEach(function(r){var k=(r.meet||'').trim()+'|'+(r.year||'');
    var left=mc?Math.max(0,mc-(by[k]||0)):r.pts;r.used=Math.min(r.pts,left);by[k]=(by[k]||0)+r.used});
   capped=0;list.forEach(function(r){capped+=r.used});
   var sc=num(s==='other'?caps.other:caps.local);if(sc&&capped>sc)capped=sc}
  else{list.forEach(function(r){r.used=r.pts});capped=raw}
  secs[s]={raw:raw,capped:capped}});
 var raw=0;for(var k in secs)raw+=secs[k].capped;
 var tc=num(caps.total),total=tc&&raw>tc?tc:raw;
 var r2=function(x){return Math.round(x*100)/100};
 for(var s2 in secs){secs[s2].raw=r2(secs[s2].raw);secs[s2].capped=r2(secs[s2].capped)}
 return{secs:secs,rows:rows,raw:r2(raw),total:r2(total)}}
var api={SEC:SEC,defaults:defaults,calc:calc,itemPts:itemPts};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BONUS=api;
})(typeof window!=='undefined'?window:this);
