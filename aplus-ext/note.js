/* A+ 病歷寫作面板：獨立浮動面板（由「📝 A+ 病歷」書籤載入，在 A+巡房大聯盟頁面執行）。
   功能：Progress note（SOAP）與 Discharge note（出院病歷摘要），支援單人與多位病人批次產生。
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

  // 從文字中抽出所有 7–9 碼病歷號（支援換行、空白、逗號、或貼上含床號/姓名的清單），依序去重
  function parseMrns(text) {
    const out = [], seen = {};
    const m = String(text || '').match(/(?:^|\D)(\d{7,9})(?!\d)/g) || [];
    m.forEach(x => {
      const id = x.replace(/\D/g, '');
      if (id && !seen[id]) { seen[id] = 1; out.push(id); }
    });
    return out;
  }

  const S = {
    open: false, mrnText: '', running: false, stop: false, step: '', msg: '',
    prompts: loadPrompts(), showPrompt: false, results: []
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
      let mrns = parseMrns(S.mrnText);
      if (!mrns.length) {
        const cur = (await pingPage()).replace(/\D/g, '');
        if (/^\d{7,9}$/.test(cur)) { mrns = [cur]; S.mrnText = cur; }
      }
      if (!mrns.length) { S.msg = '請輸入病歷號（可多筆，換行或空白隔開；或先在 A+ 畫面打開一位病人）'; render(); return; }
      const q = (S.prompts && S.prompts[kind]) || (H && H.NOTE_PROMPTS && H.NOTE_PROMPTS[kind]) || '';
      if (!q) { S.msg = '找不到 Prompt，請重新整理頁面再點一次書籤'; render(); return; }
      S.running = true; S.stop = false; S.msg = '';
      S.results = mrns.map(m => ({ mrn: m, kind, st: 'wait', step: '排隊中', err: '', raw: '', secs: [] }));
      render();
      for (let i = 0; i < S.results.length; i++) {
        if (S.stop) break;
        const item = S.results[i];
        item.st = 'run'; item.step = '準備中';
        S.step = (mrns.length > 1 ? `第 ${i + 1}/${mrns.length} 位（${item.mrn}）：` : '') + item.step;
        render();
        try {
          const text = await runPage(item.mrn, q, s => {
            item.step = s;
            S.step = (mrns.length > 1 ? `第 ${i + 1}/${mrns.length} 位（${item.mrn}）：` : '') + s;
            render();
          });
          item.raw = text;
          item.secs = H.parseNote(kind, text);
          item.st = 'ok'; item.step = '';
        } catch (e) {
          item.st = 'err'; item.step = ''; item.err = String(e && e.message || e);
        }
        render();
      }
      if (S.stop) S.msg = '已停止（已完成前面產生的病人）';
    } catch (e) {
      S.msg = (kind === 'progress' ? 'Progress note' : 'Discharge note') + ' 產生失敗：' + (e && e.message || e);
    }
    S.running = false; S.stop = false; S.step = ''; render();
  }

  // ---------- 畫面 ----------
  const host = document.createElement('div');
  host.id = 'hox-note-root';
  const hasHox = !!document.getElementById('hox-root');
  host.style.cssText = 'position:fixed;right:16px;bottom:' + (hasHox ? 68 : 16) + 'px;z-index:2147483001';
  const root = host.attachShadow({ mode: 'open' });
  document.documentElement.appendChild(host);

  const CSS = `
  *{box-sizing:border-box;font-family:"Microsoft JhengHei","Noto Sans TC",sans-serif}
  .fab{background:#0b5563;color:#fff;border:0;border-radius:24px;padding:10px 16px;font-size:16px;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.3)}
  .pn{position:fixed;right:16px;bottom:16px;width:min(580px,96vw);height:min(88vh,920px);background:#fff;color:#0f262b;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.35);display:flex;flex-direction:column;font-size:14px}
  .hd{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#0b5563;color:#fff;border-radius:14px 14px 0 0}
  .hd b{flex:1;font-size:16px}
  .hd button{background:transparent;color:#fff;border:1px solid #fff;border-radius:8px;padding:4px 10px;cursor:pointer;font:inherit}
  .bd{flex:1;overflow:auto;padding:10px 12px}
  button{font:inherit;border:1px solid #0b5563;background:#fff;color:#0b5563;border-radius:8px;padding:5px 11px;cursor:pointer}
  button.p{background:#0b5563;color:#fff}
  button:disabled{opacity:.5;cursor:default}
  .row{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}
  textarea{width:100%;font:13px/1.45 Consolas,"Microsoft JhengHei",monospace;padding:6px;border:1px solid #bbb;border-radius:8px;resize:vertical}
  .msg{background:#fff6d6;border:1px solid #e8cf73;border-radius:8px;padding:6px 8px;margin:6px 0}
  .err{background:#fde8e6;border:1px solid #e9a29b;color:#8c1d13;border-radius:8px;padding:6px 8px;margin:4px 0;font-size:13px}
  .card{background:#f3f8f9;border:1px solid #d5e4e7;border-radius:10px;padding:10px;margin:8px 0}
  .col{margin:8px 0}
  .col .h{display:flex;gap:6px;align-items:center;font-weight:bold;color:#0b5563;margin-bottom:3px}
  .st{font-size:12px;color:#587076}
  .mut{color:#587076;font-size:12px}
  details{margin-top:6px}summary{cursor:pointer;color:#587076;font-size:12px}
  pre{white-space:pre-wrap;font-size:12px;background:#fff;border:1px solid #ddd;border-radius:6px;padding:6px;max-height:240px;overflow:auto}`;

  const itemText = r => r.secs.map(s => (s.label + '\n' + (s.text || '')).trim()).join('\n\n');

  function render() {
    if (!S.open) { root.innerHTML = `<style>${CSS}</style><button class="fab" data-open>📝 A+ 病歷</button>`; return; }
    const mrns = parseMrns(S.mrnText);
    let b = '';
    if (S.msg) b += `<div class="msg">${esc(S.msg)}</div>`;
    b += `<div class="mut">病歷號（可貼多位：換行、空白或逗號隔開；空白＝目前 A+ 病人）${mrns.length ? `・已辨識 <b>${mrns.length}</b> 位` : ''}</div>
    <textarea id="mrn" rows="2" placeholder="例：31206489&#10;31206490 31206491" ${S.running ? 'disabled' : ''}>${esc(S.mrnText)}</textarea>
    <div class="row">
      <button data-cur ${S.running ? 'disabled' : ''} title="加入目前 A+ 畫面開啟的病人">＋ 帶入目前病人</button>
      <button data-clr ${S.running || !S.mrnText ? 'disabled' : ''}>清空</button>
      <button data-tp ${S.running ? 'disabled' : ''}>${S.showPrompt ? '收起 Prompt' : '⚙ Prompt'}</button>
    </div>
    <div class="row">
      <button class="p" data-run="progress" ${S.running ? 'disabled' : ''}>📝 Progress note${mrns.length > 1 ? ` (${mrns.length}位)` : ''}</button>
      <button class="p" data-run="discharge" ${S.running ? 'disabled' : ''}>📋 Discharge note${mrns.length > 1 ? ` (${mrns.length}位)` : ''}</button>
      ${S.running ? '<button data-stop>⏹ 停止</button>' : ''}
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
    const okCount = S.results.filter(r => r.st === 'ok').length;
    if (S.results.length > 1 && okCount > 1) {
      b += `<div class="row"><span class="mut">已完成 ${okCount} / ${S.results.length} 位</span>
        <button style="margin-left:auto" data-cpall>📋 複製全部病人（${okCount} 位）</button></div>`;
    }
    if (S.results.length) {
      S.results.forEach((r, idx) => {
        const title = (r.kind === 'progress' ? '📝 Progress note' : '📋 Discharge note') + `（${esc(r.mrn)}）`;
        if (r.st === 'wait' || r.st === 'run') {
          b += `<div class="card"><div class="row" style="margin:0"><b>${title}</b><span class="st" style="margin-left:auto">${esc(r.step)}</span></div></div>`;
          return;
        }
        if (r.st === 'err') {
          b += `<div class="card"><div class="row" style="margin:0"><b>${title}</b></div><div class="err">失敗：${esc(r.err)}</div></div>`;
          return;
        }
        b += `<div class="card">
          <div class="row" style="margin-top:0"><b>${title}</b>
            <button style="margin-left:auto" data-cp="${idx}|all">📋 複製整份</button></div>`;
        r.secs.forEach(s => {
          const rowsN = Math.min(12, Math.max(2, String(s.text || '').split('\n').length + 1));
          b += `<div class="col"><div class="h"><span>${esc(s.label)}</span>
            <button style="margin-left:auto;padding:2px 8px;font-size:12px" data-cp="${idx}|${esc(s.key)}">📋 複製</button></div>
            <textarea rows="${rowsN}" data-tx="${idx}|${esc(s.key)}" placeholder="（A+ 未輸出此段落，可看下方原始回覆或手動補寫）">${esc(s.text)}</textarea></div>`;
        });
        b += `<details><summary>A+ 原始回覆</summary><pre>${esc(r.raw)}</pre></details></div>`;
      });
    } else if (!S.running) {
      b += '<p class="mut">支援單人或假日值班批次貼入多位病歷號：按「📝 Progress note」或「📋 Discharge note」，會依序呼叫「A+我要問」並切好欄位，點「📋 複製」即可直接貼進病歷系統。</p>';
    }
    const a = root.activeElement;
    if (a && a.id === 'mrn' && !S.running) return;
    const sc = root.querySelector('.bd'), top = sc ? sc.scrollTop : 0;
    root.innerHTML = `<style>${CSS}</style><div class="pn"><div class="hd"><b>📝 A+ 病歷</b><button data-close>－</button></div><div class="bd">${b}</div></div>`;
    const sc2 = root.querySelector('.bd'); if (sc2) sc2.scrollTop = top;
  }

  root.addEventListener('click', async e => {
    const t = e.target.closest('[data-open],[data-close],[data-cur],[data-clr],[data-run],[data-stop],[data-tp],[data-psave],[data-preset],[data-cp],[data-cpall]');
    if (!t) return;
    if (t.hasAttribute('data-open')) {
      S.open = true;
      if (!S.mrnText) S.mrnText = (await pingPage()).replace(/\D/g, '');
      render(); return;
    }
    if (t.hasAttribute('data-close')) { S.open = false; render(); return; }
    if (t.hasAttribute('data-cur')) {
      const m = (await pingPage()).replace(/\D/g, '');
      if (!m) { S.msg = '目前 A+ 頁面還沒載入病人資料'; render(); return; }
      const list = parseMrns(S.mrnText);
      if (list.indexOf(m) < 0) S.mrnText = (S.mrnText.trim() ? S.mrnText.trim() + '\n' : '') + m;
      S.msg = ''; render(); return;
    }
    if (t.hasAttribute('data-clr')) { S.mrnText = ''; S.msg = ''; render(); return; }
    if (t.hasAttribute('data-run')) { runNote(t.getAttribute('data-run')); return; }
    if (t.hasAttribute('data-stop')) { S.stop = true; S.msg = '跑完目前這位就停…'; render(); return; }
    if (t.hasAttribute('data-tp')) { S.showPrompt = !S.showPrompt; render(); return; }
    if (t.hasAttribute('data-psave')) {
      S.prompts = { progress: root.getElementById('np-prog').value, discharge: root.getElementById('np-dc').value };
      savePrompts(S.prompts); S.showPrompt = false; S.msg = 'Prompt 已儲存'; render(); return;
    }
    if (t.hasAttribute('data-preset')) { S.prompts = resetPrompts(); S.msg = '已恢復預設 Prompt'; render(); return; }
    if (t.hasAttribute('data-cpall')) {
      const oks = S.results.filter(r => r.st === 'ok');
      if (!oks.length) return;
      const txt = oks.map(r => `===== ${r.mrn} =====\n` + itemText(r)).join('\n\n');
      await copyText(txt, t); return;
    }
    if (t.hasAttribute('data-cp')) {
      const [idx, k] = t.getAttribute('data-cp').split('|'), r = S.results[+idx];
      if (!r) return;
      if (k === 'all') { await copyText(itemText(r), t); return; }
      const s = r.secs.find(x => x.key === k);
      if (s) await copyText(s.text || '', t);
      return;
    }
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'mrn') { S.mrnText = t.value; return; }
    if (t.hasAttribute && t.hasAttribute('data-tx')) {
      const [idx, k] = t.getAttribute('data-tx').split('|'), r = S.results[+idx];
      const s = r && r.secs.find(x => x.key === k);
      if (s) s.text = t.value;
    }
  });
  root.addEventListener('focusout', e => { if (e.target && e.target.id === 'mrn' && !S.running && !e.relatedTarget) setTimeout(render, 0); });
  root.addEventListener('keydown', e => { e.stopPropagation(); });

  render();
})();
