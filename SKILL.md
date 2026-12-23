---
name: claude-artifact-editable
description: Use when the user asks to make a claude.ai artifact editable — "make <artifact or link> editable", "let me edit the copy on this artifact", "add edit mode to this artifact" — or to bake/keep/apply/clear the text edits saved on one. Adds an in-page edit mode (open the link with #edit, click text, type; each change saves to the artifact's own db, writable by owner and editors only), and folds saved edits back into the HTML on request.
---

# Make a claude.ai artifact editable

Adds an edit mode to an artifact page. The owner or an editor opens the link with `#edit`, clicks any text and types. Each change saves to the artifact's built-in database (collection `copy`), and every viewer sees the saved text. The HTML stays the same until you **bake** the edits into it.

```
link#edit --> text becomes editable --> typing --> db copy/<hash> {key, original, text}
page load ---------------------------------------> reads copy --> swaps in text whose original still matches
```

The edit script is `editable.js`, next to this file. Use it as it is, and change only its `SEL` and `ROOT` constants.

## Set up

1. **Resolve the artifact.** `get_artifact` with the link or slug. Note `slug`, `version`, `read` (pass it as `shared_live` when it is `users`, `org` or `public`), and `title` (pass it as `artifact_title` when `public`).
   - **Refuse:** artifacts made from a type (Claude Docs, decks, designs; publish tools refuse them, and Docs are already editable), and artifacts that hold a live document.
   - **Not the user's own** (`owned_by_user` false from `read_artifact`): ask before changing a colleague's page.
2. **Check it isn't already set up.** `read_artifact`. If it already contains `id="editbar"` or `copy/" + hash`, tell the user it's already editable and give the `#edit` link.
3. **Read the page.** Work out where the text lives:
   - Static HTML text: covered by the default `SEL`.
   - Text drawn by script from data (cards, lists): fine as long as the order is fixed. The script runs after rendering and keys each element by its position.
   - Text that re-renders or reorders (sorting, filters, tabs drawn on click, pagination): the keys won't hold. Exclude those regions (add `data-no-edit` to the container) and tell the user.
4. **Lock the database to owner and editors.** `read_declaration`, then `declare_capabilities` with the **whole** existing declaration plus db:
   - Merge `{"path":"copy","read":"view","write":"admin"}` into `db.rules`, keeping any rules already there. Add `db: {rules:[that rule]}` if the page has no db.
   - Keep every other capability exactly as it was.
   - Declaring publishes a new version, so use its returned `version` as the next `base_version`.
5. **Insert the script.** `edit_version` on `index.html`:
   - Paste `editable.js` inside `<script>…</script>` just before `</body>`, after the page's own scripts.
   - Set `ROOT` to the page's main content container (`.wrap`, `main`, `#app`…), and set `SEL` to its text elements. Include class selectors for text spans the page uses (`.lede`, `.note`, `.hint`…). Never include buttons, links, form controls, or answer/choice text that the page saves.
   - Keys are `nearest ancestor id + child index path`. Add `id`s to large static sections that have none (header, each section) so keys survive small layout changes.
   - Don't use `#edit` if the page already routes on `location.hash`. Pick another free name and change `want()`.
   - As the last edit, update the page's `<meta name="claude:search">` to mention that the page's text can be changed in place with `#edit` (add the tag if it's missing).
6. **Verify.**
   - `db_write` with `asLevel: "interact"` setting `copy/permtest` must be refused (it reports `not-found`). If it succeeds, the rule didn't take: delete the document and fix step 4.
   - Pull the inserted script out of the page and run `node --check` on it.
7. **Report.** Say you updated the artifact (never "published"), and give the edit link `https://claude.ai/artifact/<id>#edit`. Add the controls: click text to edit, a blue tint marks edited text, the bottom bar shows save status, **Done** leaves edit mode. Clearing a box or retyping the original undoes that edit. Only the owner and editors can save.

## Bake edits into the HTML

When the user says bake, keep, apply, or make permanent:

1. `db_list` the `copy` collection. Each document has `key`, `original`, `text`, and a `version`.
2. `read_artifact`. For each document, find `original` in the source:
   - In HTML text: replace it with `text`, escaping `& < >`.
   - In a JSON data block or a JS string: replace it there, escaping for that context (JSON: `"` and `\`, and write `<` as `<`).
   - Found more than once, or not at all: use the `key` path to pick the right one. If it's still unclear, list it and ask.
3. Show the user each change as `before → after`, then apply them all in one `edit_version`.
4. Delete the baked documents with `db_write` (`op: "delete"`, `ifVersion` from step 1; up to 50 ops per call, one call at a time). Leave the edit script in place unless the user asks to remove edit mode.

## Remove edit mode

Use `edit_version` to delete the inserted `<script>` block. Bake or delete the `copy` documents first, or the saved text disappears from view while still sitting in the db. Then drop the `copy` rule with `declare_capabilities`, keeping the rest of the declaration.

## Gotchas

| Situation | What happens |
|---|---|
| You later change a line in the source | Its saved edit no longer matches `original`, so it's ignored. The page shows the new source text. Bake first if the edit should win. |
| Viewer isn't signed in, or the page is opened outside claude.ai | The edit bar explains, and nothing becomes editable. |
| A reviewer (Contributor) opens `#edit` | Text becomes editable, but saves are refused with "Only the page's owner or editors can change its text." |
| Artifact shared `users`/`org`/`public` | Every `declare_capabilities` / `edit_version` needs `shared_live` set to that value. |
| Conflict on publish | Re-read the artifact, redo the change on the live version, and retry. Never resend old content. |
