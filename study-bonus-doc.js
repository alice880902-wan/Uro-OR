/* 專科讀書「加分」分頁的兩個工具（只在瀏覽器跑，資料不上傳到科內伺服器）：
   1. 產生填好的官方「附件4 論文發表清單及自評分數表」Word 檔：拿空白範本（study/bonus-form-115.docx，或使用者換上新年度的），
      把加分試算的每一筆填進四個表格（不夠就複製列）、分項總分、自評筆試加分表、頁首的考生姓名。
   2. 貼論文連結／DOI／PMID／篇名 → 查 PubMed（NCBI E-utilities）或 Crossref，帶出篇名、期刊、作者、文章類型、年份，
      自動選論著類別（Review→文獻回顧、Case Reports→病例報告…），Urological Science 自動選前 34%。
   docx 是 zip：讀用 inflateRaw（瀏覽器 DecompressionStream、node 用 zlib），寫用不壓縮（store），Word 都能開。 */
(function(root){
var enc=new TextEncoder(),dec=new TextDecoder('utf-8');
var CRC=(function(){var t=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(u){var c=-1;for(var i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return(c^-1)>>>0}
function inflateBrowser(u){return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(function(b){return new Uint8Array(b)})}
// zip → [{name,data}]（照原本順序）
async function unzip(u8,inflate){
 inflate=inflate||inflateBrowser;
 var dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),e=u8.length-22;
 while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;
 if(e<0)throw new Error('不是 Word（.docx）檔');
 var n=dv.getUint16(e+10,true),p=dv.getUint32(e+16,true),out=[];
 for(var i=0;i<n;i++){
  if(dv.getUint32(p,true)!==0x02014b50)throw new Error('Word 檔壞了');
  var m=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
  var name=dec.decode(u8.subarray(p+46,p+46+nl)),s=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),d=u8.subarray(s,s+cs);
  out.push({name:name,data:m===0?d.slice():await inflate(d)});
  p+=46+nl+xl+cl}
 return out}
// [{name,data}] → zip（不壓縮）
function zip(files){
 var parts=[],cen=[],off=0;
 var h=function(len){var b=new Uint8Array(len);return{b:b,v:new DataView(b.buffer)}};
 files.forEach(function(f){
  var nm=enc.encode(f.name),d=typeof f.data==='string'?enc.encode(f.data):f.data,c=crc32(d);
  var L=h(30);L.v.setUint32(0,0x04034b50,true);L.v.setUint16(4,20,true);L.v.setUint16(6,0x0800,true);L.v.setUint16(12,33,true);
  L.v.setUint32(14,c,true);L.v.setUint32(18,d.length,true);L.v.setUint32(22,d.length,true);L.v.setUint16(26,nm.length,true);
  var C=h(46);C.v.setUint32(0,0x02014b50,true);C.v.setUint16(4,20,true);C.v.setUint16(6,20,true);C.v.setUint16(8,0x0800,true);C.v.setUint16(14,33,true);
  C.v.setUint32(16,c,true);C.v.setUint32(20,d.length,true);C.v.setUint32(24,d.length,true);C.v.setUint16(28,nm.length,true);C.v.setUint32(42,off,true);
  parts.push(L.b,nm,d);cen.push(C.b,nm);off+=30+nm.length+d.length});
 var cs=0;cen.forEach(function(x){cs+=x.length});
 var E=h(22);E.v.setUint32(0,0x06054b50,true);E.v.setUint16(8,files.length,true);E.v.setUint16(10,files.length,true);E.v.setUint32(12,cs,true);E.v.setUint32(16,off,true);
 var all=parts.concat(cen,[E.b]),len=0;all.forEach(function(x){len+=x.length});
 var out=new Uint8Array(len),q=0;all.forEach(function(x){out.set(x,q);q+=x.length});
 return out}

// ---------- 填表 ----------
var xesc=function(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')};
var TBL=/<w:tbl>[\s\S]*?<\/w:tbl>/g,TR=/<w:tr[ >][\s\S]*?<\/w:tr>/g,TC=/<w:tc>[\s\S]*?<\/w:tc>/g;
// 一格換成一段文字：沿用該段落 pPr 裡的字型大小，原本的 run 全部拿掉
function setCell(tc,text){
 return tc.replace(/(<w:p[ >][\s\S]*?)(<\/w:p>)/,function(_,p,end){
  var pp=p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/),rp=pp&&pp[0].match(/<w:rPr>[\s\S]*?<\/w:rPr>/);
  var head=pp?p.slice(0,p.indexOf(pp[0])+pp[0].length):p.replace(/<w:r(?=[ >])[\s\S]*$/,'');
  var lines=String(text==null?'':text).split('\n'),r='';
  lines.forEach(function(l,i){r+='<w:r>'+(rp?rp[0]:'')+(i?'<w:br/>':'')+'<w:t xml:space="preserve">'+xesc(l)+'</w:t></w:r>'});
  return head+r+end})}
function setRow(tr,cells){var i=0;return tr.replace(TC,function(tc){var v=cells[i++];return v===undefined?tc:setCell(tc,v)})}
// 一個表：第 1 列表頭、第 2 列當資料列樣板、最後一列「分項原始加分總分」
function fillTable(tbl,rows,sum){
 var trs=tbl.match(TR),tpl=trs[1].replace(/\s+w14:(?:paraId|textId)="[^"]*"/g,'');
 if(!rows.length)rows=[['1','','','','','','','']];
 var body=rows.map(function(c){return setRow(tpl,c)}).join('');
 var last=trs[trs.length-1],lc=last.match(TC);
 last=setRow(last,lc.map(function(_,i){return i===lc.length-1?sum:undefined}));
 var a=tbl.indexOf(trs[1]),b=tbl.lastIndexOf(trs[trs.length-1]);
 return tbl.slice(0,a)+body+last+tbl.slice(b+trs[trs.length-1].length)}
var r2=function(x){return Math.round((+x||0)*100)/100};
var MODE_INTL=function(it){return it.mode===1||it.mode===2?'2.討論式海報':it.video?'3.影片發表':'1.口頭報告'};
function isUS(j){return /urolog(ical)?\s*sci/i.test(String(j||''))}
// 加分試算 → 四個表的每一列
function formRows(st,R,B){
 var S=B.SEC,out={journal:[],intl:[],other:[],local:[]};
 st.items.forEach(function(it,ix){
  var r=R.rows[ix],list=out[it.sec];if(!list)return;
  var no=String(list.length+1),pts=String(r2(r.pts));
  var title=(it.title||'')+(it.half?'（與期刊發表同一篇，會議分數折半）':'')+(it.dup?'（重複送審，不計分）':'');
  if(it.sec==='journal')list.push([no,title,it.jname||'',isUS(it.jname)?'2.UROLOGICAL SCIENCE':'1.SCI',(it.cat+1)+'.'+S.journal.cats[it.cat],it.cofirst?'是':'否',it.page||'',pts]);
  else{
   var meet=it.meet||(it.sec==='intl'?(it.mode>=2?'EAU':'AUA'):''),mode=it.sec==='intl'?MODE_INTL(it):(it.mode+1)+'.'+S[it.sec].modes[it.mode];
   list.push([no,title,meet,it.year||'',it.place||'',mode,it.page||'',pts])}});
 return out}
// 填好的 docx（Uint8Array）。st＝加分試算資料、B＝BONUS
async function makeDoc(tpl,st,B,inflate){
 var R=B.calc(st),files=await unzip(tpl,inflate),rows=formRows(st,R,B);
 var doc=files.find(function(f){return f.name==='word/document.xml'});
 if(!doc)throw new Error('這不是附件4 的 Word 檔');
 var xml=dec.decode(doc.data),k=0,secs=['journal','intl','other','local'];
 if((xml.match(TBL)||[]).length<5)throw new Error('範本裡找不到附件4 的五個表格');
 xml=xml.replace(TBL,function(t){
  var i=k++;
  if(i<4){var s=secs[i];return fillTable(t,rows[s],String(R.secs[s].raw))}
  if(i===4){var j=0;return t.replace(TR,function(tr){var n=j++;
   if(n>=1&&n<=4){var s2=secs[n-1];return setRow(tr,[undefined,String(R.secs[s2].raw),undefined,String(R.secs[s2].capped)])}
   if(n===5)return setRow(tr,[undefined,String(R.total)]);return tr})}
  return t});
 doc.data=enc.encode(xml);
 if(st.name)files.forEach(function(f){if(!/^word\/header\d*\.xml$/.test(f.name))return;
  var h=dec.decode(f.data),h2=h.replace(/(考生姓名：<\/w:t><\/w:r><w:r[^>]*>(?:<w:rPr>[\s\S]*?<\/w:rPr>)?<w:t[^>]*>)\s*(<\/w:t>)/,function(_,a,b){return a+xesc(st.name)+b});
  if(h2!==h)f.data=enc.encode(h2)});
 return zip(files)}

// ---------- 貼論文 → 查資料 ----------
// 從一行文字找 DOI、PMID；都沒有就當篇名搜尋
function parseRef(s){
 s=String(s||'').trim();if(!s)return null;
 var d=s.match(/10\.\d{4,9}\/[^\s"'<>]+/);if(d)return{doi:decodeURIComponent(d[0]).replace(/[.,;)\]]+$/,'')};
 var p=s.match(/pubmed\.ncbi\.nlm\.nih\.gov\/(\d{5,9})/i)||s.match(/PMID[:\s]*(\d{5,9})/i)||s.match(/^(\d{5,9})$/);if(p)return{pmid:p[1]};
 if(/^https?:\/\//i.test(s))return{url:s};
 return{q:s.replace(/\s+/g,' ').slice(0,250)}}
// PubMed 文章類型 → 論著類別（0 原著、1 文獻回顧、2 病例分析、3 致編輯函、4 病例報告、5 短評）
function catOf(types){var t=(types||[]).join('|').toLowerCase();
 if(/case reports?/.test(t))return 4;if(/letter/.test(t))return 3;if(/comment|editorial/.test(t))return 5;
 if(/review|meta-analysis/.test(t))return 1;return 0}
var EU='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
async function getJ(f,u){var r=await f(u);if(!r.ok)throw new Error('查詢失敗（'+r.status+'）');return r.json()}
async function pmidFrom(f,term){var j=await getJ(f,EU+'esearch.fcgi?db=pubmed&retmode=json&retmax=1&term='+encodeURIComponent(term));return((j.esearchresult||{}).idlist||[])[0]||''}
async function fromPubmed(f,pmid){
 var j=await getJ(f,EU+'esummary.fcgi?db=pubmed&retmode=json&id='+pmid),x=(j.result||{})[pmid];
 if(!x||x.error)throw new Error('PubMed 找不到 PMID '+pmid);
 var doi=((x.articleids||[]).find(function(a){return a.idtype==='doi'})||{}).value||'';
 return{title:String(x.title||'').replace(/\.$/,''),journal:x.fulljournalname||x.source||'',authors:(x.authors||[]).filter(function(a){return a.authtype!=='CollectiveName'||a.name}).map(function(a){return a.name}),
  year:String(x.pubdate||x.sortpubdate||'').slice(0,4),types:x.pubtype||[],pmid:pmid,doi:doi,link:'https://pubmed.ncbi.nlm.nih.gov/'+pmid+'/'}}
async function fromCrossref(f,doi){
 var j=await getJ(f,'https://api.crossref.org/works/'+encodeURIComponent(doi)),m=j.message||{};
 var dp=((m.issued||m.published||{})['date-parts']||[[]])[0]||[];
 return{title:String((m.title||[])[0]||''),journal:String((m['container-title']||[])[0]||''),authors:(m.author||[]).map(function(a){return(a.family||a.name||'')+(a.given?' '+a.given.split(/[\s-]+/).map(function(g){return g[0]}).join(''):'')}),
  year:dp[0]?String(dp[0]):'',types:[m.type==='journal-article'?'Journal Article':String(m.type||'')],pmid:'',doi:doi,link:'https://doi.org/'+doi}}
// 一行 → {title, journal, authors, year, types, cat, kind, pmid, doi, link}
async function lookup(line,f){
 f=f||(typeof fetch!=='undefined'?fetch.bind(root):null);
 var r=parseRef(line);if(!r)throw new Error('空白');
 if(r.url)throw new Error('這個網址裡找不到 DOI 或 PMID，請改貼 DOI、PMID 或篇名');
 var pmid=r.pmid||(r.doi?await pmidFrom(f,r.doi+'[doi]'):await pmidFrom(f,r.q+'[Title]'))||(r.q?await pmidFrom(f,r.q):'');
 var o=pmid?await fromPubmed(f,pmid):r.doi?await fromCrossref(f,r.doi):null;
 if(!o)throw new Error('PubMed 找不到這篇，請改貼 DOI 或 PMID');
 o.cat=catOf(o.types);o.kind=isUS(o.journal)?0:null;return o}
// 自己在作者裡排第幾（名字寫法像 PubMed：Lin CH；比對姓＋名字縮寫開頭）
function authorPos(authors,me){
 var norm=function(s){return String(s||'').toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim()};
 var m=norm(me);if(!m||!authors||!authors.length)return 0;
 var mp=m.split(' '),fam=mp[0],ini=(mp[1]||'').slice(0,1);
 for(var i=0;i<authors.length;i++){var a=norm(authors[i]).split(' ');if(a[0]===fam&&(!ini||(a[1]||'').slice(0,1)===ini))return i+1}
 return 0}

var api={unzip:unzip,zip:zip,crc32:crc32,setCell:setCell,makeDoc:makeDoc,formRows:formRows,parseRef:parseRef,catOf:catOf,lookup:lookup,authorPos:authorPos,isUS:isUS};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.BONUSDOC=api;
})(typeof window!=='undefined'?window:this);
