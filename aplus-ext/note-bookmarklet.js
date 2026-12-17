/* A+ 病歷寫作面板：書籤載入器（在 A+巡房大聯盟頁面點一下 → 載入 core.js、page.js、note.js 開出「📝 A+ 病歷」面板）。
   不需登入交班單、不連科務入口；資料只留在瀏覽器目前頁面。 */
(async function () {
  const root = document.getElementById('hox-note-root');
  if (root) { const b = root.shadowRoot && root.shadowRoot.querySelector('[data-open]'); if (b) b.click(); return; }
  if (!/巡房大聯盟|%E5%B7%A1%E6%88%BF%E5%A4%A7%E8%81%AF%E7%9B%9F/.test(location.href)) { alert('請在 A+巡房大聯盟 頁面點這個書籤。'); return; }
  const base = window.__hoxNoteBase || 'https://raw.githubusercontent.com/ttimcom-hue/Uro-OR/main/aplus-ext/';
  const get = async f => { const r = await fetch(base + f + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.text(); };
  const [core, page, note] = await Promise.all(['core.js', 'page.js', 'note.js'].map(get));
  if (!window.HOX || !window.HOX.parseNote) new Function(core + '\n;window.HOX = HOX;')();
  if (!window.__hoxPage) new Function('chrome', page)(undefined);
  new Function(note)();
  for (let i = 0; i < 40; i++) {
    const h = document.getElementById('hox-note-root'), b = h && h.shadowRoot && h.shadowRoot.querySelector('[data-open]');
    if (b) { b.click(); break; }
    await new Promise(r => setTimeout(r, 50));
  }
})().catch(e => alert('A+ 病歷面板載入失敗：' + (e && e.message || e) + '\n這台電腦或醫院網頁可能擋掉外部程式。'));
