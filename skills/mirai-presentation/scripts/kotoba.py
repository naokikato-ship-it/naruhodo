#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""mirai-presentation の言葉の検査。ページの字を抜き出して、疑わしい言い回しを見つける。

  python kotoba.py page.html            字を抜き出して検査する
  python kotoba.py page.html --text     抜き出した字だけを出す（もとの資料との見比べに使う）
  python kotoba.py page.html --heads    題と見出しだけを出す（通読に使う）
  python kotoba.py page.html --json     結果を JSON で出す
  python kotoba.py page.html --strict   「直す」が 1 件でもあれば終了コード 1

要るもの：Python 3.8 以上だけ。ブラウザは使わない。
単独で流すと、HTML のファイルに書かれた字だけを調べる。スクリプトが書き出す字は見ない（check.py から流れるときは、描画した後の字を調べる）。
出るのは疑いで、全部を直せという意味ではない。決まりと直し方は references/kotoba.md にある。
「直す」は 0 件にし、「見る」は 1 件ずつ、直すか、残す理由を言えるようにする。

見つける言い回しの多くと、目安の数の一部（漢字 7 字、「の」3 つ、90 字、打ち消し 3 回と 4 回、同じ書き出し 3 つ）は、
natural-japanese（Copyright (c) 2026 coji、MIT License）の lint、calques、チェックリスト、本文の例から選んだ。
ほかの目安の数（括弧 25 字、見出しの形 3 つ、太字 8 か所 など）は、このスキルで決めた。
ライセンスの全文は LICENSES/natural-japanese.txt にある。コードは、このスキルのために書いた。
"""
import argparse, json, pathlib, re, sys
from html.parser import HTMLParser

SKIP = {'style', 'script', 'template', 'noscript', 'code', 'pre', 'kbd', 'samp', 'head'}
VOID = {'wbr', 'br', 'img', 'meta', 'link', 'input', 'hr', 'source', 'col', 'area', 'base', 'embed', 'track'}
INLINE = {'span', 'b', 'strong', 'em', 'i', 'a', 's', 'u', 'sub', 'sup', 'mark', 'abbr', 'time', 'q', 'cite',
          'del', 'ins', 'ruby', 'rb', 'tspan', 'font', 'bdi', 'bdo', 'data', 'var', 'small', 'label'}
# 文の途中に入る小さな包み。前後の字と、いつもつなげて読む
GLUE_CLASS = {'nb', 'phrase', 'num', 'unit', 'tnum', 'underline-teal', 'sent', 'mark', 'hl', 'em'}
HEADS = {'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}
SEP = '\u241f'   # 札と札の間など、つなげて読んではいけない所の印
OPENERS = '「『（(〈【、・'
CLOSERS = '、。」』）)〉】：:・'


def _soft(c):
    """ひらがなか数字。包みの前後がこれなら、文の途中と見る。"""
    return 'ぁ' <= c <= 'ゖ' or c.isdigit()


class Grab(HTMLParser):
    """本文の字を、かたまり（見出し、段落、箇条書きの 1 項目、札など）ごとに集める。

    span などの包みで字を切るかどうかは、前後の字で決める。
    ・見出しの中と、GLUE_CLASS の包みは、いつもつなげる
    ・包みが閉じて、字を挟まずに次の包みが開く所（札の並び、凡例）は、切る
    ・class の無い包みは、つなげる
    ・class のある包みは、前後がひらがなや数字、句読点ならつなげ、そうでなければ切る
    """

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []          # {'tag','cls','text'}
        self.stack = []           # (tag, cls, kind, bound)  kind: dead / inline / block
        self.toks = []            # ('t', 字) / ('o' か 'c', 'glue' か 'plain' か 'piece')
        self.cur = ('body', '')
        self.bold = 0
        self.script_ja = 0        # スクリプトの中の、かなや漢字を含む文字列の数

    def _dead(self):
        return any(s[2] == 'dead' for s in self.stack)

    def flush(self):
        out, pend = [], []

        def last_char():
            for s in reversed(out):
                if s == SEP: return None
                t = s.rstrip()
                if t: return t[-1]
            return None

        for kind, v in self.toks:
            if kind != 't':
                if v != 'glue': pend.append((kind, v))
                continue
            if not v.strip():
                out.append(v); continue
            if pend:
                prev, nxt = last_char(), v.lstrip()[0]
                if prev is None: cut_here = False
                elif {k for k, _ in pend} == {'o', 'c'}: cut_here = True
                elif all(c == 'plain' for _, c in pend): cut_here = False
                else: cut_here = not (_soft(prev) or prev in OPENERS or _soft(nxt) or nxt in CLOSERS)
                if cut_here: out.append(SEP)
                pend = []
            out.append(v)
        self.toks = []
        for piece in ''.join(out).split(SEP):
            piece = re.sub(r'\s+', ' ', piece).strip()
            if piece:
                self.blocks.append({'tag': self.cur[0], 'cls': self.cur[1], 'text': piece})

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get('class') or '').split()
        dead = self._dead()
        off = tag in SKIP or 'data-nh-skip' in a or a.get('aria-hidden') == 'true'
        if not dead and not off:
            for key in ('aria-label', 'alt', 'title'):
                v = (a.get(key) or '').strip()
                if v: self.blocks.append({'tag': key, 'cls': '', 'text': re.sub(r'\s+', ' ', v)})
        if tag in VOID:
            if tag == 'br' and not dead: self.toks.append(('t', ' '))
            return
        if dead:
            self.stack.append((tag, '', 'dead', None)); return
        if tag in ('b', 'strong') and not off: self.bold += 1
        c0 = cls[0] if cls else ''
        if tag in INLINE:
            if self.cur[0] in HEADS or set(cls) & GLUE_CLASS: bound = 'glue'
            else: bound = 'piece' if (cls or off) else 'plain'
            self.toks.append(('o', bound))
            self.stack.append((tag, c0, 'dead' if off else 'inline', bound))
        else:
            self.flush()
            if not off: self.cur = (tag, c0)
            self.stack.append((tag, c0, 'dead' if off else 'block', None))

    def handle_endtag(self, tag):
        if tag in VOID: return
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == tag:
                bound = self.stack[i][3]
                del self.stack[i:]
                if self._dead(): return
                if bound:
                    self.toks.append(('c', bound))
                else:
                    self.flush()
                    par = [s for s in self.stack if s[2] == 'block']
                    self.cur = (par[-1][0], par[-1][1]) if par else ('body', '')
                return

    def handle_data(self, data):
        if self._dead():
            if self.stack and self.stack[-1][0] == 'script':
                self.script_ja += len(re.findall(r'[\'"`][^\'"`\n]*[ぁ-んァ-ヶ一-龠][^\'"`\n]*[\'"`]', data))
            return
        self.toks.append(('t', data))

    def close(self):
        super().close()
        self.flush()


def blocks_of(html):
    g = Grab()
    g.feed(html)
    g.close()
    return g.blocks, g.bold


# ---- 見つける言い回し ----

KAZARI = [
    '徹底的に', '圧倒的', '劇的に', '飛躍的に', '非常に重要', '極めて重要', '言うまでもなく', '言うまでもありません', 'まさしく',
    'ではないでしょうか', 'いかがでしょうか', 'いかがでしたか', 'と言えるでしょう', 'と言えるだろう', 'と言えます',
    'ここで注目したいのは', '見ていきましょう', '解説していきます', '紹介していきます', '深掘りしていきます', '結論から言うと',
    '多角的', '包括的', '総合的', '本質的', '核心', '根本的な', '鍵となる', '深掘り', '掘り下げ', '言語化', '正面から',
    '革新的', '画期的', '究極',
]
NAZORI = [
    (r'ことができ(?!な)', '回りくどい言い方', '「〜できる」にする'),
    (r'することによって|することにより', '英語をなぞった言い方', '「〜して」「〜すると」にする'),
    (r'という点で|という観点から', '英語をなぞった言い方', '「〜では」にする'),
    (r'にとって(?:重要|不可欠|必要不可欠|大切)', '英語をなぞった言い方', '「〜には〜が要る」にする'),
    (r'に他ならな|にほかならな|であることは間違いな', '英語をなぞった言い方', '「〜だ」と書く'),
    (r'をもたら[すしさ]', '英語をなぞった言い方', '人や状況を主語にする'),
]
TATOE_V = r'(?:が|を|に|で|も|は)(効[くいかき]|拾[うっいわ]|響[くいかき]|刺さ[るっりら]|吐[くいかき]|投げ[るてら]|叩[くいかき]|走[るっらり]|育[つっちて])|を(回[すしさ](?!て?い?ない))'
TATOE_N = r'入口|入り口|受け口|土台|背骨|羅針盤|両輪|(?<!検索)エンジン|起爆剤|橋渡し|架け橋|土壌|旗印|階梯|(?<![一-龠々])(?:芯|器|肝|罠)(?=[をがはにのとでも、。]|$)'
WAGO = r'(?<![お一-龠々])(確かめ|知らせ)(?=[のをはがも]|$)|(?<=の)決め(?=[をはがも、。]|$)'
NIJUU = r'ないわけでは(?:な|あり)|ないことは(?:な|あり)|なくはな|ないとは(?:言え|限ら)な|ないではな'
PLACE = ('金額|価格|料金|日付|日時|期日|期限|開始日|終了日|締切日|実施日|公開日|人数|件数|数字|数値|割合|名前|氏名|社名|会社名|団体名|'
         '部署|部署名|担当|担当者|役職|住所|電話番号|メールアドレス|未定|未記入|要記入|タイトル|見出し|本文|テキスト|URL|リンク')
# 「直す」にする穴埋め：中が、入れる物の名前だけの角括弧と、TODO の類
ANA = (r'[\[［](?:約|およそ)?(?:%s)[\]］]|[\[［]ここに[^\]］]{0,14}[\]］]|[\[［][^\]］]{1,10}を(?:入れる|記入|入力)[\]］]'
       r'|(?i:[\[［](?:amount|date|name|number|title|text|x{2,})[\]］])|\bTODO\b|\bTBD\b|Lorem ipsum|ダミーテキスト|サンプルテキスト') % PLACE
# 「見る」にする穴埋め：ほかの角括弧と、伏せ字
ANA_SEE = r'[\[［](?!注|※|出典|参考|再掲|新設|案|PDF|外部)[^\]］\d０-９\s=\'"][^\]］=\d０-９]{0,14}[\]］]|〇〇|○○|××|ＸＸ'
LABEL_HEAD = r'(?:について|に関して|の概要|の背景|のまとめ)$|^(?:概要|背景|はじめに|おわりに|まとめ|今後の展望|ポイント|アジェンダ|目次)$'
DASH = r'――|——|—|─{2,}|━{2,}|[!！]{2,}'
KANJI_RUN = r'[一-龠々]{7,}'
NO_CHAIN = r'(?:[^\s、。「」（）()のやとをがはにでへもか・／:：\u241e]{1,8}の){3}[^\s、。の]'
QUOTE = r'「[^「」]{20,}」'          # もとの資料からの長い引用。中の言葉は直す相手ではないので、見ない
NOTE_HEAD = r'^(?:出典|出所|資料|参考|注|もとの文書|もとの資料|Source|Note)\s*(?:[：:\d０-９]|$)|^※|^[（(]注[）)]'
PAREN = r'[（(]([^（()）]{8,})[)）]'


def cut(text, s, e, pad=10):
    a, b = max(0, s - pad), min(len(text), e + pad)
    return ('…' if a else '') + text[a:b] + ('…' if b < len(text) else '')


def where_of(b):
    return b['tag'] + ('.' + b['cls'] if b['cls'] else '')


def inspect_blocks(blocks, bold=0):
    F = []

    def add(level, code, msg, b=None, text=''):
        F.append({'level': level, 'cat': '言葉', 'code': code, 'msg': msg, 'text': text, 'where': where_of(b) if b else ''})

    body = [b for b in blocks if b['tag'] not in ('title',)]
    chars = sum(len(b['text']) for b in body)
    neg_mid, neg_end, kanji = [], [], {}
    for b in body:
        raw = b['text']
        for m in re.finditer(ANA, raw):
            add('fix', 'ana', '穴埋めが残っている。中身を入れるか、頼んだ人に聞く', b, cut(raw, m.start(), m.end()))
        for m in re.finditer(ANA_SEE, raw):
            if re.fullmatch(ANA, m.group(0)): continue
            add('see', 'ana_see', '穴埋めや伏せ字かもしれない。中身を入れ忘れていないか', b, cut(raw, m.start(), m.end()))
        if '【要確認】' in raw:
            add('see', 'youkakunin', '【要確認】が残っている。渡すときに伝える', b, cut(raw, raw.find('【要確認】'), raw.find('【要確認】') + 5))
        if re.match(NOTE_HEAD, raw): continue      # 出典と注の行は、資料の名前が入るので、ここから先は見ない
        t = re.sub(QUOTE, '「…」', raw)
        for w in KAZARI:
            i = t.find(w)
            if i >= 0: add('see', 'kazari', '飾りの言葉「%s」。削っても意味が変わらないなら、削る' % w, b, cut(t, i, i + len(w)))
        for pat, kind, how in NAZORI:
            m = re.search(pat, t)
            if m: add('see', 'nazori', '%s。%s' % (kind, how), b, cut(t, m.start(), m.end()))
        for m in re.finditer(TATOE_V, t):
            add('see', 'tatoe_v', 'たとえの動詞かもしれない。何が起きるかを書く（ふつうの意味で使っているなら残す）', b, cut(t, m.start(), m.end()))
        for m in re.finditer(TATOE_N, t):
            add('see', 'tatoe_n', '物にたとえた名前かもしれない。何のことかを書く', b, cut(t, m.start(), m.end()))
        for m in re.finditer(WAGO, t):
            add('see', 'wago', '和語にしすぎた名詞かもしれない。ふだんの漢語（確認、通知、照合 など）に戻す', b, cut(t, m.start(), m.end()))
        for m in re.finditer(KANJI_RUN, t): kanji.setdefault(m.group(0), b)
        t_no = re.sub(r'(?<![一-龠々ぁ-ん])[こそあど]の', '\u241e\u241e', t)      # 「この」「その」の「の」は数えない（字数は変えない）
        for m in re.finditer(NO_CHAIN, t_no):
            add('see', 'no', '「の」が 3 つ以上続く。動詞に開く', b, cut(t, m.start(), m.end(), 2))
        for m in re.finditer(NIJUU, t):
            add('see', 'nijuu', '二重の打ち消し。すなおな形にできるなら直す（控えめに言うことが意図なら残す）', b, cut(t, m.start(), m.end()))
        for m in re.finditer(PAREN, t):
            inner = m.group(1)
            if '。' in inner.rstrip('。') or (len(inner) >= 25 and '「' not in inner and not re.search(r'\d{4}', inner)):
                add('see', 'paren', '括弧の中に文が入っているか、括弧が長い。本文に出すか、補足に回す', b, cut(t, m.start(), m.end(), 2))
        for m in re.finditer(DASH, t):
            add('see', 'dash', 'ダッシュか、感嘆符の重ね。使わない', b, cut(t, m.start(), m.end()))
        if 'ご清聴ありがとう' in t:
            add('see', 'seichou', 'お礼で終わっている。聞いた人にしてほしいことで終える（もとの資料に無ければ、足さずに聞く）', b, t[:30])
        for s in re.split(r'(?<=[。！？])', t):
            s = s.strip()
            if len(re.sub(r'\s', '', s)) >= 90:
                add('see', 'nagai', '長い文（%d 字）。言いたいことが 2 つなら分ける' % len(re.sub(r'\s', '', s)), b, s[:28] + '…')
            for m in re.finditer(r'ではなく|じゃなく|だけでなく|のみならず|(?<!だけ)でなく', s):
                neg_mid.append((b, cut(s, m.start(), m.end())))
            if re.search(r'(?:ではない|ではありません|じゃない|わけじゃない)(?:のです|んです|のだ)?。?$', s):
                neg_end.append((b, s[-24:]))
        if b['tag'] in ('h1', 'h2'):
            if re.search(LABEL_HEAD, t):
                add('see', 'label', '見出しが名前だけ。その節で言いたいことか、中身が分かる名前を書く（探して読むページと、短い節は残す）', b, t)
            if len(t) > 50:
                add('see', 'dai_nagai', '題か見出しが長い（%d 字）。言いたいことを 1 つに絞る' % len(t), b, t[:28] + '…')
    if kanji:
        ks = sorted(kanji, key=lambda k: -len(k))
        add('see', 'kanji', '漢字が 7 字以上続く語が %d 種類。制度や組織の名前は残し、ほかはひらがなを交えて開く' % len(ks), kanji[ks[0]], '／'.join(ks[:8]) + ('／ほか' if len(ks) > 8 else ''))
    if len(neg_mid) >= 3:
        add('see', 'uchikeshi', '「〜ではなく」「〜でなく」「〜だけでなく」などが %d 回。読む人がそう思っていそうな所だけに残す' % len(neg_mid), neg_mid[0][0], '／'.join(x[1] for x in neg_mid[:3]))
    if len(neg_end) >= 4:
        add('see', 'uchikeshi_end', '「〜ではない。」で終わる文が %d 回。言いたい方だけを書けないか' % len(neg_end), neg_end[0][0], '／'.join(x[1] for x in neg_end[:3]))
    # 見出しの形がそろいすぎ／同じ書き出しが続く
    heads = [b for b in body if b['tag'] in ('h2', 'h3')]
    run = 0
    for b in heads + [None]:
        if b is not None and re.match(r'^.{1,14}[：:].+', b['text']): run += 1; last = b
        else:
            if run >= 3: add('see', 'soroi', '「名詞：文」の形の見出しが %d つ続く。同じ形にそろえない' % run, last, last['text'][:24])
            run = 0
    prev, run, first = None, 0, None
    for b in body + [None]:
        if b is not None and b['tag'] in ('li', 'p', 'h3', 'dd') and len(b['text']) < 8: continue      # 項目の頭の短い札は飛ばす
        key = (b['tag'], re.sub(r'[\d０-９\s]', '', b['text'])[:4]) if b is not None and b['tag'] in ('li', 'p', 'h3', 'dd') else None
        if key is not None and key == prev: run += 1
        else:
            if run >= 3: add('see', 'kakidashi', '同じ書き出しの項目が %d つ続く。順序や主語を入れ替える' % run, first, first['text'][:24])
            run, first = (1, b) if key is not None else (0, None)
        prev = key
    if bold >= 8 and chars and bold > chars / 250:
        add('see', 'futoji', '太字が %d か所ある。本当に見てほしい所にだけ使う' % bold)
    return {'findings': F, 'stats': {'chars': chars, 'blocks': len(body), 'bold': bold}}


def inspect_html(html, rendered=False):
    """HTML の字を調べる。rendered は、描画した後の DOM を渡したとき（check.py から）に True。"""
    g = Grab()
    g.feed(html)
    g.close()
    rep = inspect_blocks(g.blocks, g.bold)
    extra = []
    if html.count('\ufffd') >= 10:
        extra.append({'level': 'fix', 'cat': '言葉', 'code': 'moji', 'msg': '読めない字が多い。UTF-8 で保存されているかを確かめる（この検査は、字を調べられていない）', 'text': '', 'where': ''})
    if g.script_ja and not rendered:
        extra.append({'level': 'see', 'cat': '言葉', 'code': 'script', 'msg': 'スクリプトの中に字がある（%d か所）。この検査は、スクリプトが書き出す字を見ない。check.py を通すか、画面で確かめる' % g.script_ja, 'text': '', 'where': 'script'})
    rep['findings'] = extra + rep['findings']
    rep['blocks'] = g.blocks
    rep['stats']['rendered'] = bool(rendered)
    return rep


def inspect_file(path):
    return inspect_html(pathlib.Path(path).read_text(encoding='utf-8', errors='replace'))


LEVEL = {'fix': '直す', 'see': '見る'}


def report_lines(rep, show=6):
    fs = rep['findings']
    nf = sum(1 for f in fs if f['level'] == 'fix'); ns = len(fs) - nf
    how = '・描画した後の字' if rep['stats'].get('rendered') else ''
    L = ['■ 言葉（%s 字・%d かたまり%s）  直す %d 件・見る %d 件' % (format(rep['stats']['chars'], ','), rep['stats']['blocks'], how, nf, ns)]
    for lv in ('fix', 'see'):
        cur = [f for f in fs if f['level'] == lv]
        if not cur: continue
        L.append('  【%s】' % LEVEL[lv])
        groups = {}
        for f in cur: groups.setdefault(f['code'], []).append(f)
        for code, items in groups.items():
            for f in items[:show]:
                L.append('   [言葉] %s' % f['msg'])
                tail = []
                if f.get('text'): tail.append('「%s」' % f['text'])
                if f.get('where'): tail.append(f['where'])
                if tail: L.append('        ' + '  '.join(tail))
            if len(items) > show: L.append('        （同じ種類の指摘が、ほかに %d 件。code "%s"）' % (len(items) - show, code))
    if not fs: L.append('  見つかったものは無い。題と見出しの通読と、図の形は、references/kotoba.md の「確かめる順」で確かめる')
    return L, nf, ns


def main():
    ap = argparse.ArgumentParser(description='ページの字を抜き出して、疑わしい言い回しを見つける')
    ap.add_argument('page', help='HTML ファイル')
    ap.add_argument('--text', action='store_true', help='抜き出した字だけを、かたまりごとに出す')
    ap.add_argument('--heads', action='store_true', help='題と見出しだけを出す')
    ap.add_argument('--json', action='store_true', help='結果を JSON で出す')
    ap.add_argument('--strict', action='store_true', help='「直す」が 1 件でもあれば終了コード 1')
    a = ap.parse_args()
    try: sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    except Exception: pass
    src = pathlib.Path(a.page).resolve()
    if not src.is_file(): sys.exit('ファイルが無い：%s' % src)
    rep = inspect_file(src)
    if a.text or a.heads:
        for b in rep['blocks']:
            if a.heads and b['tag'] not in HEADS: continue
            print('%-12s %s' % (where_of(b)[:12], b['text']))
        return
    if a.json:
        print(json.dumps({'findings': rep['findings'], 'stats': rep['stats']}, ensure_ascii=False, indent=1)); return
    L, nf, ns = report_lines(rep)
    print('mirai-presentation 言葉の検査  %s\n' % src.name)
    print('\n'.join(L))
    if a.strict and nf: sys.exit(1)


if __name__ == '__main__':
    main()
