// 手機通知（sw.js 的 push／notificationclick）測試：用訂閱代號問伺服器文字；問不到顯示通用文字；點通知只開同網域頁面。
// 用法：node test/sw-push-test.js
const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const EP='https://fcm.googleapis.com/fcm/send/abc123',ID=crypto.createHash('sha256').update(EP).digest('base64url').slice(0,22);
let shown=[],fetched=[],reply=null,cfg={url:'https://script.google.com/macros/s/X/exec',token:''},opened=[];
const L={};
const self={addEventListener:(t,f)=>L[t]=f,skipWaiting(){},registration:{scope:'https://x.io/Uro-OR/',pushManager:{getSubscription:async()=>({endpoint:EP})},showNotification:async(t,o)=>shown.push({t,o})}};
const ctx={self,location:{origin:'https://x.io'},URL,TextEncoder,btoa,crypto:{subtle:crypto.webcrypto.subtle},
 caches:{open:async n=>({match:async k=>n==='uro-push'&&k==='cfg'&&cfg?{json:async()=>cfg}:undefined,put:async()=>{}})},
 fetch:async u=>{fetched.push(u);if(!reply)throw new Error('off');return {json:async()=>reply}},
 clients:{matchAll:async()=>[],openWindow:async u=>opened.push(u)}};
vm.runInNewContext(fs.readFileSync(require('path').join(__dirname,'..','sw.js'),'utf8'),ctx);
const push=async()=>{let p;L.push({waitUntil:x=>p=x});await p};
const click=async u=>{let p;L.notificationclick({notification:{data:{u},close(){}},waitUntil:x=>p=x});await p};
(async()=>{
 reply={ok:true,value:{t:'🚑 新增 1 台急診刀',b:'點開刀房調度板查看',u:'index.html',ts:Date.now()}};
 await push();assert.equal(shown[0].t,'🚑 新增 1 台急診刀');assert.equal(shown[0].o.data.u,'index.html');
 assert.ok(fetched[0].includes('action=pushmsg&id='+ID),'訂閱代號和 Push.gs 一樣');
 reply=null;await push();assert.equal(shown[1].t,'泌尿科網站有新通知','問不到：通用文字');
 reply={ok:true,value:{t:'舊的',ts:Date.now()-2*36e5}};await push();assert.equal(shown[2].t,'泌尿科網站有新通知','太舊的不用');
 cfg={url:'https://evil.example.com/x'};fetched=[];await push();assert.equal(fetched.length,0,'只問 script.google.com');
 await click('index.html');assert.equal(opened[0],'https://x.io/Uro-OR/index.html');
 await click('https://evil.example.com/');assert.equal(opened[1],'https://x.io/Uro-OR/hub.html','外部網址改開科務入口');
 console.log('sw 推播測試通過')})().catch(e=>{console.error(e);process.exit(1)});
