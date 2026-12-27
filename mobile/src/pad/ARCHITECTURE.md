# Orcapad Lite: the pad layer

A controller layer on top of an unmodified Orca mobile app. It ships inside the APK and must work with
an **official** Orca desktop: the session page is downloaded from the desktop, so nothing here may
depend on code inside that page.

## Rules

1. **Few upstream edits.** Fork-owned paths: `mobile/src/pad/`, `mobile/modules/pocketdeck-pad/`,
   `mobile/scripts/orcapad-lite-rebase.mjs`, `.github/workflows/orcapad-lite.yml`, `.github/README.md` (GitHub shows
   it instead of Orca's) and `.github/readme/`. Any change to an upstream
   file needs a line in "Upstream edits" below and a reason.
2. **One door to Orca.** Only `mobile/src/pad/orca-port/` imports from outside `mobile/src/pad/` and the
   pad module (React, React Native, Expo and npm packages are free). Enforced by a boundary test.
3. **The core decides, UIs draw.** Sticks, chords, holds, wheel state and geometry live in Rust. TypeScript
   never sees a stick sample; Kotlin and Java hold no behaviour.
4. **Lifted code stays recognisable.** `pd-input` is a byte-for-byte copy. Other lifted files keep their
   names and doc comments. `rust/PROVENANCE.md` names the Pocketdeck commit and each file.
5. **No decision from a single input.** A request decision is armed first, then confirmed with A.
6. **Without a pad attached the app is Orca.** Nothing is drawn, captured or resized.

## New upstream release

Upstream rewrites `main`, so nothing is merged. `node mobile/scripts/orcapad-lite-rebase.mjs` re-applies the fork on
the newest `android-v*` tag, as one commit on a new branch in a new worktree. `--check` only reports what broke. A new
fork-owned path goes in rule 1 and in the script's `FORK_OWNED`.

To publish the new branch, replace `main`'s files and keep its history, so no force push is needed: on the branch,
`git merge -s ours main`, then fast-forward `main` to it. The branch must stay the first parent: the script finds its
Orca tag that way.

## Layers

```
Android window events ─► PadWindowTap (Kotlin) ─► pad-core (Rust, JNI + JSON) ─► PadOverlayView (Dial.java)
                                                        │ intents            ▲ context (wheels, panels, focus)
                                                        ▼                    │
                                              mobile/src/pad (TypeScript) ───┘
                                               ├─ orca-port/   sessions, requests, routes, terminal keys, wheel look
                                               ├─ wheels/      GO / DO items from the port
                                               ├─ panels/      left lists, right docked Orca page
                                               └─ page/        injected script: focus, press, scroll
```

`mobile/modules/pocketdeck-pad/`

- `rust/pd-input/`: vendored, verbatim. `rust/pad-core/`: wheel, form, dial geometry, panel widths, JSON, JNI.
- `android/`: Expo module, window tap, frame pump, overlay view, haptics, page script runner.
- `dial-theme.ts`: the wheel's roles as TypeScript sends them; `DialTheme.java` reads them.
- `index.ts`: typed API; `null` when the native module is absent (iOS, web).

## Core protocol (JSON strings, one call = one reply)

Request:

```ts
type CoreRequest =
  | { type: 'input'; event: RawEvent; t: number } // t: uptime ms
  | { type: 'tick'; t: number }
  | {
      type: 'touch'
      action: 'open' | 'close' | 'turn' | 'validate' | 'dismiss'
      side: Side
      steps?: number
      t: number
    }
  | { type: 'viewport'; width: number; height: number } // dp
  | { type: 'context'; context: PadContext }
  | { type: 'summon'; wheel: SummonedWheel | null } // null closes the summoned wheel
  | { type: 'arrange'; arrangements: Arrangements } // once, when the stored arrangement is read
  | { type: 'reset' } // pad lost, app backgrounded: neutral, wheel closed
type RawEvent =
  | { button: string; pressed: boolean }
  | { stick: Side; x: number; y: number }
  | { trigger: Side; value: number }
type Side = 'left' | 'right'
```

Reply:

```ts
type CoreReply = {
  redraw: boolean
  dial: Dial | null // Pocketdeck's `Dial` JSON, unchanged; read by Dial.java
  wheelOpen: boolean
  nextDeadline: number | null // send a tick at this time
  effects: ('tick' | 'pulse')[]
  intents: PadIntent[] // forwarded to TypeScript
  error?: string // the request was rejected; logged by Kotlin
}
```

Context, sent by TypeScript when it changes:

```ts
type PadContext = {
  go: WheelItem[]
  do: WheelItem[]
  launch: LaunchData | null
  inTui: boolean
  hasTextTarget: boolean
  requestFocused: boolean
  panels: { left: PanelState; right: PanelState | null; focused: Side | null } // right null: no right panel here
  reduceMotion: boolean
  recording?: boolean // dictation is recording: Start stops it
  locale?: 'en' | 'fr' // the core's own labels; English when absent
}
type PanelState = { open: boolean; width: number }
type WheelItem = {
  id: string
  label: string
  kind: 'menu' | 'shortcut' | 'panel' | 'session'
  badge?: number
  preview?: Preview
  quick?: { face: 'A' | 'B' | 'X'; label: string }[]
  opens?: 'launch' // validating opens the Launch agent form
  exclusive?: boolean // needs the screen: closes a held wheel (DIAL-33)
  transient?: boolean // comes and goes (a session): follows the entry before it, left out of an edit
}
type Preview = {
  mark?: '' | 'dot' | 'brand' | 'icon'
  glyph?: string
  tone?: Tone
  lead?: string
  detail?: string
  mono?: boolean
}
type Tone = 'neutral' | 'busy' | 'attention' | 'error' | 'ok'
type LaunchData = {
  hosts: { host: string; agents: string[] }[]
  workspaces: { host: string; id: string; name: string; project: string; branch: string | null }[]
  here: { host: string; workspace: string; agent: string } | null
}
```

A summoned wheel is opened by TypeScript through `summon(wheel: SummonedWheel | null)`:

```ts
type SummonedWheel = {
  kind: 'decision' | 'tui'
  side: Side
  title: string
  note: string
  items: WheelItem[]
  danger?: string // a destructive command: replaces the banner's label
}
```

TypeScript learns that a summoned wheel closed from `onPadWheel`. `panel.focus` carries the direction of one step
along left ⇄ main ⇄ right, not a destination.

Intents (`type` is the discriminator):

```ts
type PadIntent =
  | { type: 'wheel.run'; id: string }
  | { type: 'wheel.quick'; id: string; face: 'A' | 'B' | 'X' }
  | { type: 'wheel.launch'; host: string; workspace: string; agent: string | null }
  | { type: 'nav.move'; dir: 'up' | 'down' | 'left' | 'right' }
  | { type: 'nav.back' }
  | { type: 'act.primary' }
  | { type: 'act.secondary' }
  | { type: 'act.dismiss' }
  | { type: 'item.prev' }
  | { type: 'item.next' }
  | { type: 'scroll'; dir: 'up' | 'down'; pull: number }
  | { type: 'scroll.stop'; dir: 'up' | 'down' }
  | { type: 'panel.focus'; side: Side }
  | { type: 'panel.toggle'; side: Side | 'both' }
  | { type: 'panel.width'; side: Side; width: number } // already clamped by the core
  | { type: 'keys.toggle' }
  | { type: 'dictation.toggle' }
  | { type: 'mic.stop' }
  | { type: 'jump.prev' }
  | { type: 'jump.next' }
  | { type: 'jump.end' }
  | { type: 'request.arm'; decision: 'deny' | 'allowOnce' }
  | { type: 'agent.stop.arm' }
  | { type: 'focusMode.toggle' }
  | { type: 'tui.keys'; side: Side }
  | { type: 'tui.esc' }
  | { type: 'tui.enter' }
  | { type: 'wheel.arranged'; arrangements: Arrangements } // keep it
  | { type: 'wheel.edit'; status: WheelEditStatus } // for the hint strip, when it changes
type Arrangement = { order: string[]; pinned: string[]; hidden: string[] } // entry ids
type Arrangements = {
  go: Arrangement
  do: Arrangement
  keysLeft: Arrangement
  keysRight: Arrangement
}
type WheelEditStatus = {
  wheel: 'editable' | 'editing' | null
  pinned: boolean
  undo: string | null // the entry just hidden, while Y + X brings it back
  hideRefused: boolean
}
```

Intents of `pd-input` with no meaning here (strips, hunks, staging, split keys) are dropped in
`pad-core`, never forwarded.

## Arranging a wheel

Y + X on GO, DO or a terminal key wheel edits it: ↑ / ↓ move the entry, A pins it, X hides it, B, the same-side trigger
or Y + X end. Nothing runs meanwhile. The decision wheel is never edited.

- **The core owns the arrangement.** TypeScript loads it once (`arrange`) and stores each `wheel.arranged`; it never
  sends one back, so a slow write cannot undo a move. The one exception is the Quick menu's "Show hidden",
  which empties every `hidden` list and sends `arrange` again.
- `wheels/wheel-arrangement-store.ts` keeps the stored copy. The pad starts after it is read. If the read fails, the
  pad starts unarranged and nothing is written until a later read succeeds: that run's edits are not kept.
- Entries are named by id, so an id is never reused or renamed: an entry not on screen keeps its place, and an unknown
  one follows its default neighbour. That is how a new Orca Lite entry shows up in an arranged wheel.
- `transient` entries (sessions) are not arranged. At least two entries stay; a screen whose every entry was hidden
  elsewhere shows them all.
- The core writes the edit buttons on the wheel's own card: an open wheel covers the hint strip.
- A hidden entry can be brought back for 5 s with Y + X, also after the wheel closed.
- The user's own terminal keys are Orca's (`orca-port/pad-custom-keys.ts`), edited in Orca's settings. The first 12
  visible ones follow the right key wheel's defaults as `tui-key:custom:<key id>`. A wheel sends the bytes it was
  summoned with.

## Notices

`notices/notice-journal.ts` turns snapshots of the computers into notices: a session that needs you, finished or
failed, a computer lost or back. `notice-store.ts` holds the journal, in memory only; the left panel's Recent tab
lists it.

- One feed, `use-notice-feed.ts`, mounted with the pad's controls. No pad, no observation: on attach it forgets what
  it had seen, so what changed meanwhile is neither listed nor announced.
- In the background nothing is announced and no drop is believed, nor for 10 s after the return (the OS cuts sockets).
  The most urgent notice made meanwhile is announced on return.
- The hint strip shows one announcement. The user's own results, an armed action and a wheel edit come first; it waits.

A destructive command (`wheels/request-risk.ts`, `command-risk.ts`) is marked on the decision wheel and on the armed
line. It is a warning read from the request's text, never a gate, and text the host cut short can hide one.

## Language

The pad speaks French when Orca's UI is French, English otherwise; `orca-port/pad-locale.ts` is the only place that asks.
Its words live in `wheels/wheel-copy*.ts` and `panels/pad-copy*.ts`, the French table typed by the English one. A
component takes `useWheelCopy()` / `usePadCopy()` and passes the table down: the React Compiler may keep the result of a
bare `wheelCopy()` across a language change. The core gets `locale` in the context. Ids and terminal bytes never change.

## Wheel look

The wheel follows Orca's light and dark tokens. `orca-port/pad-dial-theme.ts` is the only place a token becomes a wheel
role; `PadActivityProvider` sends the result through `setTheme` before the pad starts and on every scheme change.

- Native holds no colour: `DialTheme` rejects a theme with any role missing or unreadable and keeps the previous one,
  and `Dial` draws nothing until it has one. Text sizes are capped to the boxes the core sizes.
- To change the look, change the mapping. A new role also goes in `dial-theme.ts`, `DialTheme.java` and `Dial.java`.
- `pad-dial-theme.test.ts` holds both schemes to 4.5:1 for text and 3:1 for marks, so an upstream token change that
  would make the wheel unreadable fails CI.

## Page script

The pad module finds the shown Orca page's WebView in the window and runs scripts in it with
`evaluateJavascript`; Orca's own module is not modified. The script uses only generic DOM (roles, tab order,
`aria-*`, geometry, scrollable ancestors), never Orca class names or test ids. xterm's
own class is the one exception: it names the library, and finds the terminal.

- **A shown terminal has the pad** unless a dialog, the pad's cursor or a visible text field took it. What a
  touch last focused does not count. B gives the pad back to the terminal.
- **Back is Android's Back** (`pressBack`), never `router.back()`: a page steps back inside itself first.
- **The soft keyboard is asked of Android** (`setKeyboard`): the page takes focus back when it is blurred.
- **Old WebViews.** `page-url-compat.ts` repairs `new URL(path, 'orca-page://…')`, which Chrome 109 (Retroid)
  refuses; without it Orca's page drops every request to show a tab.

## The session on screen

On a wide screen the host's page opens sessions _inside itself_, and the native route stays `/h/<host>`. Orca
already records that session to mute its notifications; `orca-port/session-route.ts` observes the record. On any
other route the pathname names the session, decoded, so its workspace id holds slashes.

## The docked page

`orca-port/docked-page.tsx` mounts a second Orca shell beside the session, with its own history. It reads one
Expo Router internal, `expo-router/build/global-state/routingQueueContext`: check it on every Expo upgrade.
`DOCK_MODE = 'full'` pushes the page over the session instead, without that import being exercised.

## Android focus

- Android swallows the first D-pad press after a touch; `Input.java` recovers it.
- `NativeControls.kt` picks targets on native screens: only visible, clickable views, never scroll containers.

## Upstream edits

| File                                                                      | Why                                                |
| ------------------------------------------------------------------------- | -------------------------------------------------- |
| `mobile/app.config.js`                                                    | App name and package; drops Orca's Firebase file   |
| `mobile/app/_layout.tsx`                                                  | One import: mounts the pad layer in the safe area  |
| `mobile/src/notifications/delivery-policy/notification-viewing-policy.ts` | Lets the pad observe the session a host page shows |
| `mobile/src/app-update/app-update-runtime.ts`                             | Stops offering Orca's own APK as this app's update |
