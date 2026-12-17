/* A+ 病歷寫作面板：獨立浮動面板（由「📝 A+ 病歷」書籤載入，在 A+巡房大聯盟頁面執行）。
   功能：Progress note（SOAP）與 Discharge note（出院病歷摘要）。
   直接透過 page.js 呼叫目前頁面的「A+我要問」，回傳後依欄位切出並提供一鍵複製，不需登入交班單、不傳任何資料到外部伺服器。 */
(function () {
  if (window.top !== window || document.getElementById('hox-note-root')) return;
  const H = window.HOX;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LK = 'hoxnote:prompts';
  const defPrompts = () => Object.assign({}, (H && H.NOTE_PROMPTS) || {});
  const loadPrompts = () => {
    try { const v = JSON.parse(localStorage.getItem(LK) || 'null'); return Object.assign(defPrompts(), v || {}); }
    catch (e) { return defPrompts(); }
  };
  const savePrompts = p => { try { localStorage.setItem(LK, JSON.stringify(p)); } catch (e) {} };
  const resetPrompts = () => { try { localStorage.removeItem(LK); } catch (e) {} return defPrompts(); };

  const S = {
    open: false, mrn: '', running: false, step: '', msg: '',
    prompts: loadPrompts(), showPrompt: false, res: null
  };

  // ---------- 和 page.js 溝通 ----------
  let seq = 0;
  function runPage(mrn, q, onStep) {
    const id = 'hn' + (++seq) + Date.now();
    return new Promise((ok, no) => {
      function h(e) {
        const d = e.data;
        if (e.source !== window || !d || d.src !== 'hox-p' || d.id !== id) return;
        if (d.step) onStep(d.step);
        if (d.done) { window.removeEventListener('message', h); d.err ? no(new Error(d.err)) : ok(d.text); }
      }
      window.addEventListener('message', h);
      window.postMessage({ src: 'hox-c', id, cmd: 'run', mrn, q }, location.origin);
    });
  }
  function pingPage() {
    const id = 'hn' + (++seq) + Date.now();
    return new Promise(r => {
      const tm = setTimeout(() => { window.removeEventListener('message', h); r(''); }, 800);
      function h(e) {
        const d = e.data;
        if (e.source !== window || !d || d.src !== 'hox-p' || d.id !== id) return;
        clearTimeout(tm); window.removeEventListener('message', h); r(String(d.mrn || ''));
      }
      window.addEventListener('message', h);
      window.postMessage({ src: 'hox-c', id, cmd: 'ping' }, location.origin);
    });
  }

  async function copyText(txt, btn) {
    let ok = false;
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(txt); ok = true; } } catch (e) {}
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = txt; ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
    }
    if (btn) {
      const orig = btn.dataset.orig || btn.textContent;
      btn.dataset.orig = orig;
      btn.textContent = ok ? '✔ 已複製' : '複製失敗';
      setTimeout(() => { if (btn.isConnected) btn.textContent = orig; }, 1500);
    }
    return ok;
  }

  async function runNote(kind) {
    if (S.running) return;
    try {
      let mrn = String(S.mrn || '').replace(/\D/g, '');
      if (!mrn) { mrn = (await pingPage()).replace(/\D/g, ''); if (mrn) S.mrn = mrn; }
      if (!/^\d{7,9}$/.test(mrn)) { S.msg = '請輸入病歷號（或先在 A+ 畫面打開一位病人）'; render(); return; }
      const q = (S.prompts && S.prompts[kind]) || (H && H.NOTE_PROMPTS && H.NOTE_PROMPTS[kind]) || '';
      if (!q) { S.msg = '找不到 Prompt，請重新整理頁面再點一次書籤'; render(); return; }
      S.running = true; S.step = '準備中'; S.msg = ''; S.res = null; render();
      const text = await runPage(mrn, q, s => { S.step = s; render(); });
      S.res = { kind, mrn, raw: text, secs: H.parseNote(kind, text) };
    } catch (e) {
      S.msg = (kind === 'progress' ? 'Progress note' : 'Discharge note') + ' 產生失敗：' + (e && e.message || e);
    }
    S.running = false; S.step = ''; render();
  }

  // ---------- 畫面 ----------
  const host = document.createElement('div');
  host.id = 'hox-note-root';
  // 若頁面已有「🔄 交班」浮動鈕，往上避開避免重疊
  const hasHox = !!document.getElementById('hox-root');
  host.style.cssText = 'position:fixed;right:16px;bottom:' + (hasHox ? 68 : 16) + 'px;z-index:2147483001';
  const root = host.attachShadow({ mode: 'open' });
  document.documentElement.appendChild(host);

  const CSS = `
  *{box-sizing:border-box;font-family:"Microsoft JhengHei","Noto Sans TC",sans-serif}
  .fab{background:#0b5563;color:#fff;border:0;border-radius:24px;padding:10px 16px;font-size:16px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.3)}
  .pn{position:fixed;right:16px;bottom:16px;width:min(560px,96vw);height:min(86vh,900px);background:#fff;color:#0f262b;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;font-size:14px}
  .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#0b5563;color:#fff;border-radius:14px 14px 0 0}
  .hd b{flex:1;font-size:16px}
  .hd button{background:transparent;color:#fff;border:1px solid #fff;border-radius:8px;padding:4px 10px;cursor:pointer;font:inherit}
  .bd{flex:1;overflow:auto;padding:10px 12px}
  button{font:inherit;border:1px solid #0b5563;background:#fff;color:#0b5563;border-radius:8px;padding:5px 11px;cursor:pointer}
  button.p{background:#0b5563;color:#fff}
  button:disabled{opacity:.5;cursor:default}
  .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}
  input[type=text]{font:inherit;padding:5px 8px;border:1px solid #bbb;border-radius:8px}
  textarea{width:100%;font:13px/1.45 Consolas,"Microsoft JhengHei",monospace;padding:6px;border:1px solid #bbb;border-radius:8px;resize:vertical}
  .msg{background:#fff6d6;border:1px solid #e8cf73;border-radius:8px;padding:6px 8px;margin:6px 0}
  .card{background:#f3f8f9;border:1px solid #d5e4e7;border-radius:10px;padding:10px;margin:8px 0}
  .col{margin:8px 0}
  .col .h{display:flex;gap:6px;align-items:center;font-weight:bold;color:#0b5563;margin-bottom:3px}
  .st{font-size:12px;color:#587076}
  .mut{color:#587076;font-size:12px}
  details{margin-top:6px}summary{cursor:pointer;color:#587076;font-size:12px}
  pre{white-space:pre-wrap;font-size:12px;background:#fff;border:1px solid #ddd;border-radius:6px;padding:6px;max-height:240px;overflow:auto}`;

  function render() {
    if (!S.open) { root.innerHTML = `<style>${CSS}</style><button class="fab" data-open>📝 A+ 病歷</button>`; return; }
    let b = '';
    if (S.msg) b += `<div class="msg">${esc(S.msg)}</div>`;
    b += `<div class="row">
      <input type="text" id="mrn" maxlength="9" placeholder="病歷號（8 碼，空白＝目前 A+ 病人）" value="${esc(S.mrn)}" style="width:230px" ${S.running ? 'disabled' : ''}>
      <button data-cur ${S.running ? 'disabled' : ''} title="帶入目前 A+ 畫面開啟的病人">帶入目前病人</button>
      <button data-tp ${S.running ? 'disabled' : ''}>${S.showPrompt ? '收起 Prompt' : '⚙ Prompt'}</button>
    </div>
    <div class="row">
      <button class="p" data-run="progress" ${S.running ? 'disabled' : ''}>📝 Progress note</button>
      <button class="p" data-run="discharge" ${S.running ? 'disabled' : ''}>📋 Discharge note</button>
      ${S.running ? `<span class="st">${esc(S.step || '執行中…')}</span>` : ''}
    </div>`;
    if (S.showPrompt) {
      b += `<div class="card">
        <div class="mut"><b>Progress note Prompt</b>（只存在這台瀏覽器）</div>
        <textarea id="np-prog" rows="4">${esc(S.prompts.progress)}</textarea>
        <div class="mut" style="margin-top:6px"><b>Discharge note Prompt</b></div>
        <textarea id="np-dc" rows="6">${esc(S.prompts.discharge)}</textarea>
        <div class="row"><button class="p" data-psave>儲存</button><button data-preset>恢復預設</button></div>
      </div>`;
    }
    if (S.res) {
      const r = S.res, title = r.kind === 'progress' ? '📝 Progress note' : '📋 Discharge note';
      b += `<div class="card">
        <div class="row" style="margin-top:0"><b>${title}（${esc(r.mrn)}）</b>
          <button style="margin-left:auto" data-cp="all">📋 複製全部</button></div>`;
      r.secs.forEach(s => {
        const rowsN = Math.min(12, Math.max(2, String(s.text || '').split('\n').length + 1));
        b += `<div class="col"><div class="h"><span>${esc(s.label)}</span>
          <button style="margin-left:auto;padding:2px 8px;font-size:12px" data-cp="${esc(s.key)}">📋 複製</button></div>
          <textarea rows="${rowsN}" data-tx="${esc(s.key)}" placeholder="（A+ 未輸出此段落，可看下方原始回覆或手動補寫）">${esc(s.text)}</textarea></div>`;
      });
      b += `<details><summary>A+ 原始回覆</summary><pre>${esc(r.raw)}</pre></details></div>`;
    } else if (!S.running) {
      b += '<p class="mut">按上方「📝 Progress note」或「📋 Discharge note」，會自動呼叫目前頁面的「A+我要問」並依欄位切好，點一下「📋 複製」即可直接貼進病歷系統。</p>';
    }
    const sc = root.querySelector('.bd'), top = sc ? sc.scrollTop : 0;
    root.innerHTML = `<style>${CSS}</style><div class="pn"><div class="hd"><b>📝 A+ 病歷</b><button data-close>－</button></div><div class="bd">${b}</div></div>`;
    const sc2 = root.querySelector('.bd'); if (sc2) sc2.scrollTop = top;
  }

  root.addEventListener('click', async e => {
    const t = e.target.closest('[data-open],[data-close],[data-cur],[data-run],[data-tp],[data-psave],[data-preset],[data-cp]');
    if (!t) return;
    if (t.hasAttribute('data-open')) {
      S.open = true;
      if (!S.mrn) S.mrn = (await pingPage()).replace(/\D/g, '');
      render(); return;
    }
    if (t.hasAttribute('data-close')) { S.open = false; render(); return; }
    if (t.hasAttribute('data-cur')) {
      const m = (await pingPage()).replace(/\D/g, '');
      if (m) { S.mrn = m; S.msg = ''; } else S.msg = '目前 A+ 頁面還沒載入病人資料';
      render(); return;
    }
    if (t.hasAttribute('data-run')) { runNote(t.getAttribute('data-run')); return; }
    if (t.hasAttribute('data-tp')) { S.showPrompt = !S.showPrompt; render(); return; }
    if (t.hasAttribute('data-psave')) {
      S.prompts = { progress: root.getElementById('np-prog').value, discharge: root.getElementById('np-dc').value };
      savePrompts(S.prompts); S.showPrompt = false; S.msg = 'Prompt 已儲存'; render(); return;
    }
    if (t.hasAttribute('data-preset')) { S.prompts = resetPrompts(); S.msg = '已恢復預設 Prompt'; render(); return; }
    if (t.hasAttribute('data-cp')) {
      if (!S.res) return;
      const k = t.getAttribute('data-cp');
      if (k === 'all') {
        const txt = S.res.secs.map(s => (s.label + '\n' + (s.text || '')).trim()).join('\n\n');
        await copyText(txt, t);
      } else {
        const s = S.res.secs.find(x => x.key === k);
        if (s) await copyText(s.text || '', t);
      }
      return;
    }
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'mrn') S.mrn = t.value.replace(/\D/g, '');
    if (t.hasAttribute && t.hasAttribute('data-tx') && S.res) {
      const k = t.getAttribute('data-tx'), s = S.res.secs.find(x => x.key === k);
      if (s) s.text = t.value;
    }
  });
  root.addEventListener('keydown', e => { e.stopPropagation(); });

  render();
})();
