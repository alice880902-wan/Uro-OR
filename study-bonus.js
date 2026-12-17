/* 專科甄審「筆試加分」試算（附件4 論文發表清單及自評分數表）
   只在瀏覽器計算，資料存在本機 localStorage，不上傳。
   各項分數依甄審簡章填，程式不內建數字。 */
(function(root){
var SEC={
 journal:{name:'壹、期刊投稿',kinds:['JCR 前 34%（含 Urological Science）','JCR 34%～67%','JCR 後 33%'],cats:['原著論文','文獻回顧','病例分析','致編輯函','病例報告','短評'],grp:[0,1,1,2,2,2],grpNames:['原著論文','文獻回顧／病例分析','致編輯函／病例報告／短評']},
 intl:{name:'貳、國際（AUA、EAU）會議',modes:['AUA 口頭報告／影片','AUA 討論式海報','EAU 討論式海報（含 EPT）','EAU 口頭報告／影片（簡章未列）']},
 other:{name:'參、其它國際會議',modes:['口頭報告','上台發表之討論式海報','影片發表']},
 local:{name:'肆、國內會議',modes:['口頭報告','討論式海報','非討論式海報','Senior Resident Debate 辯士','治療指引住院醫師擂台賽']}
};
function defaults(){return{
 // 預設值＝115 年甄審簡章第七點；簡章改版時在畫面上改
 pts:{journal:[[3,2,1],[2,1.33,0.67],[1,0.67,0.33]],intl:[2,1.5,2,0],other:[0.5,0.5,0.5],local:[0.3,0.2,0.1,0.3,0.3],cite:0.3},
 caps:{total:10,ol:3,otherMeeting:0.5,localMeeting:0.4,cite:1},  // 0＝沒有上限；ol＝其它國際＋國內合計
 items:[]}}
var num=function(x){x=parseFloat(x);return isFinite(x)&&x>0?x:0};
function itemPts(it,pts,caps){caps=caps||{};
 var p=0;
 if(it.sec==='journal'){var c=Math.min(num(pts.cite)*num(it.cites),num(caps.cite)||1e9);
  p=(num(((pts.journal||[])[it.kind]||[])[SEC.journal.grp[it.cat]])+c)/Math.max(1,Math.floor(num(it.authors))||1)}
 else p=num((pts[it.sec]||[])[it.mode]);
 if(it.dup)return 0;            // 重複送審：皆不計分
 if(it.half)p/=2;               // 會議報告與雜誌同一篇：會議折半
 return p}
// 回傳 {secs:{journal,intl,other,local:{raw,capped}},rows:[{...,pts,used}],total,raw}
function calc(st){
 var pts=st.pts,caps=st.caps||{},rows=st.items.map(function(it){return Object.assign({},it,{pts:itemPts(it,pts,st.caps),used:0})});
 var secs={};
 ['journal','intl','other','local'].forEach(function(s){
  var list=rows.filter(function(r){return r.sec===s}),raw=0,capped;
  list.forEach(function(r){raw+=r.pts});
  if(s==='other'||s==='local'){
   var mc=num(s==='other'?caps.otherMeeting:caps.localMeeting),by={};
   list.forEach(function(r){var k=(r.meet||'').trim()+'|'+(r.year||'');
    var left=mc?Math.max(0,mc-(by[k]||0)):r.pts;r.used=Math.min(r.pts,left);by[k]=(by[k]||0)+r.used});
   capped=0;list.forEach(function(r){capped+=r.used})}
  else{list.forEach(function(r){r.used=r.pts});capped=raw}
  secs[s]={raw:raw,capped:capped}});
 var olc=num(caps.ol),ol=secs.other.capped+secs.local.capped;
 if(olc&&ol>olc){var f=olc/ol;secs.other.capped*=f;secs.local.capped*=f}  // 兩區合計上限，按比例顯示
 var raw=0;for(var k in secs)raw+=secs[k].capped;
 var tc=num(caps.total),total=tc&&raw>tc?tc:raw;
 var r2=function(x){return Math.round(x*100)/100};
 for(var s2 in secs){secs[s2].raw=r2(secs[s2].raw);secs[s2].capped=r2(secs[s2].capped)}
 return{secs:secs,rows:rows,raw:r2(raw),total:r2(total)}}
// 會議名稱＋錄取結果 → 加分表的哪一類、哪一種（AUA／EAU 國際、TUA 與國內學會、其它國際），之後要自己確認
function meetSec(conf,st){var c=String(conf||''),oral=/口頭|oral|podium/i.test(String(st||''));
 if(/(^|[^a-z])AUA(?![a-z])|American Urological/i.test(c))return{sec:'intl',mode:oral?0:1};
 if(/(^|[^a-z])EAU(?![a-z])|European Association of Urology/i.test(c))return{sec:'intl',mode:oral?3:2};
 if(/TUA|台灣|臺灣|中華民國|泌尿科醫學會|半年會/.test(c)&&!/International|World|Asia|國際/i.test(c))return{sec:'local',mode:oral?0:1};
 return{sec:'other',mode:oral?0:1}}
// 從研究論文（已接受／發表）與科會投稿狀況（已錄取）挑出自己的，轉成加分項目；已經在表上的不重複帶
// o={papers,subs,names,email,items}；回傳 {papers:[{title,journal,cite}], meets:[加分項目]}
function fromShared(o){o=o||{};
 var names=(o.names||[]).map(function(x){return String(x||'').trim()}).filter(Boolean),em=String(o.email||'').trim().toLowerCase();
 var isMe=function(s){s=String(s||'').trim();return !!s&&names.some(function(n){return s===n||(n.length>=2&&s.indexOf(n)>=0)})};
 var key=function(t){return String(t||'').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g,'')};
 var seen={};(o.items||[]).forEach(function(it){var k=key(it.title);if(k)seen[(it.sec==='journal'?'j':'m')+k]=1});
 var papers=[],meets=[];
 (o.papers||[]).forEach(function(p){if(!p||p.del||!/^(接受|發表)$/.test(p.st||''))return;
  if(!(isMe(p.who)||(!p.who&&em&&String(p.by||'').toLowerCase()===em)))return;
  var k=key(p.title);if(!k||seen['j'+k])return;seen['j'+k]=1;
  papers.push({title:String(p.title||''),journal:String(p.journal||''),cite:String(p.cite||'')})});
 (o.subs||[]).forEach(function(x){if(!x||x.del||!/^接受/.test(x.st||'')||!isMe(x.who))return;
  var k=key(x.title);if(!k||seen['m'+k])return;seen['m'+k]=1;
  var m=meetSec(x.conf,x.st),y=String(x.conf||'').match(/(20\d\d)/);
  meets.push({sec:m.sec,mode:m.mode,title:String(x.title||''),meet:String(x.conf||''),year:y?y[1]:'',place:'',src:'科會投稿狀況'})});
 return{papers:papers,meets:meets}}
var api={SEC:SEC,defaults:defaults,calc:calc,itemPts:itemPts,meetSec:meetSec,fromShared:fromShared};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BONUS=api;
})(typeof window!=='undefined'?window:this);
