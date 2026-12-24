<h1 align="center">mirai-presentation</h1>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[日本語](./README.md)

A fork of [naruhodo](https://github.com/nobunosuke/naruhodo) by nobunosuke, a skill that makes AI agents build diagram-first explainer pages. This version keeps the original method and adds three things:

- The look follows the Team Mirai design system: one teal hue with ink and grays, Noto Sans JP, Poppins for large numerals, Phosphor icons.
- Fine details (line breaks in Japanese text, sizes, alignment, fonts) are written down as rules and checked by a script that renders the page.
- Wording (titles, headings, text inside diagrams) follows written rules and a text checker. The rules are adapted from [natural-japanese](https://github.com/coji/natural-japanese) by coji, a skill for natural business Japanese.

The skill text and its references are written in Japanese.

<p align="center">
  <img src="./assets/mirai-presentation-example.png" alt="Example: the top of a page, made with this skill, that explains how to use it" width="820">
</p>

Example: the top of a page made with this skill, explaining how to use the skill itself.

## Install

The rendering checker (`check.py`) needs Python 3.8+ and Chrome or Edge. The text checker (`kotoba.py`) needs only Python. No other packages.

### Claude Code plugin

```text
/plugin marketplace add naokikato-ship-it/naruhodo
/plugin install mirai-presentation@mirai-presentation
```

### Claude Code, by folder

```bash
git clone https://github.com/naokikato-ship-it/naruhodo.git
mkdir -p ~/.claude/skills && cp -r naruhodo/skills/mirai-presentation ~/.claude/skills/
```

For one project only, copy it into that project's `.claude/skills/` instead.

### Codex

Copy the same folder into `~/.agents/skills/` (older Codex versions read `~/.codex/skills/`), or into a repository's `.agents/skills/`. The checker launches a browser and loads web fonts; if the Codex sandbox blocks that, approve the command or run it outside the sandbox.

### Claude.ai

Download [`mirai-presentation.zip`](./mirai-presentation.zip) from this repository and upload it as a skill. It holds the same files as `skills/mirai-presentation` (the zip contains `mirai-presentation/SKILL.md`). Code execution must be enabled. See the [help article](https://support.claude.com/en/articles/12512180-use-skills-in-claude) for where the upload screen is. The rendering checker may not run there, since it needs Chrome or Edge. In that case, run the text checker on its own and follow the written rules for the rest.

## Use

The skill runs on its own when a request is better shown in diagrams than in prose: an explainer page, a summary, presentation slides, "put this on one page".

```text
Make something that explains our new expense flow to the team, easy to grasp at a glance
```

- It stays out of the way for quick questions, text-first documents (minutes, emails), requests that name a file format (PowerPoint, Word, Excel), and app or site UI.
- To make sure it is used, name it: `/mirai-presentation` in Claude Code (`/mirai-presentation:mirai-presentation` when installed as a plugin), `$mirai-presentation` in Codex, or "use mirai-presentation" in Claude.ai.
- Add "as slides" to get a slide deck.

Whether it runs is the model's call, based on the request. If it does not, ask again and name the skill.

## The checker

`scripts/check.py` renders a page at desktop and phone widths in headless Chrome or Edge, reports overflow, overlapping text, bad line breaks, misaligned boxes, font fallbacks, off-palette colors and low contrast, and takes screenshots. Findings are split into "fix" and "look".

```bash
python skills/mirai-presentation/scripts/check.py page.html
python skills/mirai-presentation/scripts/check.py deck.html --frames "body > section" --widths 1920
python skills/mirai-presentation/scripts/check.py page.html --reveal "[role=tooltip]"
python skills/mirai-presentation/scripts/check.py page.html --palette none
python skills/mirai-presentation/scripts/kotoba.py page.html
python skills/mirai-presentation/scripts/kotoba.py deck.html --heads
```

Use `python3` where `python` is not available. `--frames` checks a deck slide by slide, `--reveal` shows hidden elements such as tooltips before checking, and `--palette none` turns off the Team Mirai color and font rules.

`scripts/kotoba.py` pulls the text out of a page and flags wording to look at again: leftover placeholders, filler words, translated-sounding phrases, metaphor words, long runs of kanji. It needs only Python. `check.py` runs it at the end on the rendered page, so text written by scripts is included; run on its own, it reads only the text in the file. `--heads` prints only the titles and headings, to read a deck's titles in sequence.

When a layout breakpoint lies between the tested widths and none of them is just above it, `check.py` prints the widths to add.

## The original

This repository is a fork of [nobunosuke/naruhodo](https://github.com/nobunosuke/naruhodo). The original skill is not included here. To build pages without a fixed look, use the original; see the [upstream README](https://github.com/nobunosuke/naruhodo) for how to install it and what it does.

Up to version 0.2.0, this skill was named mirai-naruhodo.

## License

[MIT](./LICENSE). The original copyright notice (Copyright (c) 2026 nobunosuke) is kept in LICENSE. A copy of the same LICENSE is placed inside `skills/mirai-presentation` for when that folder is distributed on its own.

The wording rules (`references/kotoba.md`) use ideas and examples from [natural-japanese](https://github.com/coji/natural-japanese) (Copyright (c) 2026 coji, MIT License), and a few rules from critical-thinking in the same repository. Most of the phrases the text checker looks for, and some of its thresholds (7 kanji in a row, three の in a row, 90 characters per sentence, 3 and 4 negations, 3 items with the same opening), were also chosen from natural-japanese's lint, calques script and checklist. Its license text is in `skills/mirai-presentation/LICENSES/natural-japanese.txt`.

Some rules, such as those on what the shape of a diagram implies, were added in this skill; the end of `references/kotoba.md` lists the main ones. The code of the text checker was written for this skill.
