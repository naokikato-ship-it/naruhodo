/* mirai-presentation ページの中で走る検査。
   依存なし。ブラウザでページを開いた状態で window.__nhInspect(conf) を呼ぶと、結果（JSON にできる値）を返す。
   check.py がこれを流し込んで使う。ブラウザを操作できる道具（開発者ツール、ブラウザ操作の MCP など）からも、そのまま流し込める。
   conf: { palette:'mirai'|'none', minFont:11, frames:'section' など（スライドのとき）, orphan:3, cap:12 } */
(function () {
'use strict';

const INLINE = new Set(['inline', 'inline-block', 'inline-flex', 'inline-grid', 'contents', 'ruby', 'ruby-base', 'ruby-text']);
const TAIL_PUNCT = /[。、，．！？!?）)」』】〉》…・：:；;\s]/g;
const HEAD_NG = '、。，．・：；？！゛゜ヽヾゝゞ々ー）］｝」』】〉》ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ';
const TAIL_NG = '（［｛「『【〈《';
const PARTICLE = 'をはがにでとへも';
const UNIT = '年度|年間|年|か月|カ月|ヶ月|月|日間|日|時間|時|分|秒|万円|億円|兆円|円|万人|万|億|兆|人|名|件|本|個|回|倍|点|枚|区分|歳|％|%|ポイント|単位|項目|つ|割|社|団体|議席|票|位|番|号|条|項|章|期|次|版|種|段階|度|級|類|km|kg|cm|mm';
const TOKENS = [
  { kind: 'num', level: 'fix', re: new RegExp('(?:令和|平成|昭和|西暦|第|約|計|全|満)?[0-9０-９][0-9０-９.,．，]*(?:[〜~\\-−–][0-9０-９.,]+)?(?:' + UNIT + ')?', 'g') },
  { kind: 'latin', level: 'fix', re: /[A-Za-z][A-Za-z0-9_.+\-]{1,19}/g },
  { kind: 'kana', level: 'see', re: /[ァ-ヴー]{3,12}/g },
  { kind: 'quote', level: 'see', re: /「[^「」\n]{1,12}」/g }
];
const MIRAI = ['30BCA7', '089781', '0F8472', '64D8C6', 'BCECD3', 'E2F6F3', 'EEF6E2', 'F7F741', 'FFFF00', 'E63946', '1F2937', '1E2939', '101828'];
const MIRAI_JP = ['Noto Sans JP'];
const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', '-apple-system', 'blinkmacsystemfont', 'emoji', 'math', 'fangsong']);

async function inspect(c) {
  const conf = Object.assign({ palette: 'mirai', minFont: 11, frames: '', orphan: 3, cap: 12 }, c || {});
  const out = { meta: {}, findings: [], stats: {}, frames: [] };
  const counts = {};
  const sx = window.scrollX, sy = window.scrollY;
  const VW = document.documentElement.clientWidth;
  const csCache = new WeakMap();
  const CS = el => { let s = csCache.get(el); if (!s) { s = getComputedStyle(el); csCache.set(el, s); } return s; };
  const R = el => { const r = el.getBoundingClientRect(); return { l: r.left + sx, t: r.top + sy, r: r.right + sx, b: r.bottom + sy, w: r.width, h: r.height }; };
  const px = v => Math.round(v * 10) / 10;
  const snip = (t, n) => { t = (t || '').replace(/\s+/g, ' ').trim(); n = n || 34; return t.length > n ? t.slice(0, n) + '…' : t; };

  function where(el) {
    const parts = []; let e = el, n = 0;
    while (e && e.nodeType === 1 && e !== document.body && n < 4) {
      let s = e.tagName.toLowerCase();
      if (e.id) s += '#' + e.id;
      else if (e.classList && e.classList.length) s += '.' + Array.from(e.classList).slice(0, 2).join('.');
      parts.unshift(s); if (e.id) break; e = e.parentElement; n++;
    }
    return parts.join(' > ');
  }
  const seenFinding = new Set();
  function add(level, cat, code, msg, el, text) {
    const sig = code + '|' + msg + '|' + (el && el.nodeType === 1 ? where(el) : '') + '|' + (text != null ? snip(text, 44) : '');
    if (seenFinding.has(sig)) return; seenFinding.add(sig);
    counts[code] = (counts[code] || 0) + 1;
    if (counts[code] > conf.cap) return;
    const f = { level: level, cat: cat, code: code, msg: msg };
    if (el && el.nodeType === 1) { f.where = where(el); const r = R(el); f.y = Math.round(r.t); f.x = Math.round(r.l); }
    if (text != null) f.text = snip(text, 44);
    out.findings.push(f);
  }
  function vis(el) {
    if (!el || el.nodeType !== 1 || !el.isConnected) return false;
    if (el.checkVisibility) {
      if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true })) return false;
    } else { const s = CS(el); if (s.display === 'none' || s.visibility !== 'visible') return false; }
    const r = el.getBoundingClientRect();
    return r.width > 1.5 && r.height > 1.5;
  }

  /* ---------- 色の道具 ---------- */
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const colCache = new Map();
  function rgba(str) {
    if (!str) return [0, 0, 0, 0];
    let v = colCache.get(str); if (v) return v;
    const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s\/]+([\d.]+%?))?\s*\)$/.exec(str);
    if (m) { let a = m[4] == null ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])); v = [+m[1], +m[2], +m[3], a]; }
    else {
      cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = str; cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data; const a = d[3] / 255;
      v = a ? [d[0], d[1], d[2], a] : [0, 0, 0, 0];
    }
    colCache.set(str, v); return v;
  }
  const over = (fg, bg) => [fg[0] * fg[3] + bg[0] * (1 - fg[3]), fg[1] * fg[3] + bg[1] * (1 - fg[3]), fg[2] * fg[3] + bg[2] * (1 - fg[3])];
  const hex = c => '#' + c.slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const unhex = h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  function lum(c) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  function contrast(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function hsl(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    return [h, s, l];
  }
  function hueName(h) { return h < 15 || h >= 345 ? '赤' : h < 45 ? '橙' : h < 70 ? '黄' : h < 158 ? '緑' : h < 185 ? 'ティール' : h < 200 ? '水色' : h < 250 ? '青' : h < 290 ? '紫' : 'ピンク'; }
  const isNeutral = c => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) <= 14;
  const PAL = MIRAI.map(unhex);
  function inMirai(c) {
    if (isNeutral(c)) return true;
    for (const p of PAL) { if (Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) <= 18) return true; }
    const [h, s] = hsl(c);
    return h >= 158 && h <= 182 && s >= 0.15;   /* ティールの濃淡 */
  }
  const bgCache = new WeakMap();
  function bgOf(el) {   /* その要素の後ろに見えている色。画像やグラデーションが挟まると null */
    if (bgCache.has(el)) return bgCache.get(el);
    const layers = []; let e = el, unknown = false;
    while (e && e.nodeType === 1) {
      const s = CS(e);
      if (s.backgroundImage && s.backgroundImage !== 'none') { unknown = true; break; }
      const col = rgba(s.backgroundColor);
      if (col[3] > 0) { layers.push(col); if (col[3] >= 0.99) break; }
      e = e.parentElement;
    }
    let v = null;
    if (!unknown) { v = [255, 255, 255]; for (let i = layers.length - 1; i >= 0; i--) v = over(layers[i], v); }
    bgCache.set(el, v); return v;
  }
  function paintsBox(el) {
    const s = CS(el);
    if (rgba(s.backgroundColor)[3] > 0.03) return true;
    if (s.backgroundImage && s.backgroundImage !== 'none') return true;
    for (const d of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(s['border' + d + 'Width']) > 0 && s['border' + d + 'Style'] !== 'none' && rgba(s['border' + d + 'Color'])[3] > 0.03) return true;
    }
    return s.overflowX !== 'visible' || s.overflowY !== 'visible';
  }
  function isCard(el) {
    const s = CS(el);
    if (rgba(s.backgroundColor)[3] > 0.03) return true;
    let n = 0;
    for (const d of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s['border' + d + 'Width']) > 0 && s['border' + d + 'Style'] !== 'none') n++;
    return n >= 3;
  }

  /* ---------- ページの基本 ---------- */
  const de = document.documentElement;
  out.meta = {
    title: document.title || '', lang: de.getAttribute('lang') || '', width: VW, viewportHeight: window.innerHeight,
    docWidth: de.scrollWidth, docHeight: Math.max(de.scrollHeight, document.body ? document.body.scrollHeight : 0),
    viewportMeta: !!document.querySelector('meta[name="viewport"]')
  };
  const bodyText = document.body ? document.body.innerText || '' : '';
  const jpRatio = (bodyText.match(/[ぁ-んァ-ヶ一-龥]/g) || []).length / Math.max(1, bodyText.replace(/\s/g, '').length);
  if (jpRatio > 0.3 && !/^ja/i.test(out.meta.lang)) add('fix', '基本', 'lang', '<html lang="ja"> が無い。文節での折り返しが効かず、端末によっては漢字が別の字形で出る', de);
  if (!out.meta.viewportMeta && !conf.frames) add('fix', '基本', 'viewport', '<meta name="viewport" content="width=device-width, initial-scale=1"> が無い。スマホで縮んで表示される', de);
  if (!out.meta.title.trim()) add('see', '基本', 'title', '<title> が空', de);
  if (window.__nhErrors && window.__nhErrors.length) window.__nhErrors.slice(0, 5).forEach(m => add('fix', '基本', 'jserror', 'スクリプトのエラー：' + m));

  /* ---------- 字のかたまりを集める ---------- */
  const blocks = new Map();
  const svgTexts = new Set();
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) {
    const n = tw.currentNode;
    if (!n.nodeValue || !n.nodeValue.trim()) continue;
    const p = n.parentElement; if (!p) continue;
    if (p.closest('script,style,noscript,template,[data-nh-skip],#__nh_report')) continue;
    if (p.closest('svg')) { const t = p.closest('text'); if (t && vis(t)) svgTexts.add(t); continue; }
    if (!vis(p)) continue;
    let b = p; while (b && b !== document.body && INLINE.has(CS(b).display)) b = b.parentElement;
    if (!b) continue;
    let rec = blocks.get(b); if (!rec) { rec = { el: b, nodes: [] }; blocks.set(b, rec); }
    rec.nodes.push(n);
  }
  function nextNode(n) { if (n.firstChild) return n.firstChild; while (n) { if (n.nextSibling) return n.nextSibling; n = n.parentNode; } return null; }
  function breakBetween(a, b) {
    let n = a, guard = 0;
    while (n && n !== b && guard++ < 4000) {
      n = nextNode(n);
      if (n && n.nodeType === 1 && !n.contains(b)) {
        if (n.tagName === 'BR') return true;
        const s = CS(n); if (s.display !== 'none' && !INLINE.has(s.display) && !/absolute|fixed/.test(s.position)) return true;
      }
    }
    return false;
  }
  const range = document.createRange();
  function layout(rec) {
    const chars = []; let prev = null; let slack = 0; let sp = false;
    for (const n of rec.nodes) {
      let forced = prev ? breakBetween(prev, n) : false;
      const preWS = /^(pre|pre-wrap|pre-line|break-spaces)/.test(CS(n.parentElement).whiteSpace || '');
      const s = n.nodeValue; let i = 0, measured = false;
      for (const ch of s) {
        const len = ch.length; range.setStart(n, i); range.setEnd(n, i + len); i += len;
        const rs = range.getClientRects(); if (!rs.length) continue;
        const r = rs[0];
        if (r.width < 0.05 && (r.height < 0.05 || /\s/.test(ch))) { if (/\s/.test(ch)) { sp = true; if (ch === '\n' && preWS) forced = true; } continue; }
        if (!measured) { measured = true; const lh = parseFloat(CS(n.parentElement).lineHeight); if (lh) slack = Math.max(slack, (r.height - lh) / 2); }
        chars.push({ ch: ch, l: r.left + sx, t: r.top + sy, r: r.right + sx, b: r.bottom + sy, forced: forced, node: n, sp: sp });
        forced = false; sp = false;
      }
      prev = n;
    }
    rec.slack = Math.max(0, slack);
    const lines = []; let cur = null, last = null;
    for (const c of chars) {
      let same = false;
      if (cur) {
        const ov = Math.min(c.b, cur.b) - Math.max(c.t, cur.t), minH = Math.min(c.b - c.t, cur.b - cur.t);
        same = ov >= 0.5 * minH && !(c.r <= last.l + 0.5 && c.t > last.t + 2);
      }
      if (!same) { cur = { chars: [c], t: c.t, b: c.b, l: c.l, r: c.r, forced: !!c.forced, start: 0 }; lines.push(cur); }
      else { cur.chars.push(c); cur.t = Math.min(cur.t, c.t); cur.b = Math.max(cur.b, c.b); cur.l = Math.min(cur.l, c.l); cur.r = Math.max(cur.r, c.r); }
      last = c;
    }
    let idx = 0;
    for (const ln of lines) { ln.start = idx; ln.text = ln.chars.map(x => x.ch).join(''); idx += ln.chars.length; }
    rec.chars = chars; rec.lines = lines; rec.text = chars.map(x => x.ch).join('');
    if (chars.length) {
      rec.rect = { l: Math.min.apply(null, lines.map(x => x.l)), t: lines[0].t, r: Math.max.apply(null, lines.map(x => x.r)), b: lines[lines.length - 1].b };
      for (const ln of lines) rec.rect.t = Math.min(rec.rect.t, ln.t), rec.rect.b = Math.max(rec.rect.b, ln.b);
    }
    const s = CS(rec.el);
    rec.fs = parseFloat(s.fontSize) || 16; rec.fw = parseInt(s.fontWeight, 10) || 400;
    rec.heading = /^H[1-6]$/.test(rec.el.tagName) || (rec.fs >= 20 && rec.fw >= 600);
    rec.vertical = /vertical/.test(s.writingMode || '');
    rec.pre = !!rec.el.closest('pre') || /^(pre|pre-wrap|break-spaces)/.test(s.whiteSpace || '');
    rec.fixed = false; let e = rec.el; while (e && e.nodeType === 1) { if (/fixed|sticky/.test(CS(e).position)) { rec.fixed = true; break; } e = e.parentElement; }
  }
  const recs = Array.from(blocks.values());
  recs.forEach(layout);
  const live = recs.filter(r => r.chars.length && !r.vertical);

  /* ---------- はみ出し ---------- */
  if (out.meta.docWidth > VW + 1) {
    add('fix', 'はみ出し', 'hscroll', '横にスクロールが出ている（ページの幅 ' + out.meta.docWidth + 'px／画面 ' + VW + 'px）', de);
    let n = 0;
    for (const el of document.body.querySelectorAll('*')) {
      if (n >= 4) break; if (!vis(el)) continue;
      const r = R(el);
      if (r.r > VW + 1 && r.w <= VW + 400 && !Array.from(el.children).some(k => vis(k) && R(k).r > VW + 1)) {
        let sc = el.parentElement, inScroll = false;
        while (sc && sc !== document.body) { if (/auto|scroll/.test(CS(sc).overflowX)) { inScroll = true; break; } sc = sc.parentElement; }
        if (!inScroll) { add('fix', 'はみ出し', 'hscroll-el', '画面の右に ' + px(r.r - VW) + 'px 出ている', el, el.textContent); n++; }
      }
    }
  }
  for (const el of document.body.querySelectorAll('*')) {
    const s = CS(el);
    if (!/hidden|clip/.test(s.overflowX + s.overflowY)) continue;
    if (!vis(el) || !el.textContent.trim()) continue;
    const dx = el.scrollWidth - el.clientWidth, dy = el.scrollHeight - el.clientHeight;
    const lim = Math.max(2, (parseFloat(s.fontSize) || 16) * 0.3);
    if ((dx > 1 && /hidden|clip/.test(s.overflowX)) || (dy > lim && /hidden|clip/.test(s.overflowY))) {
      add(s.textOverflow === 'ellipsis' ? 'see' : 'fix', 'はみ出し', 'clipped', '中身が切れている（横 ' + Math.max(0, dx) + 'px・縦 ' + Math.max(0, dy) + 'px ぶん隠れている）', el, el.textContent);
    }
  }
  for (const rec of live) {
    let box = rec.el; while (box && box !== document.body && !paintsBox(box)) box = box.parentElement;
    if (!box || box === document.body || box === de) continue;
    const s = CS(box); const b = R(box), t = rec.rect;
    const scX = /auto|scroll|hidden|clip/.test(s.overflowX), scY = /auto|scroll|hidden|clip/.test(s.overflowY);   /* 切れているものは「切れ」で拾う */
    const dr = t.r - b.r, dl = b.l - t.l, db = t.b - b.b, dt = b.t - t.t;
    if (t.r <= b.l || t.l >= b.r || t.b <= b.t || t.t >= b.b) continue;
    let placed = false; for (let e = rec.el; e && e !== box; e = e.parentElement) if (/absolute/.test(CS(e).position)) { placed = true; break; }
    const msgs = [];
    if (!scX && dr > 1) msgs.push('右に ' + px(dr) + 'px'); if (!scX && dl > 1) msgs.push('左に ' + px(dl) + 'px');
    if (!scY && db > 1.5 + rec.slack) msgs.push('下に ' + px(db) + 'px'); if (!scY && dt > 1.5 + rec.slack) msgs.push('上に ' + px(dt) + 'px');
    if (msgs.length) add(placed ? 'see' : 'fix', 'はみ出し', 'spill', '字が箱から出ている（' + msgs.join('・') + '）' + (placed ? '。位置を決めて置いた字なので、意図どおりかを見る' : ''), rec.el, rec.text);
  }

  /* ---------- 字どうしの重なり ---------- */
  {
    const items = [];
    for (const rec of live) {
      if (rec.fixed) continue;
      for (const ln of rec.lines) {
        let run = null;
        for (const c of ln.chars) {
          if (/\s/.test(c.ch)) continue;
          if (!run || run.node !== c.node) { run = { rec: rec, node: c.node, l: c.l, t: c.t, r: c.r, b: c.b, text: '' }; items.push(run); }
          run.l = Math.min(run.l, c.l); run.r = Math.max(run.r, c.r); run.t = Math.min(run.t, c.t); run.b = Math.max(run.b, c.b); run.text += c.ch;
        }
      }
    }
    for (const it of items) { const h = it.b - it.t; it.t += h * 0.18; it.b -= h * 0.18; }
    items.sort((a, b) => a.t - b.t);
    const seen = new Set();
    for (let i = 0; i < items.length; i++) {
      const a = items[i];
      for (let j = i + 1; j < items.length && items[j].t < a.b; j++) {
        const b = items[j]; if (a.rec === b.rec) continue;
        const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
        if (w > 2 && h > 2) {
          const key = where(a.rec.el) + '|' + where(b.rec.el); if (seen.has(key)) continue; seen.add(key);
          add('fix', '重なり', 'overlap', '字が重なっている（相手：「' + snip(b.text, 16) + '」）', a.rec.el, a.text);
        }
      }
    }
  }

  /* ---------- 改行の位置 ---------- */
  for (const rec of live) {
    const L = rec.lines; if (!L.length) continue;
    const short = rec.text.length <= 60;
    const urls = []; { const ur = /(?:https?:\/\/|www\.)[^\s、。）」]+/g; let um; while ((um = ur.exec(rec.text))) urls.push([um.index, um.index + um[0].length]); }
    if (urls.length) add('see', '改行', 'url-text', 'URL を字のまま見せている（途中で折れる）。資料の名前にリンクを張る', rec.el, rec.text);
    const strict = rec.heading || short;
    if (L.length >= 2) {
      const lastLn = L[L.length - 1];
      const core = lastLn.text.replace(TAIL_PUNCT, '');
      const lim = conf.orphan;
      let flagged = false;
      if (!lastLn.forced && core.length <= lim) {
        add(strict ? 'fix' : 'see', '改行', 'orphan', '最後の行が ' + core.length + ' 字だけ（「' + snip(lastLn.text, 8) + '」）', rec.el, rec.text); flagged = true;
      }
      if (!flagged && rec.heading && !L.some((x, i) => i && x.forced)) {
        const ws = L.map(x => x.r - x.l), mx = Math.max.apply(null, ws);
        if (ws[ws.length - 1] < mx * 0.3) add('see', '改行', 'balance', '見出しの最後の行が短い（いちばん長い行の ' + Math.round(ws[ws.length - 1] / mx * 100) + '%）', rec.el, rec.text);
      }
      /* 語の途中で折れていないか */
      const bounds = []; for (let i = 1; i < L.length; i++) if (!L[i].forced && !(rec.chars[L[i].start] || {}).sp) bounds.push(L[i].start);
      if (bounds.length) {
        const hit = new Set();
        for (const tk of TOKENS) {
          tk.re.lastIndex = 0; let m;
          while ((m = tk.re.exec(rec.text))) {
            if (m[0].length < 2) continue;
            const s = m.index, e = s + m[0].length;
            if (urls.some(u => s < u[1] && e > u[0])) continue;
            for (const b of bounds) {
              if (b > s && b < e && !hit.has(b)) {
                hit.add(b);
                add(tk.level, '改行', 'split-' + tk.kind, '「' + m[0] + '」の途中で折れている（' + m[0].slice(0, b - s) + '／' + m[0].slice(b - s) + '）', rec.el, rec.text);
              }
            }
          }
        }
        for (let i = 1; i < L.length; i++) {
          if (L[i].forced) continue;
          const head = L[i].text[0], tail = L[i - 1].text[L[i - 1].text.length - 1];
          if (HEAD_NG.indexOf(head) >= 0) add('fix', '改行', 'kinsoku-head', '行の頭に「' + head + '」が来ている', rec.el, L[i].text);
          if (TAIL_NG.indexOf(tail) >= 0) add('fix', '改行', 'kinsoku-tail', '行の終わりに「' + tail + '」が残っている', rec.el, L[i - 1].text);
          if (strict && PARTICLE.indexOf(head) >= 0 && /[一-龥々ァ-ヴーA-Za-z0-9０-９）」％%]/.test(tail) && !hit.has(L[i].start)) {
            add('see', '改行', 'particle', '行の頭が助詞「' + head + '」（「' + snip(L[i - 1].text.slice(-6), 8) + '／' + snip(L[i].text, 6) + '」）', rec.el, rec.text);
          }
        }
      }
    }
    /* 段落の行の長さと行間 */
    if (L.length >= 3 && !rec.heading && !rec.pre) {
      const maxChars = Math.max.apply(null, L.map(x => (x.r - x.l) / rec.fs));
      if (maxChars > 46) add('see', '字組み', 'measure', '1行が長い（全角で約 ' + Math.round(maxChars) + ' 字。40字前後までが読みやすい）', rec.el, rec.text);
      const pitch = (L[1].t - L[0].t) / rec.fs;
      if (rec.text.length >= 80 && pitch > 0 && pitch < 1.45) add('see', '字組み', 'leading', '行間が詰まっている（字の大きさの ' + px(pitch) + ' 倍。本文は 1.6〜1.8 倍）', rec.el, rec.text);
    }
  }

  /* ---------- 小さい箱（札・ボタン）の中の字の位置 ---------- */
  for (const el of document.body.querySelectorAll('*')) {
    if (!isCard(el) || !vis(el)) continue;
    const b = R(el); if (b.h > 64 || b.w > 420) continue;
    const txt = el.textContent.replace(/\s+/g, ''); if (!txt || txt.length > 24) continue;
    const s = CS(el); let l = Infinity, t = Infinity, r = -Infinity, bt = -Infinity, n = 0, lineTops = new Set();
    const w2 = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (w2.nextNode()) {
      const nd = w2.currentNode; if (!nd.nodeValue.trim()) continue;
      range.selectNodeContents(nd);
      for (const q of range.getClientRects()) { if (q.width < 0.5) continue; l = Math.min(l, q.left + sx); t = Math.min(t, q.top + sy); r = Math.max(r, q.right + sx); bt = Math.max(bt, q.bottom + sy); lineTops.add(Math.round(q.top)); n++; }
    }
    if (!n) continue;
    const tops = Array.from(lineTops).sort((x, y) => x - y); if (tops[tops.length - 1] - tops[0] > 6) continue;   /* 2行以上は見ない */
    const bl = parseFloat(s.borderLeftWidth) || 0, br = parseFloat(s.borderRightWidth) || 0, btw = parseFloat(s.borderTopWidth) || 0, bbw = parseFloat(s.borderBottomWidth) || 0;
    const iT = t - (b.t + btw), iB = (b.b - bbw) - bt, iL = l - (b.l + bl), iR = (b.r - br) - r;
    if (Math.abs(iT - iB) > 2.5) add('see', '位置', 'box-v', '箱の中で字が上下の中央にない（上 ' + px(iT) + 'px／下 ' + px(iB) + 'px）', el, el.textContent);
    const onlyText = !Array.from(el.children).some(k => vis(k) && !k.textContent.trim());
    if (onlyText && /center/.test(s.textAlign + s.justifyContent) && Math.abs(iL - iR) > 2.5) add('see', '位置', 'box-h', '箱の中で字が左右の中央にない（左 ' + px(iL) + 'px／右 ' + px(iR) + 'px）', el, el.textContent);
  }

  /* ---------- 並ぶ箱の位置と大きさ ---------- */
  const near = v => v > 0.6 && v <= 4;
  const kindOf = k => k.el.tagName + '|' + (k.el.getAttribute('class') || '');
  const sameKind = ks => ks.every(k => kindOf(k) === kindOf(ks[0])) || ks.every(k => k.card);
  const spread = a => Math.max.apply(null, a) - Math.min.apply(null, a);
  for (const el of document.body.querySelectorAll('*')) {
    const s = CS(el); if (!/flex|grid/.test(s.display) || !vis(el)) continue;
    const kids = Array.from(el.children).filter(k => vis(k) && !/absolute|fixed/.test(CS(k).position)).map(k => Object.assign({ el: k, card: isCard(k) }, R(k)));
    if (kids.length < 2) continue;
    const rows = [];
    for (const k of kids.slice().sort((a, b) => a.t - b.t)) {
      const row = rows.find(rw => Math.min(k.b, rw.b) - Math.max(k.t, rw.t) >= 0.5 * Math.min(k.h, rw.b - rw.t));
      if (row) { row.kids.push(k); row.t = Math.min(row.t, k.t); row.b = Math.max(row.b, k.b); } else rows.push({ kids: [k], t: k.t, b: k.b });
    }
    const align = s.alignItems;
    for (const row of rows) {
      const ks = row.kids; if (ks.length < 2) continue;
      const tops = ks.map(k => k.t), hs = ks.map(k => k.h);
      if (!/center|baseline|end/.test(align) && sameKind(ks) && near(spread(tops))) add('fix', '位置', 'row-top', '横に並ぶ箱の上端が ' + px(spread(tops)) + 'px ずれている', ks[0].el, ks.map(k => snip(k.el.textContent, 8)).join('｜'));
      if (ks.every(k => k.card) && spread(tops) <= 0.6) {
        const d = spread(hs);
        if (near(d)) add('fix', '大きさ', 'row-height-near', '横に並ぶ箱の高さが ' + px(d) + 'px だけ違う', ks[0].el, ks.map(k => snip(k.el.textContent, 8)).join('｜'));
        else if (d > 4) add('see', '大きさ', 'row-height', '横に並ぶ箱の高さがそろっていない（' + ks.map(k => Math.round(k.h)).join('／') + 'px）', ks[0].el, ks.map(k => snip(k.el.textContent, 8)).join('｜'));
      }
      if (ks.length >= 3) {
        const o = ks.slice().sort((a, b) => a.l - b.l), gaps = []; for (let i = 1; i < o.length; i++) gaps.push(o[i].l - o[i - 1].r);
        if (gaps.every(g => g >= 0) && near(spread(gaps))) add('see', '位置', 'row-gap', '横に並ぶ箱の間隔が不ぞろい（' + gaps.map(px).join('／') + 'px）', o[0].el, o.map(k => snip(k.el.textContent, 8)).join('｜'));
      }
    }
    const cols = [];
    for (const k of kids.slice().sort((a, b) => a.l - b.l)) {
      const col = cols.find(cl => Math.min(k.r, cl.r) - Math.max(k.l, cl.l) >= 0.5 * Math.min(k.w, cl.r - cl.l));
      if (col) { col.kids.push(k); col.l = Math.min(col.l, k.l); col.r = Math.max(col.r, k.r); } else cols.push({ kids: [k], l: k.l, r: k.r });
    }
    for (const col of cols) {
      const ks = col.kids; if (ks.length < 2) continue;
      const lefts = ks.map(k => k.l), rights = ks.map(k => k.r);
      if (near(spread(lefts))) add(sameKind(ks) ? 'fix' : 'see', '位置', 'col-left', '縦に並ぶ箱の左端が ' + px(spread(lefts)) + 'px ずれている', ks[0].el, ks.map(k => snip(k.el.textContent, 8)).join('｜'));
      else if (spread(lefts) <= 0.6 && near(spread(rights))) add('fix', '大きさ', 'col-width-near', '縦に並ぶ箱の幅が ' + px(spread(rights)) + 'px だけ違う', ks[0].el, ks.map(k => snip(k.el.textContent, 8)).join('｜'));
      if (ks.length >= 3) {
        const o = ks.slice().sort((a, b) => a.t - b.t), gaps = []; for (let i = 1; i < o.length; i++) gaps.push(o[i].t - o[i - 1].b);
        if (gaps.every(g => g >= 0) && near(spread(gaps))) add('see', '位置', 'col-gap', '縦に並ぶ箱の間隔が不ぞろい（' + gaps.map(px).join('／') + 'px）', o[0].el, o.map(k => snip(k.el.textContent, 8)).join('｜'));
      }
    }
  }
  /* 左端：同じ箱の中で、ほかの段落から 1〜4px だけずれた段落 */
  {
    const groups = new Map();
    for (const rec of live) {
      if (rec.fixed) continue; const st = CS(rec.el); if (!/^(block|list-item|flex|grid|flow-root)$/.test(st.display)) continue;
      const rb = R(rec.el); if (rb.w < 160) continue;
      if (/center|right|end/.test(st.textAlign)) continue;
      if (rec.pre || parseFloat(st.paddingLeft) > 0 || parseFloat(st.borderLeftWidth) > 0) continue;
      const prev = rec.el.previousElementSibling;
      if (prev && vis(prev)) { const ra = R(prev); if (Math.min(ra.b, rb.b) - Math.max(ra.t, rb.t) > 2) continue; }
      let card = rec.el.parentElement; while (card && card !== document.body && !isCard(card)) card = card.parentElement;
      const key = (card && card !== document.body) ? card : rec.el.parentElement;
      const x = Math.round(rec.lines[0].l * 2) / 2;
      let g = groups.get(key); if (!g) { g = { edge: new Map(), cand: [] }; groups.set(key, g); }
      g.edge.set(x, (g.edge.get(x) || 0) + 1); g.cand.push({ rec: rec, x: x });
    }
    for (const g of groups.values()) {
      const major = Array.from(g.edge.entries()).filter(e => e[1] >= 3).map(e => e[0]);
      for (const c of g.cand) {
        if (g.edge.get(c.x) > 1) continue;
        const m = major.find(v => near(Math.abs(v - c.x)));
        if (m != null) add('see', '位置', 'left-edge', '左端が、同じ箱のほかの段落（' + m + 'px）から ' + px(Math.abs(m - c.x)) + 'px ずれている', c.rec.el, c.rec.text);
      }
    }
  }
  /* アイコンと字の縦の位置（1行の字と、その行に並ぶ小さいアイコン） */
  for (const ic of document.body.querySelectorAll('svg, img, i[class*="ph"], i[class*="icon"]')) {
    if (!vis(ic) || (ic.parentElement && ic.parentElement.closest('svg'))) continue;
    const r = R(ic); if (r.h > 40 || r.w > 40) continue;
    const p = ic.parentElement; if (!p) continue;
    let target = null;
    for (const rec of live) {
      if (rec.lines.length !== 1 || !p.contains(rec.el) && rec.el !== p) continue;
      const ln = rec.lines[0]; const hgap = Math.max(ln.l - r.r, r.l - ln.r);
      const ov = Math.min(r.b, ln.b) - Math.max(r.t, ln.t);
      if (hgap >= -1 && hgap < 28 && ov >= 0.5 * Math.min(r.h, ln.b - ln.t)) { target = rec; break; }
    }
    if (!target) continue;
    const ln = target.lines[0], d = Math.abs((r.t + r.b) / 2 - (ln.t + ln.b) / 2);
    if (d > Math.max(1.6, target.fs * 0.12)) add('see', '位置', 'icon-v', 'アイコンと字の縦の中心が ' + px(d) + 'px ずれている', ic, target.text);
  }
  /* 表：数字の列 */
  for (const tb of document.body.querySelectorAll('table')) {
    if (!vis(tb)) continue;
    const colsN = {};
    for (const tr of tb.querySelectorAll('tr')) {
      Array.from(tr.children).forEach((td, i) => {
        if (td.tagName !== 'TD' || !vis(td)) return;
        const t = td.textContent.trim(); if (!/^[+\-−＋▲△▼]?\s?[\d,，.]+\s?(?:[%％]|[^\d\s]{0,3})$/.test(t)) return;
        (colsN[i] = colsN[i] || []).push(td);
      });
    }
    Object.keys(colsN).forEach(i => {
      const tds = colsN[i]; if (tds.length < 3) return;
      const s = CS(tds[0]);
      if (!/right|end/.test(s.textAlign)) add('see', '位置', 'num-align', '数字の列が右ぞろえでない（' + tds.length + ' 行）', tds[0], tds.map(x => x.textContent.trim()).slice(0, 3).join('／'));
      if (!/tabular-nums/.test(s.fontVariantNumeric || '')) add('see', '字組み', 'num-tabular', '数字の列に font-variant-numeric: tabular-nums が無い（桁がそろわない）', tds[0], tds.map(x => x.textContent.trim()).slice(0, 3).join('／'));
    });
  }

  /* ---------- 字の大きさ・太さ・書体 ---------- */
  const sizes = new Map(), weights = new Map(), stacks = new Map();
  let small = 0, fw = 0, hw = 0, pctF = 0, pctH = 0, parF = 0, parH = 0, fwEl = null, pctEl = null;
  let mid = 0, midEl = null; const midSet = new Set();
  for (const rec of live) {
    for (const n of rec.nodes) {
      const p = n.parentElement, s = CS(p), len = n.nodeValue.replace(/\s/g, '').length; if (!len) continue;
      const fs = Math.round(parseFloat(s.fontSize) * 2) / 2, w = parseInt(s.fontWeight, 10) || 400;
      sizes.set(fs, (sizes.get(fs) || 0) + len); weights.set(w, (weights.get(w) || 0) + len);
      const st = stacks.get(s.fontFamily) || { n: 0, el: p, big: 0, bigEl: null, jp: 0, jpEl: null }; st.n += len;
      { const nj = (n.nodeValue.match(/[\u3040-\u30FF\u3400-\u9FFF]/g) || []).length; st.jp += nj; if (nj && !st.jpEl) st.jpEl = p; }
      if (fs >= 24 && /^[\d\s.,+\-−＋▲%％〜~:：\/]+$/.test(n.nodeValue.trim())) { st.big += len; st.bigEl = st.bigEl || p; }
      stacks.set(s.fontFamily, st);
      if (fs < conf.minFont - 0.01) { small++; add('fix', '字の大きさ', 'small', '字が小さい（' + fs + 'px。' + conf.minFont + 'px 以上に）', p, n.nodeValue); }
      else if (conf.palette === 'mirai' && !conf.frames && fs > 11.01 && fs < 12.99) { mid += len; if (!midEl) midEl = p; midSet.add(fs); }
      const v = n.nodeValue;
      const nfw = (v.match(/[０-９]/g) || []).length, nhw = (v.match(/[0-9]/g) || []).length;
      const npf = (v.match(/％/g) || []).length, nph = /^["']?Poppins/i.test(s.fontFamily) ? 0 : (v.match(/%/g) || []).length;
      fw += nfw; hw += nhw; pctF += npf; pctH += nph;
      if (nfw && !fwEl) fwEl = p; if (npf && !pctEl) pctEl = p; if (nph && !pctEl && pctF) pctEl = p;
      parF += (v.match(/[（）]/g) || []).length; parH += (v.match(/[()]/g) || []).length;
      if (/[\u{1F000}-\u{1FAFF}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{2604}\u{2607}-\u{2712}\u{2719}-\u{27BF}\u{FE0F}]/u.test(v)) add('fix', '素材', 'emoji', '絵文字が入っている', p, v);
      if (/[!！]{2,}/.test(v)) add('see', '素材', 'bang', '感嘆符が重なっている', p, v);
    }
  }
  for (const t of svgTexts) {
    const s = CS(t); let k = 1; try { const m = t.getScreenCTM(); k = Math.hypot(m.a, m.b); } catch (e) {}
    const eff = Math.round(parseFloat(s.fontSize) * k * 2) / 2; const len = t.textContent.replace(/\s/g, '').length;
    sizes.set(eff, (sizes.get(eff) || 0) + len);
    if (eff < conf.minFont - 0.01) add('fix', '字の大きさ', 'small-svg', '図（SVG）の中の字が、描かれた大きさで ' + eff + 'px（' + conf.minFont + 'px 以上に。図を箱の縦横比で描くと縮まない）', t.closest('svg'), t.textContent);
    else if (conf.palette === 'mirai' && !conf.frames && eff > 11.01 && eff < 12.99) { mid += len; if (!midEl) midEl = t.closest('svg'); midSet.add(eff); }
  }
  if (mid) add('see', '字の大きさ', 'size-mid', '11px と 13px の間の字が ' + mid + ' 字ある（' + Array.from(midSet).sort((a, b) => a - b).join('・') + 'px）。11px は出典と注記だけ、ほかは 13px 以上。段階にない大きさは作らない', midEl, midEl.textContent);
  const sizeList = Array.from(sizes.entries()).filter(e => e[1] >= 2).sort((a, b) => a[0] - b[0]);
  out.stats.sizes = sizeList.map(e => ({ px: e[0], chars: e[1] }));
  out.stats.weights = Array.from(weights.entries()).sort((a, b) => a[0] - b[0]).map(e => ({ weight: e[0], chars: e[1] }));
  if (sizeList.length > 8) add('see', '字の大きさ', 'size-count', '字の大きさが ' + sizeList.length + ' 種類ある（' + sizeList.map(e => e[0]).join('・') + 'px）。6 段階と、大きい数字・その単位だけで組む。全部で 8 種類まで', document.body);
  if (out.stats.weights.filter(w => w.chars >= 2).length > 4) add('see', '書体', 'weight-count', '字の太さが ' + out.stats.weights.length + ' 種類ある（' + out.stats.weights.map(w => w.weight).join('・') + '）。和文は 400・500・700、Poppins は 600・700。全部で 4 種類まで', document.body);
  if (fw && hw) add('see', '字組み', 'digit-width', '全角の数字（' + fw + ' 字）と半角の数字（' + hw + ' 字）が混ざっている', fw <= hw ? fwEl : document.body, fw <= hw && fwEl ? fwEl.textContent : null);
  if (pctF && pctH) add('see', '字組み', 'pct-width', '％（全角 ' + pctF + '）と %（半角 ' + pctH + '）が混ざっている。本文は全角、Poppins で組む大きい数字だけ半角', pctEl || document.body, pctEl ? pctEl.textContent : null);
  if (parF && parH && Math.min(parF, parH) >= 2) add('see', '字組み', 'paren-width', '（）（全角 ' + parF + '）と ()（半角 ' + parH + '）が混ざっている', document.body);

  /* 実際に描かれている書体。指定の順に、その字を持っているかを絵で比べて確かめる */
  const pc = document.createElement('canvas'); pc.width = 260; pc.height = 70;
  const pcx = pc.getContext('2d', { willReadFrequently: true });
  const q = f => '"' + f.replace(/"/g, '') + '"';
  function draw(font, str) { pcx.clearRect(0, 0, 260, 70); pcx.textBaseline = 'alphabetic'; pcx.fillStyle = '#000'; pcx.font = '400 40px ' + font; pcx.fillText(str, 4, 50); return pc.toDataURL(); }
  const availCache = new Map();
  async function avail(fam, str) {
    const key = fam + '|' + str; if (availCache.has(key)) return availCache.get(key);
    try { if (document.fonts && document.fonts.load) await document.fonts.load('400 40px ' + q(fam), str); } catch (e) {}
    const v = draw(q(fam) + ', monospace', str) !== draw('monospace', str) || draw(q(fam) + ', serif', str) !== draw('serif', str);
    availCache.set(key, v); return v;
  }
  const webfonts = new Set(); try { document.fonts.forEach(f => webfonts.add(f.family.replace(/["']/g, ''))); } catch (e) {}
  const fontJP = new Map(), fontLT = new Map(), deadFonts = new Set(), stackInfo = [];
  for (const [stack, st] of stacks) {
    const fams = stack.split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    let jp = null, lt = null;
    for (const f of fams) {
      if (GENERIC.has(f.toLowerCase())) { jp = jp || '（OS の既定：' + f + '）'; lt = lt || '（OS の既定：' + f + '）'; break; }
      const a = await avail(f, '永あ'), b = await avail(f, 'Rg09%');
      if (a && !jp) jp = f; if (b && !lt) lt = f;
      if (!a && !b && webfonts.has(f)) deadFonts.add(f);
      if (jp && lt) break;
    }
    jp = jp || '（OS の既定）'; lt = lt || '（OS の既定）';
    if (st.jp) fontJP.set(jp, (fontJP.get(jp) || 0) + st.jp);
    if (st.n - st.jp > 0) fontLT.set(lt, (fontLT.get(lt) || 0) + st.n - st.jp);
    stackInfo.push({ stack: stack, jp: jp, latin: lt, chars: st.n, st: st });
  }
  out.stats.fontsJP = Array.from(fontJP.entries()).sort((a, b) => b[1] - a[1]).map(e => ({ font: e[0], chars: e[1] }));
  out.stats.fontsLatin = Array.from(fontLT.entries()).sort((a, b) => b[1] - a[1]).map(e => ({ font: e[0], chars: e[1] }));
  deadFonts.forEach(f => add('fix', '書体', 'font-dead', '書体「' + f + '」が読み込めていない（指定はあるが、この書体では描かれていない）', document.body));
  for (const si of stackInfo) {
    if (/OS の既定/.test(si.jp) && si.st.jp >= 4) add('fix', '書体', 'font-fallback', '和文が OS の既定の書体で描かれている（指定：' + snip(si.stack, 60) + '）。端末ごとに見た目が変わる', si.st.jpEl || si.st.el, (si.st.jpEl || si.st.el).textContent);
    if (conf.palette === 'mirai') {
      if (!/OS の既定/.test(si.jp) && MIRAI_JP.indexOf(si.jp) < 0 && si.st.jp >= 4) add('fix', '書体', 'font-mirai-jp', '和文が「' + si.jp + '」で描かれている。Noto Sans JP が読み込めていないか、指定の先頭に無い。書体の読み込みの 3 行と font-family を見直す', si.st.el, si.st.el.textContent);
      if (si.st.big && si.latin !== 'Poppins') add('see', '書体', 'font-mirai-num', '大きい数字が「' + si.latin + '」で描かれている。みらいの数字は Poppins', si.st.bigEl, si.st.bigEl.textContent);
    }
  }

  /* ---------- 色 ---------- */
  const usage = new Map();
  function use(col, kind, el, bg) {
    if (col[3] <= 0.03) return;
    const c = col[3] < 0.99 ? over(col, bg || [255, 255, 255]) : col;
    const h = hex(c); let u = usage.get(h); if (!u) { u = { hex: h, rgb: c.slice(0, 3), n: 0, kinds: new Set(), el: el }; usage.set(h, u); }
    u.n++; u.kinds.add(kind);
  }
  let grad = 0, shadow = 0, bigRadius = 0;
  for (const el of document.body.querySelectorAll('*')) {
    if (!vis(el)) continue;
    if (el.closest('[data-nh-skip]')) continue;
    const s = CS(el), tag = el.tagName.toLowerCase(), inSvg = !!el.closest('svg');
    if (inSvg) {
      if (/^(path|rect|circle|ellipse|line|polyline|polygon|text|tspan)$/.test(tag)) {
        if (s.fill && s.fill !== 'none' && !/^url/.test(s.fill) && !/^(line|polyline)$/.test(tag)) use(rgba(s.fill), tag === 'text' || tag === 'tspan' ? '字' : '図', el);
        if (s.stroke && s.stroke !== 'none' && !/^url/.test(s.stroke) && parseFloat(s.strokeWidth) > 0) use(rgba(s.stroke), '線', el);
      }
      continue;
    }
    const bg = bgOf(el.parentElement || el) || [255, 255, 255];
    const hasText = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.nodeValue.trim());
    if (hasText) use(rgba(s.color), '字', el, bgOf(el) || bg);
    use(rgba(s.backgroundColor), '面', el, bg);
    for (const d of ['Top', 'Right', 'Bottom', 'Left']) if (parseFloat(s['border' + d + 'Width']) > 0 && s['border' + d + 'Style'] !== 'none') use(rgba(s['border' + d + 'Color']), '線', el, bg);
    if (/(^|[^-])(linear|radial|conic)-gradient\(/.test(s.backgroundImage) && !/repeating-/.test(s.backgroundImage)) { grad++; if (conf.palette === 'mirai') add('fix', '色', 'gradient', 'グラデーションの面がある（面は単色にする。斜線の模様は repeating-linear-gradient で）', el, el.textContent); }
    if (s.boxShadow && s.boxShadow !== 'none') {
      const real = s.boxShadow.split(/,(?![^(]*\))/).some(part => { const n = (part.replace(/rgba?\([^)]*\)/g, '').match(/-?[\d.]+px/g) || []).map(parseFloat); return n.length >= 3 && (n[0] !== 0 || n[1] !== 0 || n[2] !== 0); });
      if (real) { shadow++; if (conf.palette === 'mirai') add('see', '形', 'shadow', '影が付いている（影は使わない。重なりは線と地の色で分ける）', el, el.textContent); }
    }
    if (conf.palette === 'mirai' && isCard(el)) {
      const r = R(el), rad = parseFloat(s.borderTopLeftRadius) || 0;
      if (rad > 0.5 && rad < Math.min(r.w, r.h) / 2 - 1 && ![4, 8, 12, 24].some(v => Math.abs(v - rad) <= 0.5)) { bigRadius++; add('fix', '形', 'radius', '角丸が ' + px(rad) + 'px（段階は 4・8・12px。大きい面だけ 24px。丸くするなら全部丸めたピル）', el, el.textContent); }
    }
    /* 字の色と地の色の差 */
    if (hasText) {
      const b2 = bgOf(el); const fg0 = rgba(s.color);
      if (b2 && fg0[3] >= 0.1 && !(parseFloat(s.webkitTextStrokeWidth) > 0)) {
        const fgc = fg0, fgv = fgc[3] < 0.99 ? over(fgc, b2) : fgc, cr = contrast(fgv, b2);
        const fs = parseFloat(s.fontSize), wt = parseInt(s.fontWeight, 10) || 400, large = fs >= 24 || (fs >= 18.66 && wt >= 700);
        if (cr < (large ? 3 : 4.5) - 0.01) add('fix', '色', 'contrast', '字と地の色の差が小さい（' + hex(fgv) + ' と ' + hex(b2) + '、比 ' + px(cr) + '。' + (large ? '大きい字は 3' : '小さい字は 4.5') + ' 以上）', el, el.textContent);
      }
    }
  }
  const cols = Array.from(usage.values()).sort((a, b) => b.n - a.n);
  const ROLE = { '30BCA7': 'ティール', '089781': '濃いティール', '0F8472': 'いちばん濃いティール', '64D8C6': '明るいティール', 'BCECD3': '薄いティール', 'E2F6F3': 'ミント', 'EEF6E2': '淡い黄緑', 'F7F741': '黄', 'FFFF00': '黄', 'E63946': '赤', '1F2937': '墨', '1E2939': '墨', '101828': '墨' };
  function roleOf(c) { for (const k in ROLE) { const p = [parseInt(k.slice(0, 2), 16), parseInt(k.slice(2, 4), 16), parseInt(k.slice(4, 6), 16)]; if (Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) <= 18) return ROLE[k]; } return isNeutral(c) ? '無彩色' : (inMirai(c) ? 'ティールの濃淡' : ''); }
  out.stats.colors = cols.slice(0, 24).map(u => { const [h, s2] = hsl(u.rgb); return { hex: u.hex, uses: u.n, kinds: Array.from(u.kinds).join(''), family: isNeutral(u.rgb) ? '無彩色' : hueName(h), mirai: inMirai(u.rgb), role: roleOf(u.rgb) }; });
  const chroma = cols.filter(u => !isNeutral(u.rgb));
  const fams = new Map(); chroma.forEach(u => { const k = hueName(hsl(u.rgb)[0]); fams.set(k, (fams.get(k) || 0) + u.n); });
  out.stats.hues = Array.from(fams.entries()).sort((a, b) => b[1] - a[1]).map(e => ({ family: e[0], uses: e[1] }));
  if (conf.palette === 'mirai') {
    for (const u of chroma) {
      if (!inMirai(u.rgb)) add('fix', '色', 'off-palette', 'みらいの色にない色 ' + u.hex + '（' + hueName(hsl(u.rgb)[0]) + '系・' + Array.from(u.kinds).join('') + 'で ' + u.n + ' か所）', u.el, u.el.textContent);
    }
    const yel = chroma.filter(u => { const h = hsl(u.rgb)[0]; return h >= 50 && h <= 66; }).reduce((a, u) => a + u.n, 0);
    if (yel > 6) add('see', '色', 'yellow', '黄が ' + yel + ' か所で使われている（黄は「ここを見る」の印だけに）', document.body);
  } else if (fams.size > 3) {
    add('see', '色', 'hue-count', '色の系統が ' + fams.size + ' つある（' + Array.from(fams.keys()).join('・') + '）。地と字の色のほかは2色まで', document.body);
  }

  /* ---------- 画像 ---------- */
  for (const im of document.images) {
    if (!vis(im)) { if (im.complete && !im.naturalWidth && im.getAttribute('src')) add('fix', '素材', 'img-broken', '画像が読み込めていない（' + snip(im.getAttribute('src'), 40) + '）', im.parentElement || document.body); continue; }
    const r = R(im);
    if (im.complete && !im.naturalWidth) { add('fix', '素材', 'img-broken', '画像が読み込めていない（' + snip(im.getAttribute('src'), 40) + '）', im); continue; }
    if (!im.hasAttribute('alt')) add('see', '素材', 'img-alt', '画像に alt が無い', im);
    const fit = CS(im).objectFit;
    if (im.naturalWidth && (fit === 'fill' || !fit) && Math.abs(r.w / r.h - im.naturalWidth / im.naturalHeight) / (im.naturalWidth / im.naturalHeight) > 0.03) add('fix', '素材', 'img-ratio', '画像の縦横比が変わっている（もとは ' + im.naturalWidth + '×' + im.naturalHeight + '、表示は ' + Math.round(r.w) + '×' + Math.round(r.h) + '）', im);
    if (im.naturalWidth && im.naturalWidth < r.w * 0.9) add('see', '素材', 'img-blur', '画像が引き伸ばされている（もとの幅 ' + im.naturalWidth + 'px を ' + Math.round(r.w) + 'px で表示）', im);
  }

  /* ---------- スライド（枠ごと） ---------- */
  if (conf.frames) {
    const frs = Array.from(document.querySelectorAll(conf.frames)).filter(vis);
    const heads = [];
    frs.forEach((fr, i) => {
      const f = R(fr); out.frames.push({ i: i + 1, id: fr.id || '', l: Math.round(f.l), t: Math.round(f.t), w: Math.round(f.w), h: Math.round(f.h) });
      let n = 0;
      for (const rec of live) {
        if (!fr.contains(rec.el) || n >= 3) continue; const t = rec.rect;
        const d = Math.max(t.r - f.r, f.l - t.l, t.b - f.b, f.t - t.t);
        if (d > 1) { add('fix', 'はみ出し', 'frame-out', (i + 1) + ' 枚目：字が枠の外に ' + px(d) + 'px 出ている', rec.el, rec.text); n++; }
        else {
          const mx = Math.min(f.r - t.r, t.l - f.l), my = Math.min(f.b - t.b, t.t - f.t) + rec.slack;
          const lx = f.w * 96 / 1920, ly = f.h * 64 / 1080;
          if (mx < lx - 1) { add('see', '位置', 'frame-edge', (i + 1) + ' 枚目：字が枠の左右の端から ' + px(mx) + 'px（余白は ' + Math.round(lx) + 'px 以上）', rec.el, rec.text); n++; }
          else if (my < ly - 1) { add('see', '位置', 'frame-edge', (i + 1) + ' 枚目：字が枠の上下の端から ' + px(my) + 'px（余白は ' + Math.round(ly) + 'px 以上）', rec.el, rec.text); n++; }
        }
      }
      const h = fr.querySelector('h1,h2,h3'); const hr = h && live.find(x => x.el === h || h.contains(x.el));
      if (hr) heads.push({ i: i + 1, l: px(hr.rect.l - f.l), t: px(hr.rect.t - f.t), fs: Math.round(parseFloat(CS(h).fontSize)), el: hr.el, text: hr.text });
    });
    const mode = (arr) => { const m = new Map(); arr.forEach(v => m.set(v, (m.get(v) || 0) + 1)); return Array.from(m.entries()).sort((a, b) => b[1] - a[1])[0]; };
    const fsMode = heads.length ? mode(heads.map(h => h.fs))[0] : 0;
    const same = heads.filter(h => h.fs === fsMode);
    if (same.length >= 3) {
      const ml = mode(same.map(h => h.l)), mt = mode(same.map(h => h.t));
      same.forEach(h => {
        if (ml[1] >= 3 && Math.abs(h.l - ml[0]) > 0.6) add('see', '位置', 'frame-head-x', h.i + ' 枚目：題の左端が、ほかの枚（' + ml[0] + 'px）と ' + px(Math.abs(h.l - ml[0])) + 'px 違う', h.el, h.text);
        if (mt[1] >= 3 && Math.abs(h.t - mt[0]) > 0.6) add('see', '位置', 'frame-head-y', h.i + ' 枚目：題の上端が、ほかの枚（' + mt[0] + 'px）と ' + px(Math.abs(h.t - mt[0])) + 'px 違う', h.el, h.text);
      });
    }
  }

  /* ---------- まとめ ---------- */
  out.overflowed = Object.keys(counts).filter(k => counts[k] > conf.cap).map(k => ({ code: k, total: counts[k], shown: conf.cap }));
  out.stats.blocks = live.length; out.stats.chars = live.reduce((a, r) => a + r.chars.length, 0);
  out.stats.lines = live.reduce((a, r) => a + r.lines.length, 0);
  out.stats.gradients = grad; out.stats.shadows = shadow;
  out.summary = { fix: out.findings.filter(f => f.level === 'fix').length, see: out.findings.filter(f => f.level === 'see').length };
  return out;
}

window.__nhInspect = inspect;
})();
