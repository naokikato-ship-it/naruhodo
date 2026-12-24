<h1 align="center">mirai-naruhodo</h1>

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[日本語](./README.md)

A fork of [naruhodo](https://github.com/nobunosuke/naruhodo) by nobunosuke, a skill that makes AI agents build diagram-first explainer pages. This version keeps the original method and adds two things:

- The look follows the Team Mirai design system: one teal hue with ink and grays, Noto Sans JP, Poppins for large numerals, Phosphor icons.
- Fine details (line breaks in Japanese text, sizes, alignment, fonts) are written down as rules and checked by a script that renders the page.

The skill text and its references are written in Japanese.

<p align="center">
  <img src="./assets/mirai-naruhodo-example.png" alt="Example: the top of a page, made with this skill, that explains how to use it" width="820">
</p>

Example: the top of a page made with this skill, explaining how to use the skill itself.

## Install

The checker needs Python 3.8+ and Chrome or Edge, and no other packages.

### Claude Code plugin

```text
/plugin marketplace add naokikato-ship-it/naruhodo
/plugin install mirai-naruhodo@mirai-naruhodo
```

### Claude Code, by folder

```bash
git clone https://github.com/naokikato-ship-it/naruhodo.git
mkdir -p ~/.claude/skills && cp -r naruhodo/skills/mirai-naruhodo ~/.claude/skills/
```

For one project only, copy it into that project's `.claude/skills/` instead.

### Codex

Copy the same folder into `~/.agents/skills/` (older Codex versions read `~/.codex/skills/`), or into a repository's `.agents/skills/`. The checker launches a browser and loads web fonts; if the Codex sandbox blocks that, approve the command or run it outside the sandbox.

### Claude.ai

Zip the `mirai-naruhodo` folder itself (so the zip contains `mirai-naruhodo/SKILL.md`) and upload it as a skill. Code execution must be enabled. See the [help article](https://support.claude.com/en/articles/12512180-use-skills-in-claude) for where the upload screen is. The checker may not run there, since it needs Chrome or Edge; the written rules still apply.

## Use

The skill runs only when you name it.

```text
/mirai-naruhodo Make a page that explains our new expense flow to the team
```

- Use `/mirai-naruhodo:mirai-naruhodo` when installed as a plugin, and `$mirai-naruhodo` in Codex.
- Add "as slides" to get a slide deck.

## The checker

`scripts/check.py` renders a page at desktop and phone widths in headless Chrome or Edge, reports overflow, overlapping text, bad line breaks, misaligned boxes, font fallbacks, off-palette colors and low contrast, and takes screenshots. Findings are split into "fix" and "look".

```bash
python skills/mirai-naruhodo/scripts/check.py page.html
python skills/mirai-naruhodo/scripts/check.py deck.html --frames "body > section" --widths 1920
python skills/mirai-naruhodo/scripts/check.py page.html --reveal "[role=tooltip]"
python skills/mirai-naruhodo/scripts/check.py page.html --palette none
```

Use `python3` where `python` is not available. `--frames` checks a deck slide by slide, `--reveal` shows hidden elements such as tooltips before checking, and `--palette none` turns off the Team Mirai color and font rules.

## The original

The original skill is kept unchanged in `skills/naruhodo`. Installed as a plugin, it is available as `/mirai-naruhodo:naruhodo`. See the [upstream README](https://github.com/nobunosuke/naruhodo) for what it does.

## License

[MIT](./LICENSE). The original copyright notice (Copyright (c) 2026 nobunosuke) is kept in LICENSE. A copy of the same LICENSE is placed inside `skills/mirai-naruhodo` for when that folder is distributed on its own.
