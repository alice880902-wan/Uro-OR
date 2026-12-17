// 科務入口「🔄 立即更新 Apps Script」：Updater.gs 的 ghStatus_／ghWebUpdate_（假的 Google 服務，不連網）
const fs=require('fs'),vm=require('vm'),assert=require('assert');
const SHA_OLD='a'.repeat(40),SHA_NEW='b'.repeat(40);
function make(o){
  const props={ghSha:SHA_OLD,ghLastUpdate:'舊紀錄'},removed=[];let locked=false,updates=0;
  const ctx={console:{log(){}},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]==null?null:props[k],setProperty:(k,v)=>{props[k]=String(v)}})},
    LockService:{getScriptLock:()=>({tryLock:()=>{if(o.busy)return false;locked=true;return true},releaseLock:()=>{locked=false}})},
    CacheService:{getScriptCache:()=>({removeAll:ks=>removed.push(...ks)})},
    UrlFetchApp:{fetch:(u)=>{if(/api\.github\.com/.test(u))return{getResponseCode:()=>o.apiFail?403:200,getContentText:()=>SHA_NEW};throw new Error('unexpected '+u)}},
    Utilities:{formatDate:()=>'2026/12/17 10:00'},
    GAS_PAGES:{hub:['hub.html','x'],board:['index.html','y']},
  };
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(__dirname+'/../Updater.gs','utf8'),ctx);
  ctx.updateFromGitHub=(w)=>{assert.strictEqual(w,false,'網頁更新不能改權限');updates++;if(o.fail)throw new Error('API 壞了');ctx.ghLog_('已更新：Code.gs',SHA_NEW);return '已更新：Code.gs'};
  ctx.ghDocScript_=()=>'';
  return {ctx,props,removed,get updates(){return updates},get locked(){return locked}};
}
// 狀態：裝的是舊版、main 有新版
let t=make({});let st=t.ctx.ghStatus_();
assert.deepStrictEqual([st.sha,st.main,st.behind],['aaaaaaa','bbbbbbb',true]);
// 更新成功：清網頁快取、記錄誰按的、釋放鎖
let r=t.ctx.ghWebUpdate_('dr@x.org');
assert.ok(r.ok&&/已更新/.test(r.msg));assert.strictEqual(r.behind,false);assert.strictEqual(t.updates,1);
assert.ok(t.removed.includes('gh:hub.html:n')&&t.removed.includes('gh:auth.js:n')&&t.removed.includes('gh:site.js:n'));
assert.ok(/dr@x\.org/.test(t.props.ghWebBy));assert.strictEqual(t.locked,false);
// 1 分鐘內再按：不重跑
r=t.ctx.ghWebUpdate_('dr@x.org');assert.strictEqual(t.updates,1);assert.ok(/1 分鐘內/.test(r.msg));
// 別人正在更新
t=make({busy:true});r=t.ctx.ghWebUpdate_('a@x.org');assert.ok(r.busy);assert.strictEqual(t.updates,0);
// 更新失敗：回報錯誤、不丟例外、鎖有放開
t=make({fail:true});r=t.ctx.ghWebUpdate_('a@x.org');assert.ok(!r.ok&&/更新失敗/.test(r.msg));assert.strictEqual(t.locked,false);
// GitHub API 抓不到 sha：狀態不判斷是否落後
t=make({apiFail:true});st=t.ctx.ghStatus_();assert.strictEqual(st.main,'');assert.strictEqual(st.behind,false);
// 新增的 .gs 一次就裝好：舊版 Updater（清單沒有 Research.gs）用 GitHub 新版 Updater.gs 的清單
{
  const src=fs.readFileSync(__dirname+'/../Updater.gs','utf8');
  const oldSrc=src.replace(/^  \['Research\.gs'.*\n/m,'');
  assert.ok(oldSrc!==src);
  const c={console:{log(){}},UrlFetchApp:{fetch:u=>{assert.ok(/\/Updater\.gs$/.test(u));return{getResponseCode:()=>200,getContentText:()=>src}}}};
  vm.createContext(c);vm.runInContext(oldSrc,c);
  const mine=c.ghParseFiles_(src).map(e=>e[0]);
  assert.ok(mine.includes('Research.gs')&&mine.includes('Code.gs')&&mine.includes('index.html'));
  const list=c.ghFileList_('https://x/');
  const paths=list.map(e=>e[0]);
  assert.ok(paths.includes('Research.gs'),'舊版 Updater 也要裝新檔');
  assert.strictEqual(paths.filter(x=>x==='Research.gs').length,1);
  assert.strictEqual(paths.slice(-2).join(),'Updater.gs,index.html');
  const rs=list.find(e=>e[0]==='Research.gs');assert.ok(rs[3].test('x\nfunction rsApi_(b){}'));
  // 抓不到或內容怪：只用本檔清單、不收奇怪路徑
  assert.strictEqual(c.ghParseFiles_("const GH_FILES = [\n  ['../x.gs', 'X', 'SERVER_JS', null],\n  ['a.js', 'A', 'SERVER_JS', null],\n];").length,0);
  c.UrlFetchApp.fetch=()=>({getResponseCode:()=>404,getContentText:()=>''});
  assert.ok(!c.ghFileList_('https://x/').some(e=>e[0]==='Research.gs'));
}
// Code.gs：研究論文伺服器程式還沒裝好時回清楚的訊息
assert.ok(/typeof rsApi_!=='function'\)throw new Error\('研究論文的伺服器程式還沒裝好/.test(fs.readFileSync(__dirname+'/../Code.gs','utf8')));
// Code.gs：更新要登入核可帳號
const code=fs.readFileSync(__dirname+'/../Code.gs','utf8');
assert.ok(/p\.action==='ghUpdate'\)\{const em=sessEmail_\(p\.sess\);if\(authOn\(\)&&!approved_\(em\)\)return deny\(\)/.test(code),'ghUpdate 要檢查登入');
console.log('立即更新 Apps Script 測試通過');
