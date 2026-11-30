# 013 — GO's first slot is Focus, not Chat ⇄ Terminal

Status: accepted (2026-11-30). Supersedes the slot assignment in `012`, keeps its wheel contract.

## Decision

`012` promised a Chat ⇄ Terminal slot in GO. Orca Mobile has no live toggle between the two views of
an existing tab: the choice is made when a tab is created (`session-view-preferences` only stores the
default for new tabs), so no surface can register `view.chat-terminal` and the slot was always dark.

The slot becomes `view.focus-mode`, labelled **Focus**. A session registers it; anywhere else it is
unavailable with `Focus mode needs a session`, exactly as the old slot said `Open a session first`.

## Why this and not a new slot

- GO stays four slots at the same angles, so `012`'s "an action keeps its angle everywhere" holds.
- Focus mode is the one pad feature with no touch equivalent, so it belongs on the dial a hand can
  always reach rather than behind View ▸.
- `view.chat-terminal` is removed from `wheel-action-ids.ts` instead of left unregistered: an id with
  no producer is what `005`'s audit counted as a gap.

## Consequences

- `view.focus-mode`, `view.shortcuts` and `view.input` are registered by the session screen; `do.view`
  gathers them into its View ▸ menu.
- A future per-tab view toggle can re-add `view.chat-terminal` as a fifth entry in View ▸ without
  moving any slot.
