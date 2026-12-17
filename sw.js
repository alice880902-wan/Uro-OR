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
