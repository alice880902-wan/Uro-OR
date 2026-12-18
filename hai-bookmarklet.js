/* 🤖 院內 AI 書籤：在奇美院內 AI 網頁（intraportal.chimei.org.tw/aoaigenir）上點一下，右下角出現批次面板。
   為什麼放在院內 AI 頁面上跑：同一個網站呼叫自己的 Controller.ashx 不會被瀏覽器的跨網域規則擋，也自動帶著你的登入。
   流程：
   1. 第一次：在頁面上照常問一題無害的問題（例如「22」），書籤從那次請求抓到「你自己的」身分欄位（iuser 等），只存在這個分頁
      （勾「記在這台電腦」才存到這台電腦的院內 AI 網站）。頁面請求的標頭只放記憶體，不存、不匯出。
   2. 選範本、貼內容（多位病人用一行 === 隔開）→ ▶ 開始，一份一份送給院內 AI，結果一鍵複製。
   3. 「📋 複製設定碼」貼到科務入口院內小工具，讓網站的院內 AI 按鈕也用你的代號；「📋 AHK 設定」貼到 AHK 工具的 config.ini。
   病人資料只在這個頁面記憶體、只送到院內 AI；關掉分頁就清掉。核心在 hai-core.js（同一個來源 window.__haiBase）。 */
(async function () {
  if (window.__haiBM) { window.__haiBM.show(); return; }
  if (!/(^|\.)chimei\.org\.tw$/i.test(location.hostname)) { alert('請在院內 AI 網頁（intraportal.chimei.org.tw）點這個書籤。'); return; }
  const base = window.__haiBase || 'https://raw.githubusercontent.com/ttimcom-hue/Uro-OR/main/';
  if (!window.HAI || !window.HAI.TEMPLATES) {
    try { const r = await fetch(base + 'hai-core.js?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); (0, eval)(await r.text()); }
    catch (e) { alert('院內 AI 書籤：載入失敗（' + (e.message || e) + '）'); return; }
  }
  const H = window.HAI;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let hdrs = {};                     // 頁面請求的額外標頭（只在記憶體）
  const S = { cfg: H.load(), tpl: 'report', text: '', running: false, stop: false, res: [], msg: '', min: false };

  // ---------- 從頁面自己的請求抓設定 ----------
  function parseBody(b) {
    if (typeof b !== 'string' || b.indexOf('user_ques') < 0) return null;
    try { const j = JSON.parse(b); if (j && j.obj) return { j, fmt: 'json' }; } catch (e) {}
    try {
      const u = new URLSearchParams(b); const o = u.get('obj');
      if (o) return { j: { imode: u.get('imode'), other: u.get('other'), obj: JSON.parse(o) }, fmt: 'form' };
      const n = {}; let any = false; // jQuery 的寫法：obj[iuser]=…&obj[user_ques]=…
      u.forEach((v, k) => { const m = /^obj\[([^\]]+)\]$/.exec(k); if (m) { n[m[1]] = v; any = true; } });
      if (any) return { j: { imode: u.get('imode'), other: u.get('other'), obj: n }, fmt: 'formnested' };
    } catch (e) {}
    return null;
  }
  function grab(url, b, h) {
    if (!/controller\.ashx/i.test(String(url || ''))) return;
    const p = parseBody(b); if (!p) return;
    const obj = typeof p.j.obj === 'string' ? JSON.parse(p.j.obj) : p.j.obj;
    if (!obj || !('user_ques' in obj)) return;
    const o = Object.assign({}, obj); delete o.user_ques;
    const abs = new URL(url, location.href).href;
    if (!H.allowed(abs)) return;
    const ct = Object.keys(h || {}).find(k => k.toLowerCase() === 'content-type');
    hdrs = {}; Object.keys(h || {}).forEach(k => { if (k.toLowerCase() !== 'content-type') hdrs[k] = h[k]; });
    S.cfg = { url: abs, imode: p.j.imode || 'User-Prompt', other: p.j.other == null ? 'special' : p.j.other, fmt: p.fmt, ct: ct ? h[ct] : '', obj: o };
    H.save(S.cfg, H.remembered());
    S.msg = '✔ 抓到你的設定了，可以開始。'; draw();
  }
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send, XH = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function (m, u) { this.__haiU = u; this.__haiH = {}; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { try { if (this.__haiH) this.__haiH[k] = v; } catch (e) {} return XH.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) { try { if (!this.__haiMine) grab(this.__haiU, b, this.__haiH); } catch (e) {} return XS.apply(this, arguments); };
  const F0 = window.fetch;
  if (F0) window.fetch = function (u, i) {
    try { if (!(i && i.__haiMine)) { const h = {}; const hh = i && i.headers; if (hh) { if (typeof hh.forEach === 'function') hh.forEach((v, k) => { h[k] = v; }); else Object.assign(h, hh); } grab(typeof u === 'string' ? u : u && u.url, i && i.body, h); } } catch (e) {}
    return F0.apply(this, arguments);
  };
  // 書籤自己送的請求用原本的 fetch，不要被上面的攔截再抓一次
  const myFetch = (u, i) => F0.call(window, u, Object.assign({}, i, { __haiMine: 1 }));

  // ---------- 面板 ----------
  const host = document.createElement('div'); host.id = 'hai-root';
  host.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:2147483000';
  const sh = host.attachShadow({ mode: 'open' });
  document.body.appendChild(host);
  const CSS = ':host{all:initial}*{box-sizing:border-box}.p{width:min(560px,calc(100vw - 28px));max-height:calc(100vh - 28px);overflow:auto;background:#fff;color:#1b1830;border:2px solid #0b5563;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.3);font:14px/1.55 "Microsoft JhengHei","Noto Sans TC",sans-serif;padding:10px 12px}'
    + '.h{display:flex;align-items:center;gap:6px;margin:-2px 0 6px}.h b{flex:1;font-size:15.5px}button{font:inherit;border:1px solid #0b5563;background:#0b5563;color:#fff;border-radius:8px;padding:4px 12px;cursor:pointer}button.o{background:#fff;color:#0b5563}button:disabled{opacity:.5}'
    + 'textarea,select{font:13.5px/1.5 Consolas,"Microsoft JhengHei",monospace;width:100%;border:1px solid #ccc;border-radius:8px;padding:6px}.r{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}.m{color:#625d7a;font-size:12.5px}'
    + '.c{border:1px solid #dcdae6;border-radius:10px;padding:6px 8px;margin:6px 0}.ok{color:#1f8a5b}.er{color:#b3261e}.w{background:#fff6d6;border:1px solid #e8cf73;border-radius:8px;padding:6px 8px;font-size:13px}.mini{border-radius:999px;padding:8px 14px;box-shadow:0 4px 14px rgba(0,0,0,.3)}';
  function draw() {
    if (S.min) { sh.innerHTML = '<style>' + CSS + '</style><button class="mini" data-a="max">🤖 院內 AI' + (S.running ? '（跑中）' : '') + '</button>'; return; }
    const c = S.cfg, ok = c && !H.problems(c);
    let h = '<style>' + CSS + '</style><div class="p"><div class="h"><b>🤖 院內 AI 批次</b><button class="o" data-a="min">－</button><button class="o" data-a="x">✕</button></div>';
    h += ok
      ? '<div class="r"><span class="ok">✔ 用你的代號 ' + esc(String(c.obj.iuser || '').slice(0, 2)) + '•••• 送出</span><button class="o" data-a="code">📋 複製設定碼</button><button class="o" data-a="ini">📋 AHK 設定</button><button class="o" data-a="forget">清除</button></div>'
        + '<label class="m"><input type="checkbox" data-a="rem" ' + (H.remembered() ? 'checked' : '') + '> 記在這台電腦（公用電腦不要勾；沒勾就只到關掉這個分頁）</label>'
      : '<p class="w"><b>第一次用：</b>在這個網頁照常問一題無害的問題（例如「22」），我會從那次請求記住<b>你自己的</b>代號。問完這裡會打勾。<br><span class="m">抓不到的話：按 F12 → Network → Controller.ashx → Payload，把整段 payload 複製貼到下面，按「用這段設定」。</span></p>'
        + '<textarea rows="2" data-f="man" placeholder="（備用）貼上 payload 或設定碼"></textarea><div class="r"><button class="o" data-a="man">用這段設定</button></div>';
    h += '<div class="r"><select data-f="tpl">' + H.TEMPLATES.map(t => '<option value="' + t.id + '"' + (t.id === S.tpl ? ' selected' : '') + '>' + esc(t.t) + '</option>').join('') + '</select></div>'
      + '<textarea rows="7" data-f="text" placeholder="貼上病歷／報告。多位病人：每位之間放一行 ===">' + esc(S.text) + '</textarea>'
      + '<div class="r"><button data-a="go" ' + (!ok || S.running ? 'disabled' : '') + '>▶ 開始（' + H.splitBatch(S.text).length + ' 份）</button>' + (S.running ? '<button class="o" data-a="stop">⏹ 停止</button>' : '')
      + (S.res.length ? '<button class="o" data-a="all">📋 複製全部</button><button class="o" data-a="clr">清空結果</button>' : '') + '</div>';
    if (S.msg) h += '<p class="m">' + esc(S.msg) + '</p>';
    S.res.forEach((x, i) => {
      h += '<div class="c"><div class="r"><b>第 ' + (i + 1) + ' 份</b><span class="m">' + esc(x.head) + '</span>' + (x.ans ? '<button class="o" data-a="cp" data-i="' + i + '">📋 複製</button>' : '') + '</div>'
        + (x.err ? '<div class="er">✘ ' + esc(x.err) + '</div>' : x.ans ? '<textarea rows="6" data-f="ans" data-i="' + i + '">' + esc(x.ans) + '</textarea>' : '<div class="m">⏳ 等院內 AI 回覆…</div>') + '</div>';
    });
    h += '<p class="m">AI 回覆只是草稿，進病歷前請自己核對數值、日期、藥物。病人資料只在這個分頁、只送到院內 AI。</p></div>';
    sh.innerHTML = h;
  }
  async function copy(t, btn) {
    let ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {
      const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(a); a.select();
      try { ok = document.execCommand('copy'); } catch (x) {} a.remove();
    }
    if (btn) btn.textContent = ok ? '✔ 已複製' : '複製失敗';
    return ok;
  }
  async function run() {
    const parts = H.splitBatch(S.text); if (!parts.length) return;
    S.running = true; S.stop = false; S.res = parts.map(p => ({ head: p.split('\n')[0].slice(0, 24), ans: '', err: '' })); S.msg = ''; draw();
    for (let i = 0; i < parts.length; i++) {
      if (S.stop) { S.res[i].err = '已停止'; continue; }
      try { S.res[i].ans = H.plain(await H.ask(H.fill(S.tpl, parts[i]), { cfg: S.cfg, fetch: myFetch, credentials: 'same-origin', headers: hdrs })); }
      catch (e) { S.res[i].err = e.message; }
      draw();
    }
    S.running = false; S.msg = '完成 ' + S.res.filter(x => x.ans).length + '／' + parts.length + ' 份。'; draw();
  }
  sh.addEventListener('input', e => {
    const f = e.target.dataset.f;
    if (f === 'text') { S.text = e.target.value; const b = sh.querySelector('[data-a="go"]'); if (b) b.textContent = '▶ 開始（' + H.splitBatch(S.text).length + ' 份）'; }
    if (f === 'ans') S.res[+e.target.dataset.i].ans = e.target.value;
  });
  sh.addEventListener('change', e => {
    if (e.target.dataset.f === 'tpl') S.tpl = e.target.value;
    if (e.target.dataset.a === 'rem' && S.cfg) { H.save(S.cfg, e.target.checked); draw(); }
  });
  sh.addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b || b.tagName === 'INPUT') return;
    const a = b.dataset.a;
    if (a === 'x') { if (!S.running || confirm('還在跑，確定關掉？')) { S.stop = true; host.remove(); window.__haiBM = null; XMLHttpRequest.prototype.open = XO; XMLHttpRequest.prototype.send = XS; XMLHttpRequest.prototype.setRequestHeader = XH; if (F0) window.fetch = F0; } return; }
    if (a === 'min') { S.min = true; draw(); return; }
    if (a === 'max') { S.min = false; draw(); return; }
    if (a === 'go') { run(); return; }
    if (a === 'stop') { S.stop = true; S.msg = '停止中（目前這份跑完就停）…'; draw(); return; }
    if (a === 'clr') { S.res = []; S.msg = ''; draw(); return; }
    if (a === 'cp') { copy(S.res[+b.dataset.i].ans, b); return; }
    if (a === 'all') { copy(S.res.filter(x => x.ans).map(x => x.ans).join(S.tpl === 'handoff7' ? '\n\n' : '\n\n=====\n\n'), b); return; }
    if (a === 'code') { copy(H.toCode(S.cfg), b); S.msg = '設定碼只含你自己的代號：貼到科務入口「院內小工具 › 🤖 院內 AI › 設定」，不要傳給別人。'; draw(); return; }
    if (a === 'ini') { copy(H.iniObj(S.cfg), b); S.msg = '已複製 AHK 工具 config.ini 的 [obj] 區：打開 config.ini，把原本的 [obj] 那一段整段換掉。'; draw(); return; }
    if (a === 'forget') { H.clear(); S.cfg = null; hdrs = {}; S.msg = '已清除設定。'; draw(); return; }
    if (a === 'man') { try { S.cfg = H.fromCode(sh.querySelector('[data-f="man"]').value); H.save(S.cfg, false); S.msg = '✔ 設定好了。'; } catch (x) { S.msg = '看不懂這段：' + x.message; } draw(); }
  });
  window.__haiBM = { show() { S.min = false; draw(); } };
  draw();
})();
