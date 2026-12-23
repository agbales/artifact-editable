# claude-artifact-editable

A Claude Code skill that makes the text on any claude.ai artifact editable in place, saving each change as you type.

![Editing the headline and intro of a demo bakery artifact in place, with the bar counting edited sections](docs/demo.gif)

[Watch the full-quality video](docs/demo.mp4)

## Install

```sh
git clone https://github.com/agbales/claude-artifact-editable.git ~/.claude/skills/claude-artifact-editable
```

Claude Code needs the claude.ai artifacts connector, which provides the `claude-artifacts` tools.

## Usage

1. Ask Claude Code: **"make https://claude.ai/artifact/… editable"**
2. Open the artifact with `#edit` on the end of the link.
3. Click any text and type. Edited text is tinted blue, and the bar in the corner shows "N sections edited · Saved".
4. Click **Done** to leave edit mode. Everyone who opens the page sees the new text.

Only the artifact's owner and editors can save. Other viewers can open `#edit`, but their changes are refused.

Later:

- **"bake the edits"** writes your changes into the page's HTML for good.
- **"remove edit mode"** takes the script back out.

## How it works

Edits are saved in the artifact's own built-in database, one entry per piece of text, holding the original and the new text. When the page loads, it swaps in the saved text wherever the original still matches. If the HTML changes underneath, the old edit is ignored instead of landing on the wrong text.

## Files

- `SKILL.md`: the steps Claude follows.
- `editable.js`: the edit script added to the page.
- `example/index.html`: a plain demo page (a made-up bakery) to try the skill on.

## Limits

- Doesn't work on artifacts made from a type (Docs, Slides, Design), which can't take added code.
- Text that re-sorts, filters or redraws on click needs to be excluded.
