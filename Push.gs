// ===== 🔔 手機推播通知（Web Push）=====
// 科務公告（line/notices）有新的一則時，推一則通知給「科務入口 › 👤 我的帳號 › 🔔 手機通知」有開啟的手機／電腦。
// 不用第三方帳號：Apps Script 自己產生 VAPID 金鑰、自己簽章（ES256），直接送到瀏覽器內建的推播伺服器（Google／Apple／Mozilla／Microsoft）。
// 隱私：
//  - 推播本身不帶內容（空白推播），手機收到後由 sw.js 用自己的訂閱代號來問這裡「我的通知寫什麼」，
//    通知只有一般文字（例如「科務入口有 1 則新公告」），沒有病人資料，也不放公告內容。
// 急診刀（er/list）通知先關閉（off: true，2026-12-17 Tim：刀表還是手動匯入、不是即時，先不要通知）；
//   程式保留、仍記下已看過的項目，之後要開只要拿掉 off，不會把舊的急診刀一次推出去。
//  - 訂閱清單存在 push/subs，Code.gs 的 PRIVATE_KEY 已把 push/ 列為私密鍵：網頁讀不到、也不能經由 set／setMany 改寫。
//  - 私鑰只存在指令碼屬性 VAPID_D，不經任何網址讀得到。
//  - 只會送到上面幾家瀏覽器推播伺服器的網址（PUSH_HOSTS），避免有人登記奇怪的網址讓伺服器去連。
// 開通知要先登入（任何 Google 帳號），訂閱清單記 email 方便管理；登出不會自動取消，按「關閉通知」才會。
// 所有伺服器函式名稱都以 _ 結尾（見 Code.gs readKey_ 下面的注意事項）。
// 不用 BigInt 字面值（1n），改用 BigInt('1')：萬一執行環境不支援 BigInt，只有推播失敗，不會整個專案語法錯誤。
// 測試：node test/push-test.js（RFC 6979 測試向量、Node 驗章、訂閱與觸發流程）

const PUSH_KEY = 'push/subs';
const PUSH_MAX = 500;
const PUSH_HOSTS = /^https:\/\/([\w-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)\//;
// 哪些資料鍵有新項目時要推播：通知文字、點開去哪一頁（相對 GitHub Pages 網址）
const PUSH_TOPICS = {
  'er/list': { off: true, seen: 'PUSH_SEEN_ER', text: n => '🚑 新增 ' + n + ' 台急診刀', body: '點開刀房調度板查看', url: 'index.html' },
  'line/notices': { seen: 'PUSH_SEEN_NOTICE', text: n => '📢 科務入口有 ' + n + ' 則新公告', body: '點開科務入口查看', url: 'hub.html' },
};

// ---------- P-256 橢圓曲線（ES256 簽章用）----------
const pB_ = x => BigInt(x);
const P256_ = (() => { try { return {
  p: pB_('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'),
  n: pB_('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
  gx: pB_('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
  gy: pB_('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5') } } catch (e) { return null } })();
function ecMod_(a, m) { a %= m; return a < pB_(0) ? a + m : a }
function ecInv_(a, m) { let r0 = ecMod_(a, m), r1 = m, s0 = pB_(1), s1 = pB_(0);
  while (r1 !== pB_(0)) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1] } return ecMod_(s0, m) }
// Jacobian 座標 [X,Y,Z]；null＝無窮遠點
function ecDbl_(P) { if (!P || P[1] === pB_(0)) return null; const p = P256_.p, [X, Y, Z] = P;
  const YY = Y * Y % p, S = pB_(4) * X * YY % p, ZZ = Z * Z % p, M = ecMod_(pB_(3) * (X - ZZ) * (X + ZZ), p);
  const X3 = ecMod_(M * M - pB_(2) * S, p); return [X3, ecMod_(M * (S - X3) - pB_(8) * YY * YY, p), pB_(2) * Y * Z % p] }
function ecAdd_(P, Q) { if (!P) return Q; if (!Q) return P; const p = P256_.p, [X1, Y1, Z1] = P, [X2, Y2, Z2] = Q;
  const Z1Z1 = Z1 * Z1 % p, Z2Z2 = Z2 * Z2 % p, U1 = X1 * Z2Z2 % p, U2 = X2 * Z1Z1 % p, S1 = Y1 * Z2 % p * Z2Z2 % p, S2 = Y2 * Z1 % p * Z1Z1 % p;
  if (U1 === U2) return S1 === S2 ? ecDbl_(P) : null;
  const H = ecMod_(U2 - U1, p), R = ecMod_(S2 - S1, p), HH = H * H % p, HHH = H * HH % p, V = U1 * HH % p;
  const X3 = ecMod_(R * R - HHH - pB_(2) * V, p); return [X3, ecMod_(R * (V - X3) - S1 * HHH, p), Z1 * Z2 % p * H % p] }
function ecMulG_(k) { let R = null, A = [P256_.gx, P256_.gy, pB_(1)];
  while (k > pB_(0)) { if (k & pB_(1)) R = ecAdd_(R, A); A = ecDbl_(A); k >>= pB_(1) } return R }
function ecAff_(P) { const p = P256_.p, zi = ecInv_(P[2], p), z2 = zi * zi % p; return [P[0] * z2 % p, P[1] * z2 % p * zi % p] }

// ---------- 位元組小工具（Apps Script 的 byte 是 -128..127）----------
const pU8_ = a => Array.from(a, x => (x + 256) % 256);
const pS8_ = a => a.map(x => x > 127 ? x - 256 : x);
function pInt_(b) { let x = pB_(0); pU8_(b).forEach(v => { x = (x << pB_(8)) + pB_(v) }); return x }
function pBytes_(x, len) { const o = []; for (let i = 0; i < len; i++) { o.unshift(Number(x & pB_(255))); x >>= pB_(8) } return o }
const pHmac_ = (key, data) => pU8_(Utilities.computeHmacSha256Signature(pS8_(data), pS8_(key)));
const pSha_ = data => pU8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pS8_(data)));
const pStrB_ = s => pU8_(Utilities.newBlob(String(s)).getBytes());
const pB64_ = b => Utilities.base64EncodeWebSafe(pS8_(b)).replace(/=+$/, '');

// ES256 簽章：k 用 RFC 6979（由私鑰和訊息決定，不靠亂數）。回傳 64 bytes（r‖s）
function ecSign_(d, msg) { const n = P256_.n, x = pBytes_(d, 32), e = pInt_(pSha_(msg)), h1 = pBytes_(e % n, 32);
  let V = new Array(32).fill(1), K = new Array(32).fill(0);
  K = pHmac_(K, V.concat([0], x, h1)); V = pHmac_(K, V);
  K = pHmac_(K, V.concat([1], x, h1)); V = pHmac_(K, V);
  for (let t = 0; t < 100; t++) {
    V = pHmac_(K, V); const k = pInt_(V);
    if (k >= pB_(1) && k < n) {
      const r = ecAff_(ecMulG_(k))[0] % n;
      if (r !== pB_(0)) { const s = ecInv_(k, n) * (e + r * d) % n; if (s !== pB_(0)) return pBytes_(r, 32).concat(pBytes_(s, 32)) }
    }
    K = pHmac_(K, V.concat([0])); V = pHmac_(K, V);
  }
  throw new Error('sign') }
function ecPub_(d) { const A = ecAff_(ecMulG_(d)); return [4].concat(pBytes_(A[0], 32), pBytes_(A[1], 32)) }

// ---------- VAPID 金鑰（第一次用到時產生，存指令碼屬性）----------
function pushKeys_() { const P = PropertiesService.getScriptProperties();
  let d = P.getProperty('VAPID_D'), pub = P.getProperty('VAPID_PUB');
  if (d && pub) return { d: pB_('0x' + d), pub };
  const L = LockService.getScriptLock(); L.waitLock(20000);
  try { d = P.getProperty('VAPID_D'); pub = P.getProperty('VAPID_PUB');
    if (!(d && pub)) { const seed = pSha_(pStrB_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Date.now()));
      const k = pInt_(seed) % (P256_.n - pB_(1)) + pB_(1); d = k.toString(16).padStart(64, '0'); pub = pB64_(ecPub_(k));
      P.setProperties({ VAPID_D: d, VAPID_PUB: pub }) }
  } finally { L.releaseLock() }
  return { d: pB_('0x' + d), pub } }
// JWT 依推播伺服器（aud）快取 11 小時（有效 12 小時）
function pushJwt_(aud, keys) { const C = CacheService.getScriptCache(), ck = 'pj:' + pB64_(pSha_(pStrB_(aud))).slice(0, 20), c = C.get(ck); if (c) return c;
  const enc = o => pB64_(pStrB_(JSON.stringify(o)));
  const data = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: PAGES_URL });
  const jwt = data + '.' + pB64_(ecSign_(keys.d, pStrB_(data)));
  try { C.put(ck, jwt, 11 * 3600) } catch (e) {} return jwt }

// ---------- 訂閱清單 ----------
const pushId_ = ep => pB64_(pSha_(pStrB_(ep))).slice(0, 22);   // 訂閱代號：sw.js 用同樣方法算
function pushList_() { try { const v = JSON.parse(dataGet_(PUSH_KEY) || 'null'); return v && Array.isArray(v.items) ? v : { items: [] } } catch (e) { return { items: [] } } }
function pushSave_(L) { L.ts = Date.now(); dataSet_(PUSH_KEY, JSON.stringify(L)) }

// POST {action:'push.sub'|'push.unsub'|'push.test'|'push.state', sess, ep}
function pushApi_(b) { const a = String(b.action || ''), ep = String(b.ep || '');
  if (a === 'push.unsub') { if (!ep) return false; const L = pushList_(), n = L.items.length; L.items = L.items.filter(x => x.ep !== ep); if (L.items.length !== n) pushSave_(L); return true }
  const em = sessEmail_(b.sess); if (authOn() && !em) throw new Error('請先登入');
  if (a === 'push.state') return { on: !!ep && pushList_().items.some(x => x.ep === ep) };
  if (!PUSH_HOSTS.test(ep) || ep.length > 1000) throw new Error('這個瀏覽器的推播網址不支援');
  if (a === 'push.sub') { const L = pushList_(); L.items = L.items.filter(x => x.ep !== ep);
    L.items.push({ ep, e: em || '', t: Date.now(), ua: String(b.ua || '').slice(0, 40) });
    if (L.items.length > PUSH_MAX) L.items = L.items.slice(-PUSH_MAX); pushSave_(L); return { on: true, n: L.items.length } }
  if (a === 'push.test') { if (!pushList_().items.some(x => x.ep === ep)) throw new Error('這台裝置還沒開通知');
    return pushSend_([{ ep }], { t: '🔔 測試通知', b: '這台裝置收得到泌尿科網站的通知了', u: 'hub.html' }) }
  throw new Error('action') }

// GET ?action=vapid → 公鑰；?action=pushmsg&id=訂閱代號 → 這台裝置最近一則通知文字
function pushPub_() { return pushKeys_().pub }
function pushMsg_(id) { const c = id && CacheService.getScriptCache().get('pm:' + String(id).slice(0, 40)); return c ? JSON.parse(c) : null }

// 送出：每個訂閱先把通知文字放進快取（給 sw.js 讀），再送空白推播；推播伺服器回 404／410＝已失效，從清單移除
function pushSend_(subs, msg) { if (!subs.length) return { sent: 0 }; const keys = pushKeys_(), m = Object.assign({ ts: Date.now() }, msg), C = CacheService.getScriptCache();
  const cache = {}; subs.forEach(s => cache['pm:' + pushId_(s.ep)] = JSON.stringify(m)); try { C.putAll(cache, 3600) } catch (e) {}
  const reqs = subs.map(s => { const aud = s.ep.match(/^https:\/\/[^/]+/)[0];
    return { url: s.ep, method: 'post', payload: '', muteHttpExceptions: true, followRedirects: false,
      headers: { TTL: '3600', Urgency: 'high', Authorization: 'vapid t=' + pushJwt_(aud, keys) + ', k=' + keys.pub } } });
  const res = UrlFetchApp.fetchAll(reqs), gone = [];
  let sent = 0; res.forEach((r, i) => { const c = r.getResponseCode(); if (c >= 200 && c < 300) sent++; else if (c === 404 || c === 410) gone.push(subs[i].ep); else console.log('push ' + c + ' ' + String(r.getContentText()).slice(0, 200)) });
  if (gone.length) { const L = pushList_(); L.items = L.items.filter(x => gone.indexOf(x.ep) < 0); pushSave_(L) }
  return { sent, gone: gone.length } }

// Code.gs dataSetMany_ 寫完資料後呼叫：er/list、line/notices 有「沒看過的項目 id」就推播。
// 第一次（還沒有已看過的清單）只記下現有項目、不推播；一次新增超過 10 項（匯入、還原備份）也不推播。
function pushHook_(pairs) { if (!P256_) return; const hits = pairs.filter(([k]) => PUSH_TOPICS[k]); if (!hits.length) return;
  const P = PropertiesService.getScriptProperties(), L = LockService.getScriptLock(), msgs = [];
  if (!L.tryLock(10000)) return;
  try { hits.forEach(([k, v]) => { const T = PUSH_TOPICS[k]; let items = [];
      try { const o = JSON.parse(String(v)); items = (o && Array.isArray(o.items) ? o.items : []).filter(x => x && x.id && !x.del) } catch (e) { return }
      const ids = items.map(x => String(x.id)), raw = P.getProperty(T.seen), seen = raw ? JSON.parse(raw) : null;
      const fresh = seen ? ids.filter(id => seen.indexOf(id) < 0) : [];
      const keep = (seen || []).concat(fresh.length || !seen ? ids : []).filter((x, i, a) => a.indexOf(x) === i).slice(-400);
      if (!seen || fresh.length) P.setProperty(T.seen, JSON.stringify(keep));
      if (!T.off && fresh.length && fresh.length <= 10) msgs.push({ t: T.text(fresh.length), b: T.body, u: T.url }) });
  } finally { L.releaseLock() }
  if (!msgs.length) return; const subs = pushList_().items; if (!subs.length) return;
  msgs.forEach(m => { try { pushSend_(subs, m) } catch (e) { console.log('push', e) } }) }

// ---------- 🆕 新功能通知（每天最多一則）----------
// Updater.gs 的 ghAutoUpdate 每小時呼叫 pushNewFeaturesRun_：讀 GitHub main 的 changelog.js（每個 PR 合併時加一筆版本紀錄），
// 最前面有還沒通知過的版本，而且現在是台北 17–21 點、今天還沒通知過，就推一則「🆕 科務入口有 N 項新功能」，內容只放標題。
// 一天合併很多個 PR 也只會傍晚推一則；第一次執行只記下目前最新版本、不推播（不會把舊紀錄一次推出去）。
// 版本紀錄本來就是公開的，不含病人資料。指令碼屬性：PUSH_SEEN_CL（上次通知到哪一版）、PUSH_CL_DAY（上次通知的日期）。
const PUSH_CL = { seen: 'PUSH_SEEN_CL', day: 'PUSH_CL_DAY', from: 17, to: 21, url: 'hub.html' };
// 從 changelog.js 原始碼取出 {v,d,t}（不執行檔案內容，只用規則比對）
function clParse_(src) { const L = [], re = /\{\s*v:\s*'([^'\\]+)'\s*,\s*d:\s*'(\d{4}-\d\d-\d\d)'\s*,\s*t:\s*'((?:[^'\\]|\\.)*)'/g; let m;
  while ((m = re.exec(String(src || ''))) && L.length < 300) L.push({ v: m[1], d: m[2], t: m[3].replace(/\\(.)/g, '$1') }); return L }
function pushNewFeatures_(src, now) { const L = clParse_(src); if (!L.length) return 'empty';
  const P = PropertiesService.getScriptProperties(), seen = P.getProperty(PUSH_CL.seen);
  if (!seen) { P.setProperty(PUSH_CL.seen, L[0].v); return 'init' }
  if (L[0].v === seen) return 'none';
  now = now || new Date(); const day = Utilities.formatDate(now, 'Asia/Taipei', 'yyyy-MM-dd'), h = +Utilities.formatDate(now, 'Asia/Taipei', 'H');
  if (h < PUSH_CL.from || h > PUSH_CL.to || P.getProperty(PUSH_CL.day) === day) return 'wait';
  let i = L.findIndex(c => c.v === seen);
  if (i < 0) { const wk = Utilities.formatDate(new Date(now.getTime() - 6 * 864e5), 'Asia/Taipei', 'yyyy-MM-dd'); i = L.findIndex(c => c.d < wk); if (i < 0) i = L.length }
  const fresh = L.slice(0, i);
  P.setProperty(PUSH_CL.seen, L[0].v); P.setProperty(PUSH_CL.day, day);
  if (!fresh.length || !P256_) return 'none';
  const subs = pushList_().items; if (!subs.length) return 'nosubs';
  let b = fresh.map(c => c.t).join('、'); if (b.length > 110) b = b.slice(0, 108) + '…';
  try { pushSend_(subs, { t: '🆕 科務入口有 ' + fresh.length + ' 項新功能', b, u: PUSH_CL.url }) } catch (e) { console.log('push', e); return 'fail' }
  return 'sent' }
function pushNewFeaturesRun_() { const r = UrlFetchApp.fetch(GH_RAW + 'changelog.js', { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return 'http ' + r.getResponseCode(); return pushNewFeatures_(r.getContentText()) }
