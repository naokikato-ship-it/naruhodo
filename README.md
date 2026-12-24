<h1 align="center">mirai-presentation</h1>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.en.md)

図解が主役のページを AI に作らせるスキル [naruhodo](https://github.com/nobunosuke/naruhodo)（nobunosuke さん作）を、チームみらいの見た目に合わせて作り直した版です。

- 作り方は、もとの naruhodo のまま使います
- 色・書体・線・アイコンは、チームみらいのデザインシステムに合わせます
- 改行・大きさ・位置・書体の細かい所は、決まりの文と、描画して調べる検査の道具で守ります
- 題、見出し、図の中の字は、言葉の決まりと、言葉の検査で守ります。もとにしたのは、仕事の日本語のためのスキル [natural-japanese](https://github.com/coji/natural-japanese)（coji さん作）です

<p align="center">
  <img src="./assets/mirai-presentation-example.png" alt="作例：mirai-presentation の使い方を説明するページの冒頭。頼む、素材集め、図を作る、検査、直す、受け取る、の流れの図" width="820">
</p>

作例：このスキルで作った、スキルの使い方のページの冒頭です。

## もとの naruhodo と違う所

| | naruhodo | mirai-presentation |
|---|---|---|
| 作り方 | 図は毎回ゼロから作る。素材は本物を取りに行く。渡す前に画面を見る | 同じ |
| 色 | 決めていない | ティール 1 色と、墨と灰 |
| 書体 | 決めていない | Noto Sans JP。大きい数字は Poppins |
| アイコン | 線画（Lucide など） | Phosphor の regular |
| 細部 | 画面を見て直す | 決まりを書き出し、検査の道具で確かめる |
| 言葉 | 決めていない | もとの資料に無いことを、字でも図の形でも足さない。飾りの言葉とたとえの語を、検査で見つける |
| スライド | 無し | 1 枚ずつ検査できる |
| 呼び方 | 名前を出したときだけ動く（`/naruhodo`） | 図で見せたほうが伝わる頼みなら、名前を出さなくても動く。名前を出せば、必ず使う（`/mirai-presentation`） |

## 入っているもの

```text
skills/mirai-presentation/
  SKILL.md                    スキルの本文
  references/mirai-design.md  みらいの見た目（色・書体・形・アイコン・ロゴ）
  references/craft.md         細部の決まり（改行・大きさ・位置・書体）と、検査の使い方
  references/kotoba.md        言葉の決まり（題、見出し、図の中の字、文、数字、確かさ）
  references/slides.md        スライドの形で頼まれたとき
  assets/mirai-base.css       色・書体・改行の既定（部品は入っていない）
  scripts/check.py            検査の道具
  scripts/inspect_page.js     検査の中身（ページの中で走る）
  scripts/kotoba.py           言葉の検査（ページの字を抜き出して調べる。単独なら Python だけで動く）
  agents/openai.yaml          Codex 用の設定
  LICENSE                     ライセンス（フォルダだけを配るときのため）
  LICENSES/                   もとにしたスキルのライセンス（natural-japanese）
mirai-presentation.zip        Claude.ai に登録するための zip（skills/mirai-presentation と同じ中身）
tests/bad.html                わざと崩したページ（検査の道具の確かめ用）
tests/bad-kotoba.html         わざと言葉を崩したページ（言葉の検査の確かめ用）
assets/                       README の画像（作例）
```

党のロゴは入っていません。使うときは、公式のファイルを別に用意します。

## 入れ方

描画の検査（check.py）には、Python 3.8 以上と、Chrome か Edge が要ります。言葉の検査（kotoba.py）は、Python だけで動きます。ほかに入れるものはありません。

### Claude Code（プラグイン）

```text
/plugin marketplace add naokikato-ship-it/naruhodo
/plugin install mirai-presentation@mirai-presentation
```

### Claude Code（フォルダを置く）

リポジトリを取ってきて、`skills/mirai-presentation` をフォルダごと `~/.claude/skills/` に置きます。

```bash
git clone https://github.com/naokikato-ship-it/naruhodo.git

# Mac・Linux
mkdir -p ~/.claude/skills && cp -r naruhodo/skills/mirai-presentation ~/.claude/skills/

# Windows（PowerShell）
New-Item -ItemType Directory -Force $HOME\.claude\skills | Out-Null
Copy-Item -Recurse naruhodo\skills\mirai-presentation $HOME\.claude\skills\
```

プロジェクトの中だけで使うなら、置き先を、そのプロジェクトの `.claude/skills/` にします。

### Codex

同じフォルダを、`~/.agents/skills/` に置きます（前の版の Codex は `~/.codex/skills/` を読みます）。リポジトリの中だけで使うなら、そのリポジトリの `.agents/skills/` に置きます。

検査の道具は、ブラウザを起動し、書体をネットから読み込みます。Codex の sandbox で止まるときは、承認して流すか、sandbox の外で流します。

### Claude.ai（Web・デスクトップアプリ）

リポジトリにある [`mirai-presentation.zip`](./mirai-presentation.zip) を落として、スキルをアップロードする画面から上げます。zip の中身は、`skills/mirai-presentation` と同じです（zip を開くと `mirai-presentation/SKILL.md` がある形）。コード実行を有効にしておく必要があります。画面の場所は変わることがあるので、[公式のヘルプ](https://support.claude.com/en/articles/12512180-use-skills-in-claude)を見てください。

描画の検査は Chrome か Edge が要るので、この環境では動かないことがあります。そのときは、言葉の検査（kotoba.py）を単独で流し、細部は決まりの文を見て確かめます。

## 使い方

図で見せたほうが伝わる頼みなら、名前を出さなくても動きます。

```text
新しい経費精算の流れを、チームに説明する資料を作って。ぱっと見で分かるようにしたい
```

- 動く頼みの例：図解、説明ページ、まとめ資料、プレゼン資料、スライド、「1 枚にまとめて」
- 動かない頼みの例：短い答えで足りる質問、議事録やメールのような文章が主役の文書、PowerPoint や Word のようにファイルの形式を指定した頼み、アプリやサイトの画面づくり
- 必ず使いたいときは、名前を出します。Claude Code は `/mirai-presentation`（プラグインで入れたときは `/mirai-presentation:mirai-presentation`）、Codex は `$mirai-presentation`、Claude.ai は「mirai-presentation で」
- スライドにしたいときは、「スライドの形で」と添えます

自動で動くかどうかは、AI が頼みの中身から決めます。動かなかったときは、名前を出して頼み直します。

Claude のアーティファクトが使える環境ではアーティファクトで、使えない環境では HTML 1 ファイルで作ります。

## 検査の道具だけを使う

スキルを使わずに作ったページにも使えます。

```bash
python skills/mirai-presentation/scripts/check.py page.html
python skills/mirai-presentation/scripts/check.py deck.html --frames "body > section" --widths 1920
python skills/mirai-presentation/scripts/check.py page.html --reveal "[role=tooltip]"
python skills/mirai-presentation/scripts/check.py page.html --palette none
python skills/mirai-presentation/scripts/kotoba.py page.html                 # 言葉の検査だけ（ブラウザは要らない）
python skills/mirai-presentation/scripts/kotoba.py deck.html --heads         # 題と見出しだけを抜き出す
```

Mac や Linux で `python` が無いときは `python3`。

- PC 幅（1280px）とスマホ幅（390px）で描画して、次を調べます
  - はみ出し、切れ、字の重なり
  - 改行（最後の行が 1〜3 字、語や数字の途中での折れ、行の頭と終わりに置けない字）
  - 並ぶ箱の上端・左端・高さ・間隔のずれ
  - 字の大きさの種類と下限、実際に描かれた書体
  - みらいの色にない色、字と地の色の差、グラデーション、角丸、影
  - 絵文字、画像の読み込みと縦横比、スクリプトのエラー
- 結果は「直す」と「見る」に分けて出ます。画面も撮ります
- `--frames` を付けると、スライドを 1 枚ずつ調べて撮ります
- `--reveal` を付けると、ツールチップのように隠れている所を、全部出した状態で調べます
- `--palette none` を付けると、みらいの色と書体の決まりを当てません
- 最後に、言葉の検査も流れます。描画した後の字を調べるので、スクリプトが書き出した字も入ります。`kotoba.py` を単独で流すと、ファイルに書かれた字だけを調べます
- 1 列に切り替える幅のすぐ上を見ていないときは、結果の終わりに、流す幅が出ます
- `tests/bad.html` と `tests/bad-kotoba.html` に当てると、どんな指摘が出るかが分かります

## もとの naruhodo

このリポジトリは [nobunosuke/naruhodo](https://github.com/nobunosuke/naruhodo) のフォークです。もとのスキルは、このリポジトリには入っていません。色や書体を決めずに作りたいときは、本家のスキルを使います。入れ方と、どんなスキルかは、本家の README にあります。

このスキルは、版 0.2.0 までは mirai-naruhodo という名前でした。

## ライセンス

[MIT](./LICENSE)。もとの naruhodo の著作権表示（Copyright (c) 2026 nobunosuke）は、LICENSE にそのまま残しています。`skills/mirai-presentation` のフォルダだけを配るときのために、同じ LICENSE をフォルダの中にも置いています。

言葉の決まり（`references/kotoba.md`）は、[natural-japanese](https://github.com/coji/natural-japanese)（Copyright (c) 2026 coji、MIT License）の考え方と例を使っています。同じリポジトリの critical-thinking の決まりも、一部使っています。言葉の検査が見つける言い回しの多くと、目安の数の一部（漢字 7 字、「の」3 つ、90 字、打ち消し 3 回と 4 回、同じ書き出し 3 つ）も、natural-japanese の lint、calques、チェックリストから選びました。ライセンスの全文は `skills/mirai-presentation/LICENSES/natural-japanese.txt` にあります。

図の形の決まりなど、このスキルで足した決まりもあります。主なものは、`references/kotoba.md` の終わりに書いてあります。言葉の検査の道具のコードは、このスキルのために書いたものです。
