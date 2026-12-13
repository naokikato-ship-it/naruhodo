<h1 align="center"><ruby>/naruhodo<rp> (</rp><rt>なるほど</rt><rp>)</rp></ruby></h1>

<p align="center">
  <img src="./assets/before-after.en.png" alt="The same topic on two pages Claude Code made from the same request. Left, no skill: cards full of text. Right, naruhodo: a Venn diagram." width="900">
</p>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[日本語](./README.md)

Ask an AI to "make a page that explains X" and you usually get a long column of steps, tables and paragraphs. naruhodo is a skill that makes the agent build an explainer page where diagrams do the talking, so readers get it at a glance. *Naruhodo* is Japanese for "I see!"

The image above shows the same topic on two pages Claude Code made from the same request: "Make an HTML page that explains the difference between ChatGPT, Claude and Gemini to someone who has never used them." The right one had `/naruhodo` in front of the request.

Elsewhere on the same page, it does this:

<p align="center">
  <img src="./assets/inside.en.png" alt="Parts of the page naruhodo made: a flow of how a chat works, a launch timeline, a real screenshot with numbered markers, and a price chart" width="900">
</p>

| | No skill | naruhodo |
|---|---:|---:|
| Diagrams and charts | 0 | 4 |
| Screenshots of the real services | 0 | 3 |
| Links (sources and others) | 3 | 14 |
| Words | 1,193 | 822 |
| Time to build | 1 min 48 s | 14 min 28 s |

naruhodo takes longer because it collects real assets and checks the rendered page.

<details>
<summary>How these were made</summary>

Both ran on Claude Code without any personal CLAUDE.md, memory or settings, on Opus 5.5 with high effort (December 12, 2026). Results vary from run to run. The naruhodo page is the one we picked out of four runs; the no-skill page is the first run as is. Diagrams were counted by eye.

</details>

## What naruhodo makes the agent do

- Draw each diagram from scratch to fit the content, instead of dropping text into cards
- Keep the text short and move details into tooltips and toggles
- Fetch real assets: photos of people, screenshots of services, logos from official sites, numbers from primary sources
- No emoji; line icons only
- Look at the rendered page and fix what breaks before handing it over

The whole skill is about 20 lines: [`skills/naruhodo/SKILL.md`](./skills/naruhodo/SKILL.md). It is written in Japanese and works for pages in any language.

## Install

### Claude Code plugin

```text
/plugin marketplace add nobunosuke/naruhodo
/plugin install naruhodo@naruhodo
```

### npx skills add

```bash
npx skills add nobunosuke/naruhodo
```

Works with Claude Code, Codex, Cursor and other agents that read skills.

### Claude.ai (web and desktop app)

Download [naruhodo.zip](https://github.com/nobunosuke/naruhodo/releases/latest/download/naruhodo.zip) and upload it, without unzipping, from the Skills section of Settings.

## Usage

naruhodo only runs when you call it by name.

```text
/naruhodo Make a page that explains our new expense flow to the team
```

When installed as a plugin, call it as `/naruhodo:naruhodo`. It builds a Claude artifact where artifacts are available, and a single HTML file elsewhere.

## License

[MIT](./LICENSE)
