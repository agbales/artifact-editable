# artifact-editable

Claude Code skill that makes text on any Claude HTML artifact editable in place, with saved changes.

![Editing the headline and intro of a demo bakery artifact in place, with the bar counting edited sections](docs/demo.gif)

[Watch the full-quality video](docs/demo.mp4)

## Install

In Claude Code, run:

```
/plugin install artifact-editable --marketplace agbales/artifact-editable
```

Or copy the files yourself:

```sh
git clone https://github.com/agbales/artifact-editable.git ~/.claude/skills/artifact-editable
```

You also need the claude.ai artifacts connector turned on in Claude Code.

To get updates automatically, open `/plugin`, go to **Marketplaces**, pick `agbales` and turn on auto-update. If you cloned, run `git pull` in that folder.

## Usage

1. Ask Claude Code: **"make https://claude.ai/artifact/… editable"**
2. Open the artifact with `#edit` on the end of the link.
3. Click any text and type. Shift+Enter adds a line break. The up and down arrows move to the next or previous text.
4. Click **Done** to leave edit mode.

You can also just ask Claude to change some text on an artifact. It makes the change, turns on edit mode if the page doesn't have it, and tells you.

Only the artifact's owner and editors can save. Other viewers can open `#edit`, but their changes are refused.

## How it works

Edits are saved in the artifact's own built-in database, one entry per piece of text, holding the original and the new text. When the page loads, it swaps in the saved text wherever the original still matches. If the HTML changes underneath, the old edit is ignored instead of landing on the wrong text. So before Claude changes an editable page, it writes the saved edits into the HTML first, and none get lost.

## Files

- `SKILL.md`: the steps Claude follows.
- `.claude-plugin/`: lets Claude Code install it as a plugin.
- `editable.js`: the edit script added to the page.

## Limits

- Doesn't work on artifacts made from a type (Docs, Slides, Design), which can't take added code.
- Text that re-sorts, filters or redraws on click needs to be excluded.
- Pages made of several files (extra images or files) lose their gallery preview picture.
