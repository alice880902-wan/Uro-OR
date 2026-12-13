/* 各網站共用（調度板、科務入口、晨會、行事曆、排班、癌症討論會）：📲 加到主畫面、🔗 一鍵分享、提示訊息 toast()、複製 copyText()、service worker。
   每頁在主程式裡設定：window.SITE=Object.assign(window.SITE||{},{page:'meeting.html',title:'泌尿科 晨會',icon:'meeting-apple-touch-icon.png?v=2'})；
   分享連結和預設不同（例如排班要帶月份）時再加 shareLink:()=>網址；安裝視窗要多一段說明時加 installNote。
   頁面上的按鈕：<a data-inst>📲 加到主畫面</a>、<a data-share>🔗 分享</a>。
   Google 網址版（Code.gs 的 gasPage_）會把這個檔直接嵌進頁面；嵌不進去時頁面會改從 jsDelivr 載入。 */
(function(){
if(window.__siteJs)return;window.__siteJs=1;
const SITE=window.SITE=window.SITE||{};
const dir=()=>location.origin+location.pathname.replace(/[^/]*$/,'');
const page=()=>SITE.page||location.pathname.split('/').pop()||'index.html';
const title=()=>SITE.title||document.title;
/* 樣式：安裝視窗 */
try{const st=document.createElement('style');st.textContent='.imodal{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;z-index:9999;padding:12px}.ibox{background:var(--card,#fff);color:var(--ink,#0f262b);border-radius:16px;max-width:420px;width:100%;padding:16px 18px;font-size:15px;line-height:1.6;box-shadow:0 10px 40px rgba(0,0,0,.3)}.ihead{display:flex;gap:12px;align-items:center;margin-bottom:8px}.ihead img{border-radius:11px}.ibox ol{padding-left:22px;margin:8px 0}.ibox li{margin:4px 0}.ik{display:inline-block;border:1px solid var(--line,#ccc);border-radius:6px;padding:0 6px;font-weight:700}.inote{color:var(--mut,#587076);font-size:13px;margin:4px 0}.ishare{border-top:1px solid var(--line,#ddd);margin-top:10px;padding-top:10px}.ishare input{width:100%;font-size:13px;margin:4px 0}.ibtn{border:1px solid var(--line,#ccc);background:var(--card,#fff);color:inherit;border-radius:10px;padding:8px 14px;font:inherit;min-height:40px;margin:4px 6px 0 0;cursor:pointer}.ibtn.p{background:var(--scrub,#0b5563);color:#fff;border-color:var(--scrub,#0b5563)}@media(min-width:700px){.imodal{align-items:center}}';(document.head||document.documentElement).appendChild(st)}catch(e){}
/* ===== 介面共用（手機與電腦）=====
   手機（≤700px）：標題列的「分享」「加到主畫面」只留圖示、標題字小一點、副標題只佔一行，內容不會被標題列擠到下面；
   輸入框字 16px（iPhone 點輸入框不會自動放大）；調度板的人員名冊、常用連結連結省略（科務入口就有）。
   分頁列：手機上固定在畫面最下面（底部導覽列）；可以左右滑時右邊淡出提示，目前分頁不在畫面內時自動捲過去；不顯示捲軸。鍵盤操作有清楚的焦點框。 */
try{const st=document.createElement('style');st.textContent=`
:focus-visible{outline:2px solid #2f80ed;outline-offset:2px}
/* 外觀統一（所有網站）：卡片淡淡的陰影、可點的卡片滑過會浮起、按鈕滑過／按下有回饋、標題列淡淡的漸層；系統設定「減少動態效果」時不做動畫 */
.card,.kpi,.tool{box-shadow:0 1px 2px rgba(15,38,43,.05)}
a.kpi,a.tool,.tool{transition:box-shadow .15s,transform .15s,border-color .15s}
a.kpi:hover,a.tool:hover,.tool:hover{box-shadow:0 6px 18px rgba(15,38,43,.10);transform:translateY(-1px)}
.btn,.hbtn,.tabs a,.tabs button{transition:filter .12s,background-color .15s,transform .08s}
.btn:hover:not(:disabled){filter:brightness(.96)}.hbtn:hover{background-color:rgba(255,255,255,.24)}
.btn:active:not(:disabled),.hbtn:active{transform:scale(.97)}
.btn:disabled{opacity:.55;cursor:not-allowed}
header{background-image:linear-gradient(180deg,rgba(255,255,255,.07),rgba(255,255,255,0) 70%)}
@media (prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
.tabs{scrollbar-width:none;scroll-behavior:smooth}.tabs::-webkit-scrollbar{display:none}
@media (max-width:700px){
 header h1{font-size:23px!important;line-height:1.15!important}
 header #sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:calc(100vw - 32px)}
 header [data-share],header [data-inst]{font-size:0!important;padding:4px 11px!important;min-height:34px;display:inline-flex!important;align-items:center;justify-content:center;gap:0!important}
 header [data-share]::before{content:'🔗';font-size:17px}
 header [data-inst]::before{content:'📲';font-size:17px}
 input:not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea{font-size:16px!important}
 .hub a[href="hub.html#people"],.hub a[href="hub.html#links"]{display:none!important}
 /* 底部導覽列：分頁列固定在畫面最下面（像一般 App），單手拇指就按得到，捲到下面也不用回頂端換頁 */
 header{padding-bottom:12px!important}
 header .tabs{position:fixed!important;left:0;right:0;bottom:0;z-index:900;margin:0!important;max-width:none!important;background:var(--scrub,#0b5563);padding:5px 6px calc(5px + env(safe-area-inset-bottom))!important;gap:2px!important;box-shadow:0 -2px 14px rgba(0,0,0,.2)}
 header .tabs a,header .tabs button{border-radius:10px!important;padding:8px 12px!important;min-height:42px;font-size:14px!important;display:inline-flex!important;align-items:center}
 header .tabs .sep{margin:8px 4px!important}
 body{padding-bottom:calc(66px + env(safe-area-inset-bottom))!important}
 .ertoast{bottom:calc(76px + env(safe-area-inset-bottom))!important}
 .tabs.tabs-more::after{content:'';position:sticky;right:0;flex:none;width:32px;margin-left:-32px;pointer-events:none;background:linear-gradient(to right,transparent,var(--scrub,#0b5563))}
}`;(document.head||document.documentElement).appendChild(st)}catch(e){}
let tabsT=0;
function tabsFix(){document.querySelectorAll('.tabs').forEach(t=>{const upd=()=>t.classList.toggle('tabs-more',t.scrollLeft+t.clientWidth<t.scrollWidth-6);
 if(!t.__tf){t.__tf=1;t.addEventListener('scroll',upd,{passive:true})}
 const a=t.querySelector('[aria-current=page],[aria-selected=true]');
 if(a&&t.scrollWidth>t.clientWidth){const L=a.offsetLeft-t.offsetLeft,R=L+a.offsetWidth;if(L<t.scrollLeft||R>t.scrollLeft+t.clientWidth)t.scrollLeft=Math.max(0,L-24)}
 upd()})}
try{new MutationObserver(()=>{clearTimeout(tabsT);tabsT=setTimeout(tabsFix,60)}).observe(document.documentElement,{childList:true,subtree:true});addEventListener('resize',()=>{clearTimeout(tabsT);tabsT=setTimeout(tabsFix,120)})}catch(e){}
/* 提示訊息與複製（頁面直接呼叫 toast()、copyText()） */
window.toast=function(t){const d=document.createElement('div');d.textContent=t;d.setAttribute('role','status');d.style.cssText='position:fixed;left:50%;bottom:'+(matchMedia('(max-width:700px)').matches?'calc(80px + env(safe-area-inset-bottom))':'24px')+';transform:translateX(-50%);background:#0f262b;color:#fff;padding:10px 18px;border-radius:99px;font-size:14px;z-index:10000;box-shadow:0 6px 24px rgba(0,0,0,.3);max-width:90vw;text-align:center';document.body.appendChild(d);setTimeout(()=>d.remove(),2600)};
window.copyText=async function(t){try{await navigator.clipboard.writeText(t);return true}catch(e){const a=document.createElement('textarea');a.value=t;a.style.cssText='position:fixed;opacity:0';document.body.appendChild(a);a.select();let ok=false;try{ok=document.execCommand('copy')}catch(x){}a.remove();return ok}};
/* ===== 📲 加到主畫面 ===== */
let bip=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();bip=e});
try{if('serviceWorker' in navigator&&/^https:/.test(location.protocol)&&!/claude|googleusercontent/.test(location.host))navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}
const instLink=()=>(window.OR_HOST==='gas'||location.protocol==='file:'?'https://ttimcom-hue.github.io/Uro-OR/':dir())+page()+'?openExternalBrowser=1';
function showInstall(){const ua=navigator.userAgent,inApp=/Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua),ios=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1),and=/Android/i.test(ua);
 const steps=inApp?`<p><b>你現在是在 LINE 裡面開啟的</b>，要先換到手機瀏覽器才能加到主畫面。</p><button class="ibtn p" data-iext>用 ${ios?'Safari':'Chrome'} 開啟</button><p class="inote">開啟後再按一次「📲 加到主畫面」。</p>`
  :ios?`<ol><li>點 Safari 下方（或上方）的<b>分享</b>按鈕 <span class="ik">⬆︎</span></li><li>往下滑，點<b>「加入主畫面」</b> <span class="ik">＋</span></li><li>右上角按<b>「新增」</b></li></ol><p class="inote">要用 Safari 開才有這個選項；Chrome 也可以從「分享」裡找到。</p>`
  :and?`<ol><li>點 Chrome 右上角 <span class="ik">⋮</span></li><li>點<b>「新增至主畫面」</b>或<b>「安裝應用程式」</b></li><li>按<b>「安裝」</b></li></ol>`
  :`<ol><li>Chrome／Edge：網址列右邊的 <span class="ik">⊕</span> 安裝圖示，或選單 →「安裝」</li><li>手機上用 Safari／Chrome 開這個網址，再按「📲 加到主畫面」</li></ol>`;
 const m=document.createElement('div');m.className='imodal';
 m.innerHTML=`<div class="ibox"><div class="ihead">${SITE.icon?`<img src="${SITE.icon}" alt="" width="48" height="48">`:''}<div><b>加到主畫面</b><div class="inote">之後點圖示就能直接打開，像 App 一樣</div></div></div>${steps}${SITE.installNote?`<p class="inote">${SITE.installNote}</p>`:''}
 <div class="ishare"><b>分享給大家</b><p class="inote">把這個連結貼到 LINE 群組，大家點開會自動用手機瀏覽器開啟，再按「📲 加到主畫面」即可。</p><input readonly value="${instLink()}"><button class="ibtn" data-icopy>複製安裝連結</button></div><button class="ibtn" data-iclose>關閉</button></div>`;
 document.body.appendChild(m);
 m.addEventListener('click',async e=>{if(e.target===m||e.target.closest('[data-iclose]'))m.remove();if(e.target.closest('[data-iext]'))location.href=instLink();
  if(e.target.closest('[data-icopy]')){if(await copyText(title()+'（點開後按「📲 加到主畫面」）\n'+instLink()))e.target.textContent='已複製 ✓';else{const ip=m.querySelector('.ishare input');ip.select()}}})}
document.addEventListener('click',async e=>{const a=e.target.closest&&e.target.closest('[data-inst]');if(!a)return;e.preventDefault();e.stopPropagation();
 if(bip){bip.prompt();try{await bip.userChoice}catch(x){}bip=null;return}showInstall()},true);
/* ===== 🔗 一鍵分享（[data-share]）=====
   手機：叫出系統分享選單（LINE、訊息、複製…）；電腦或不支援時：直接複製連結並顯示提示。
   預設連結＝目前這一頁（含分頁 #），加 openExternalBrowser=1 讓 LINE 用手機瀏覽器開啟。 */
const defLink=()=>{const h=location.hash&&!/^#(home)?$/.test(location.hash)?location.hash:'';return instLink()+h};
document.addEventListener('click',async e=>{const a=e.target.closest&&e.target.closest('[data-share]');if(!a)return;e.preventDefault();e.stopPropagation();
 const url=(SITE.shareLink||defLink)(),text=title()+'（點開後可按「📲 加到主畫面」）';
 if(navigator.share&&/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)){try{await navigator.share({title:title(),text,url});return}catch(x){if(x&&x.name==='AbortError')return}}
 if(await copyText(text+'\n'+url))toast('✓ 已複製連結，貼到 LINE 或訊息就能分享');else prompt('複製這個連結分享給大家：',url)},true);
})();
