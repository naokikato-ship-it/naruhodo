<h1 align="center"><ruby>/naruhodo<rp>（</rp><rt>なるほど</rt><rp>）</rp></ruby></h1>

<p align="center">
  <img src="./assets/before-after.ja.png" alt="Claude Code に同じ依頼を送って作ったページの、同じ話をしている所。左のスキルなしは文章のカード、右の naruhodo は AI ごとに違う図" width="900">
</p>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.en.md)

AI に「〜を説明するページを作って」と頼むと、手順の説明や表が縦に並んだ、文章の多いページになりがちです。naruhodo は開いた瞬間に「なるほど」と分かる、図解が主役のページを作らせるスキルです。

上の画像は Claude Code に同じ依頼「ChatGPT・Claude・Gemini の違いを、知らない人に説明するページを HTML で作って。」を送ってできた 2 つのページから、同じ話をしている所を切り出したものです。右は頭に `/naruhodo` を付けて送りました。

同じページのほかの所では、こんなことをしています。

<p align="center">
  <img src="./assets/inside.ja.png" alt="naruhodo が作ったページの一部。実際の画面に番号と枠を付けた図、会社の年表、公式の値で作った料金表" width="900">
</p>

| | スキルなし | naruhodo |
|---|---:|---:|
| 図・グラフ | 0 | 5 |
| 実際の画面のスクショ | 0 | 3 |
| リンク（出典など） | 3 | 20 |
| 文字数 | 3,270 | 3,121 |
| 作るのにかかった時間 | 2 分 21 秒 | 16 分 27 秒 |

naruhodo は素材を集めて画面を確かめる分、時間が長くかかります。

<details>
<summary>比べ方</summary>

どちらも個人の CLAUDE.md・メモリ・設定を読ませない Claude Code で、モデルは Opus 5.5、エフォートは高です（2026 年 12 月 12 日）。仕上がりは毎回変わります。naruhodo は 4 回作らせた中から 1 つを選び、スキルなしは 1 回目をそのまま使いました。図・グラフの数は目で数えた値です。

</details>

## naruhodo が AI にやらせること

- 図は中身に合わせて毎回ゼロから描く。カードに文章を置くだけで済ませない
- 文章は抑えて、補足はツールチップやトグルに入れる
- 素材は本物を取りに行く。人なら写真、サービスなら実際の画面、ロゴは公式サイトから、数字は一次ソースから
- 絵文字は使わない。アイコンは線画のものにする
- 渡す前に実際の画面を見て、崩れや読みにくさを直す

スキルの中身は [`skills/naruhodo/SKILL.md`](./skills/naruhodo/SKILL.md) の 20 行ほどです。

## 入れ方

### Claude Code のプラグイン

```text
/plugin marketplace add nobunosuke/naruhodo
/plugin install naruhodo@naruhodo
```

### npx skills add

```bash
npx skills add nobunosuke/naruhodo
```

Claude Code、Codex、Cursor など、スキルを読めるエージェントに入ります。

### Claude.ai（Web・デスクトップアプリ）

[naruhodo.zip](https://github.com/nobunosuke/naruhodo/releases/latest/download/naruhodo.zip) をダウンロードし、解凍せずに「設定」のスキルの画面からアップロードします。

## 使い方

名前を出して頼んだときだけ動きます。

```text
/naruhodo 新しい経費精算の流れを、チームに説明するページを作って
```

プラグインで入れたときは `/naruhodo:naruhodo` で呼びます。Claude のアーティファクトが使える環境ではアーティファクトで、使えない環境では HTML 1 ファイルで作ります。

## ライセンス

[MIT](./LICENSE)
