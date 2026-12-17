// 泌尿科刀房調度板：讓網站可加到主畫面。網頁和程式永遠先抓最新版，只有離線時才用上次的版本。
// 圖片（圖示、教學截圖）先用手機裡存好的，背景再抓新版，下次打開就換上：少等網路、少用流量。
const C='uro-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
const isImg=r=>r.destination==='image'||/\.(png|jpe?g|webp|gif|svg|ico)$/i.test(new URL(r.url).pathname);
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
 const net=()=>fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res});
 if(isImg(r)){e.respondWith(caches.match(r).then(m=>{const n=net();if(m){e.waitUntil(n.catch(()=>{}));return m}return n}));return}
 e.respondWith(net().catch(()=>caches.match(r).then(m=>m||caches.match('./'))))});
// 🔔 手機通知（Push.gs）：推播本身沒有內容。收到後用這台裝置的訂閱代號（推播網址的 SHA-256）去問伺服器這則寫什麼，
// 伺服器只回一般文字（例如「科務入口有 1 則新公告」），沒有病人資料；問不到就顯示通用文字。伺服器網址由科務入口開通知時存進 uro-push 快取。
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
self.addEventListener('push',e=>e.waitUntil((async()=>{let m=null;
 try{const r0=await (await caches.open('uro-push')).match('cfg'),cfg=r0&&await r0.json(),sub=await self.registration.pushManager.getSubscription();
  if(cfg&&/^https:\/\/script\.google\.com\//.test(cfg.url)&&sub){const id=b64u(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub.endpoint))).slice(0,22);
   const j=await (await fetch(cfg.url+(cfg.url.includes('?')?'&':'?')+'action=pushmsg&id='+id+'&token='+encodeURIComponent(cfg.token||''))).json();
   if(j&&j.ok&&j.value&&Date.now()-(j.value.ts||0)<36e5)m=j.value}}catch(x){}
 m=m||{t:'泌尿科網站有新通知',b:'點開查看',u:'hub.html'};
 return self.registration.showNotification(String(m.t).slice(0,80),{body:String(m.b||'').slice(0,120),icon:'hub-icon-192.png',badge:'hub-icon-192.png',tag:'uro-'+(m.u||''),renotify:true,data:{u:m.u}})})()));
self.addEventListener('notificationclick',e=>{e.notification.close();let u=new URL('hub.html',self.registration.scope);
 try{const x=new URL((e.notification.data&&e.notification.data.u)||'hub.html',self.registration.scope);if(x.origin===location.origin)u=x}catch(x){}
 e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const w=L.find(c=>c.url.split(/[?#]/)[0]===u.href.split(/[?#]/)[0]);return w?w.focus():clients.openWindow(u.href)}))});
