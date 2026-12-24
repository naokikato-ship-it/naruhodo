#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mirai-presentation の検査。作ったページを実際に描画して、細部を機械で見る。最後に、言葉の検査（kotoba.py）も流す。

  python check.py page.html                       PC 幅（1280）とスマホ幅（390）で検査し、画面を撮る
  python check.py deck.html --frames "body > section" --widths 1920        スライド（1枚ずつ）
  python check.py page.html --reveal "[role=tooltip]"                        ツールチップを全部出して検査

Mac や Linux で python が無いときは python3。

要るもの：Python 3.8 以上と、Chrome か Edge（どちらも入っていなければ Chromium）。追加の導入は要らない。
言葉の検査は、描画した後の字（スクリプトが書き出した字も入る）を調べる。ブラウザが無いときは、言葉の検査だけを流して終わる。
出るもの：検査の結果（画面と report.txt・report.json）と、スクリーンショット（<出力フォルダ>/*.png）。
「直す」が 0 件になるまで直し、「見る」は1件ずつ目で確かめる。スクリーンショットは全部見る。
"""
import argparse, html as htmllib, json, os, pathlib, re, shutil, subprocess, sys, tempfile

HERE = pathlib.Path(__file__).resolve().parent


def find_browser(explicit=None):
    cands = []
    if explicit: cands.append(explicit)
    for k in ('NH_BROWSER', 'CHROME_PATH', 'CHROME_BIN'):
        if os.environ.get(k): cands.append(os.environ[k])
    pf = [os.environ.get(k) for k in ('PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA') if os.environ.get(k)]
    for base in pf:
        cands += [os.path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'),
                  os.path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
                  os.path.join(base, 'Chromium', 'Application', 'chrome.exe')]
    cands += ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
              '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
              '/Applications/Chromium.app/Contents/MacOS/Chromium']
    for name in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'microsoft-edge', 'msedge'):
        w = shutil.which(name)
        if w: cands.append(w)
    for c in cands:
        if c and os.path.isfile(c): return c
    return None


BOOT = r"""
(function(){
  var H = location.hash || '';
  var mode = (H.match(/nh=([a-z]+)/) || [])[1] || 'inspect';
  var y = +((H.match(/y=(\d+)/) || [])[1] || 0);
  var open = /open=1/.test(H);
  var conf = __CONF__;
  var sleep = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  function done(v, extra){ var m = {__nh: 1, mode: mode, data: v}; if (extra) for (var k in extra) m[k] = extra[k]; try { parent.postMessage(m, '*'); } catch (e) {} }
  function docH(){ return Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0); }
  function go(top){ try { window.scrollTo({top: top, left: 0, behavior: 'instant'}); } catch (e) { window.scrollTo(0, top); } }
  // 言葉の検査に渡す、描画した後の本文。スクリプトと、埋め込んだ画像のデータは外す
  function domOf(){ try { var c = document.body.cloneNode(true); c.querySelectorAll('script,style,template,noscript').forEach(function(n){ n.remove(); });
    c.querySelectorAll('[src^="data:"],[href^="data:"]').forEach(function(n){ n.removeAttribute('src'); n.removeAttribute('href'); }); return c.outerHTML; } catch (e) { return ''; } }
  window.addEventListener('load', async function(){
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      await sleep(150);
      var closedH = docH();
      if (open) document.querySelectorAll('details').forEach(function(d){ d.open = true; });
      var h = docH();
      for (var p = 0; p < h; p += Math.max(200, window.innerHeight - 100)) { go(p); await sleep(40); }
      go(0); await sleep(150);
      if (mode === 'shot') { go(y); await sleep(150); done({ok: 1}); return; }
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      var rep = await window.__nhInspect(conf);
      done(rep, {closedHeight: closedH, dom: conf.dom ? domOf() : ''});
    } catch (e) { done({error: String((e && e.stack) || e)}); }
  });
})();
"""
CATCH = "<script>window.__nhErrors=[];addEventListener('error',function(e){window.__nhErrors.push(String(e.message||e.type));});addEventListener('unhandledrejection',function(e){window.__nhErrors.push(String(e.reason));});</script>"
WRAP = """<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;background:#9a9a9a;overflow:hidden">
<iframe src="%s" style="width:%dpx;height:%dpx;border:0;display:block"></iframe>
<script>addEventListener('message',function(e){if(!e.data||!e.data.__nh)return;var p=document.createElement('pre');p.id='__nh_report';p.textContent=JSON.stringify(e.data);document.body.appendChild(p);});</script>
</body></html>"""


def build_copy(src, conf, add_css, out):
    s = src.read_text(encoding='utf-8', errors='replace')
    s = re.sub(r'<meta[^>]+http-equiv=["\']?Content-Security-Policy[^>]*>', '', s, flags=re.I)
    head = CATCH + ('<style>%s</style>' % add_css if add_css else '')
    m = re.search(r'<head[^>]*>', s, flags=re.I)
    s = s[:m.end()] + head + s[m.end():] if m else head + s
    tail = '<script>%s</script><script>%s</script>' % ((HERE / 'inspect_page.js').read_text(encoding='utf-8'), BOOT.replace('__CONF__', json.dumps(conf, ensure_ascii=False)))
    i = s.lower().rfind('</body>')
    s = s[:i] + tail + s[i:] if i >= 0 else s + tail
    tmp = src.with_name('.%s.nhcheck.html' % src.stem)      # もとのページと同じ場所に置く（画像などの相対パスを生かす）
    try:
        tmp.write_text(s, encoding='utf-8', newline='\n')
    except OSError:
        # 書けない場所のページは、出力のフォルダに写しを置き、相対パスのもとを <base> で指す
        tmp = out / ('.%s.nhcheck.html' % src.stem)
        m = re.search(r'<head[^>]*>', s, flags=re.I)
        tag = '<base href="%s/">' % src.parent.as_uri().rstrip('/')
        s = s[:m.end()] + tag + s[m.end():] if m else tag + s
        tmp.write_text(s, encoding='utf-8', newline='\n')
    return tmp


def run(browser, profile, args, timeout=180):
    base = [browser, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
            '--disable-extensions', '--mute-audio', '--user-data-dir=' + str(profile), '--virtual-time-budget=20000']
    return subprocess.run(base + args, capture_output=True, timeout=timeout)


def inspect_at(browser, profile, page_uri, out, w, vh):
    wrap = out / ('_wrap_%d.html' % w)
    wrap.write_text(WRAP % (page_uri + '#nh=inspect&open=1', w, vh), encoding='utf-8')
    r = run(browser, profile, ['--force-device-scale-factor=1', '--window-size=%d,%d' % (max(w, 500), vh), '--dump-dom', wrap.as_uri()])
    dom = r.stdout.decode('utf-8', 'replace')
    ms = re.findall(r'<pre id="__nh_report">(.*?)</pre>', dom, flags=re.S)
    wrap.unlink(missing_ok=True)
    if not ms:
        return {'error': 'ページから検査の結果が返らなかった（スクリプトが止まったか、読み込みが終わらなかった）'}
    msg = json.loads(htmllib.unescape(ms[-1]))
    data = msg.get('data') or {}
    if isinstance(data, dict):
        data['closedHeight'] = msg.get('closedHeight')
        if msg.get('dom'): data['dom'] = msg['dom']
    return data


def shot(browser, profile, page_uri, out, name, w, h, y, dsf, opened):
    wrap = out / ('_wrap_%s.html' % name)
    wrap.write_text(WRAP % (page_uri + '#nh=shot&y=%d%s' % (y, '&open=1' if opened else ''), w, h), encoding='utf-8')
    png = out / (name + '.png')
    run(browser, profile, ['--force-device-scale-factor=%s' % dsf, '--window-size=%d,%d' % (max(w, 500), h), '--screenshot=' + str(png), wrap.as_uri()])
    wrap.unlink(missing_ok=True)
    return png if png.exists() else None


LEVEL = {'fix': '直す', 'see': '見る'}


def width_hint(src, widths):
    """CSS の切り替えの幅のうち、見た幅のどれとも離れているものを知らせる。

    横に並べる組みは、切り替えの幅のすぐ上でいちばん窮屈になる。そこを見ていないと、崩れを見落とす。
    """
    try: css = src.read_text(encoding='utf-8', errors='replace')
    except OSError: return ''
    if not widths or len(widths) < 2: return ''
    lo, hi = min(widths), max(widths)
    edges = set()
    for kind, v in re.findall(r'@media[^{]*?\b(max|min)-width\s*:\s*(\d+)px', css):
        n = int(v) + (1 if kind == 'max' else 0)      # 広い側の組みが始まる幅
        if lo < n < hi and not any(n <= w <= n + 60 for w in widths): edges.add(n)
    if not edges: return ''
    es = sorted(edges, reverse=True)
    return ('切り替えの幅の近くを見ていない（%s）。広い側の組みは、切り替えのすぐ上の幅でいちばん窮屈になる。\n'
            '  次の幅でも流す：--widths %s' % ('、'.join('%dpx から' % e for e in es), ','.join(str(x) for x in sorted(set(widths) | set(es), reverse=True))))


def text_report(page, results, shots, words=None):
    L = ['mirai-presentation 検査  %s' % page]
    total_fix = total_see = 0
    for w, rep in results:
        L.append('')
        if rep.get('error'):
            L.append('■ 幅 %dpx：検査できなかった：%s' % (w, rep['error'])); total_fix += 1; continue
        m = rep.get('meta', {})
        fs = rep.get('findings', [])
        nf = sum(1 for f in fs if f['level'] == 'fix'); ns = len(fs) - nf
        total_fix += nf; total_see += ns
        L.append('■ 幅 %dpx（ページの高さ %s px）  直す %d 件・見る %d 件' % (w, format(m.get('docHeight', 0), ','), nf, ns))
        totals = {o['code']: o['total'] for o in rep.get('overflowed', [])}
        for lv in ('fix', 'see'):
            cur = [f for f in fs if f['level'] == lv]
            if not cur: continue
            L.append('  【%s】' % LEVEL[lv])
            groups = {}
            for f in sorted(cur, key=lambda f: (f.get('cat', ''), f.get('code', ''), f.get('y', 0))):
                groups.setdefault(f.get('code', ''), []).append(f)
            for code, items in groups.items():
                show = 8 if lv == 'fix' else 3
                for f in items[:show]:
                    L.append('   [%s] %s' % (f.get('cat', ''), f.get('msg', '')))
                    tail = []
                    if f.get('text'): tail.append('「%s」' % f['text'])
                    if f.get('where'): tail.append(f['where'])
                    if f.get('y') is not None: tail.append('上から %s px' % format(f['y'], ','))
                    if tail: L.append('        ' + '  '.join(tail))
                rest = max(totals.get(code, len(items)), len(items)) - min(show, len(items))
                if rest > 0: L.append('        （同じ種類の指摘が、ほかに %d 件。code "%s"。1 種類につき 12 件までしか記録しないので、直してから流し直す）' % (rest, code))
        st = rep.get('stats', {})
        if st.get('fontsJP'):
            L.append('  書体（和文）    ' + '／'.join('%s %s字' % (x['font'], format(x['chars'], ',')) for x in st['fontsJP'][:4]))
            L.append('  書体（欧文・数字）' + '／'.join('%s %s字' % (x['font'], format(x['chars'], ',')) for x in st['fontsLatin'][:4]))
        if st.get('sizes'):
            L.append('  字の大きさ      ' + '・'.join(('%g' % x['px']) for x in st['sizes']) + ' px（%d 種類）' % len(st['sizes']))
        if st.get('colors'):
            ch = [c for c in st['colors'] if c['family'] != '無彩色']
            inp = [c for c in ch if c.get('mirai')]; outp = [c for c in ch if not c.get('mirai')]
            L.append('  色（パレットの中）' + ('／'.join('%s %s・%d' % (c.get('role') or c['family'], c['hex'], c['uses']) for c in inp[:10]) or 'なし'))
            L.append('  色（パレットの外）' + ('／'.join('%s系 %s・%s・%d' % (c['family'], c['hex'], c['kinds'], c['uses']) for c in outp[:10]) or 'なし'))
    if words is not None:
        import kotoba
        wl, wf, ws = kotoba.report_lines(words)
        L.append('')
        L += wl
        total_fix += wf; total_see += ws
    L.append('')
    L.append('合計  直す %d 件・見る %d 件' % (total_fix, total_see))
    if shots:
        L.append('スクリーンショット %d 枚（全部を目で見る）：' % len(shots))
        L += ['  ' + str(p) for p in shots]
    return '\n'.join(L), total_fix, total_see


def main():
    ap = argparse.ArgumentParser(description='作ったページを描画して、改行・はみ出し・位置・書体・色を検査する')
    ap.add_argument('page', help='HTML ファイル')
    ap.add_argument('--out', help='出力フォルダ（既定：ページと同じ場所の <名前>_check）')
    ap.add_argument('--widths', default='1280,390', help='見る幅（px、カンマ区切り）。既定 1280,390')
    ap.add_argument('--frames', default='', help='スライドのとき、1枚にあたる要素のセレクタ（例：section）')
    ap.add_argument('--palette', default='mirai', choices=['mirai', 'none'], help='色と書体をみらいの決まりで見る（既定）か、見ないか')
    ap.add_argument('--min-font', type=float, default=None, help='字の大きさの下限（px）。既定はページ 11、スライド 24')
    ap.add_argument('--orphan', type=int, default=3, help='最後の行がこの字数以下なら指摘する（既定 3）')
    ap.add_argument('--slice', type=int, default=1400, help='スクリーンショット1枚の高さ（px）')
    ap.add_argument('--no-shots', action='store_true', help='スクリーンショットを撮らない')
    ap.add_argument('--shots-closed', action='store_true', help='開閉する欄（details）を閉じたまま撮る（既定は全部開いて撮る。検査は必ず開いて行う）')
    ap.add_argument('--add-css', default='', help='検査のときだけ足す CSS（例：全スライドを縦に並べる）')
    ap.add_argument('--reveal', default='', help='ふだん隠れている要素のセレクタ（例："[role=tooltip]"）。全部を本文の流れに出した状態で検査して撮る')
    ap.add_argument('--no-kotoba', action='store_true', help='言葉の検査（kotoba.py）を流さない')
    ap.add_argument('--browser', help='Chrome か Edge の実行ファイル')
    ap.add_argument('--strict', action='store_true', help='「直す」が1件でもあれば終了コード 1')
    a = ap.parse_args()
    try: sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception: pass

    src = pathlib.Path(a.page).resolve()
    if not src.is_file(): sys.exit('ファイルが無い：%s' % src)
    kotoba = None
    if not a.no_kotoba:
        try:
            sys.path.insert(0, str(HERE))
            import kotoba
        except Exception as e:      # 言葉の検査が読み込めなくても、描画の検査は流す
            print('言葉の検査は流せなかった：%s' % e)
    browser = find_browser(a.browser)
    if not browser:
        if kotoba:      # ブラウザが無くても、言葉の検査は流せる
            try: print('\n'.join(kotoba.report_lines(kotoba.inspect_file(src))[0]) + '\n')
            except Exception as e: print('言葉の検査は流せなかった：%s' % e)
        sys.exit('描画の検査は流せなかった。Chrome か Edge が見つからない。--browser で実行ファイルを渡すか、環境変数 NH_BROWSER に入れる。\n'
                 'どちらも使えない環境では、ブラウザを操作できる道具でページを開き、scripts/inspect_page.js を流し込んで window.__nhInspect() の結果を読む。')
    out = pathlib.Path(a.out).resolve() if a.out else src.with_name(src.stem + '_check')
    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob('*.png'):
        if re.match(r'(pc|tab|sp)\d+_', old.name): old.unlink()      # 前の回にこの道具が撮ったものだけを消す
    widths = [int(x) for x in a.widths.split(',') if x.strip()]
    minf = a.min_font if a.min_font is not None else (24 if a.frames else 11)
    conf = {'palette': a.palette, 'minFont': minf, 'frames': a.frames, 'orphan': a.orphan, 'cap': 12, 'dom': bool(kotoba)}
    add_css = a.add_css
    if a.reveal:
        add_css += ' %s{display:block!important;visibility:visible!important;opacity:1!important;position:static!important;transform:none!important;max-width:none!important}' % a.reveal
    tmp = build_copy(src, conf, add_css, out)
    profile = pathlib.Path(tempfile.mkdtemp(prefix='nhcheck_'))
    results, shots = [], []
    try:
        uri = tmp.as_uri()
        for w in widths:
            vh = 900 if w >= 600 else 780
            try:
                rep = inspect_at(browser, profile, uri, out, w, vh)
            except subprocess.TimeoutExpired:      # 描画が終わらなくても、ほかの幅と言葉の検査は続ける
                rep = {'error': '描画が時間内に終わらなかった'}
            results.append((w, rep))
            if a.no_shots or rep.get('error'): continue
            tag = 'pc' if w >= 900 else ('tab' if w >= 600 else 'sp')
            dsf = 1 if w >= 600 else 2
            if a.frames and rep.get('frames'):
                for fr in rep['frames']:
                    p = shot(browser, profile, uri, out, '%s%d_%02d%s' % (tag, w, fr['i'], ('_' + fr['id']) if fr.get('id') else ''), w, max(200, fr['h']), fr['t'], dsf, False)
                    if p: shots.append(p)
            else:
                opened = not a.shots_closed
                H = (rep.get('meta', {}).get('docHeight') if opened else rep.get('closedHeight')) or rep.get('meta', {}).get('docHeight') or vh
                sl = a.slice if w >= 600 else min(a.slice, 900)
                while H / sl > 40: sl += 400
                p = shot(browser, profile, uri, out, '%s%d_00_first' % (tag, w), w, vh, 0, dsf, False)   # 開いた瞬間に見える範囲
                if p: shots.append(p)
                for i, y in enumerate(range(0, max(1, H), sl)):
                    p = shot(browser, profile, uri, out, '%s%d_%02d_y%d' % (tag, w, i + 1, y), w, sl, y, dsf, opened)
                    if p: shots.append(p)
    finally:
        tmp.unlink(missing_ok=True)
        shutil.rmtree(profile, ignore_errors=True)
    words = None
    dom = ''
    for _, r in results:      # 描画した後の本文は、最初に取れたものを使う。結果の控えには残さない
        if isinstance(r, dict):
            d = r.pop('dom', '')
            dom = dom or d
    if kotoba:
        try:
            words = kotoba.inspect_html(dom, rendered=True) if dom else kotoba.inspect_file(src)
        except Exception as e:      # 言葉の検査が止まっても、描画の検査の結果は出す
            print('言葉の検査は流せなかった：%s' % e)
    txt, nfix, nsee = text_report(src.name, results, shots, words)
    hint = width_hint(src, widths)
    if hint: txt += '\n' + hint
    (out / 'report.txt').write_text(txt + '\n', encoding='utf-8', newline='\n')
    dump = [{'width': w, 'report': r} for w, r in results]
    if words is not None: dump.append({'kotoba': {'findings': words['findings'], 'stats': words['stats']}})
    (out / 'report.json').write_text(json.dumps(dump, ensure_ascii=False, indent=1), encoding='utf-8', newline='\n')
    print(txt)
    print('結果の控え：%s' % (out / 'report.txt'))
    if a.strict and nfix: sys.exit(1)


if __name__ == '__main__':
    main()
