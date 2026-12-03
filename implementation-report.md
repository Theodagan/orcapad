# Controller recovery r7c2 — implementation report

## Run header

- Report path: `implementation-report.md` (the plan-named `docs/` directory is Git-ignored, so no ignored plan/bundle file was force-added).

- Plan: ephemeral attachment `controller-recovery-visible-sp-2026-12-03-approved.md`, stored outside the Git index at `/tmp/controller-recovery-visible-sp-2026-12-03-approved.md`.
- Plan SHA-256: `a5d187f41c470cc2f86c175ddf8c38bdd2bcab13d22e8b2141ccaa8111e5ad2f` (verified with `sha256sum`).
- Ingestion: Mode C attachment; the approved source was not copied into the repository or committed.
- Repository/root: `https://github.com/Theodagan/orcapad.git`, `/workspace/orcapad`.
- Run settings: `mode: new-branch`; work branch `controller-recovery-r7c2`; PR target `main`.
- Starting branch/commit: `main`, `09c5e48dfbef2fe5f640cb3a08465645ee7f45a3`.
- `origin/main` at preflight: `09c5e48dfbef2fe5f640cb3a08465645ee7f45a3`.
- Starting `git status --porcelain`: empty; starting branch was clean.
- Base verification: `git rev-parse --verify main` resolved to the required baseline; the work branch did not exist locally or remotely.
- Implementation branch/remote: `controller-recovery-r7c2` / `origin`.
- Started: 2026-12-03T13:44:02Z (attachment and machine creation); finished: 2026-12-03T14:05:56Z.
- Steering: root `AGENTS.md` loaded. Its referenced `docs/STYLEGUIDE.md` is absent, so existing mobile theme tokens govern UI work. No `docs/steering/` files exist.
- Dispatch validation: T1–T5 each contain Files, Change, Depends on and Done when. The dependency graph is the acyclic chain T1 → T2 and T1 → T3 → T4 → T5.

## Task table

| Card | Title                                                         | Status            | Commit                     | Check command                                                                                                                                                                  | Check result                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------- | ----------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1   | Pin the regression and effective reference                    | done              | `51099a5429`               | Built-page Chromium reproduction at 844×390, 640×280 and 390×844, with and without the controller grant                                                                        | A granted session mounted 45 keyboard buttons at every size. Removing only the grant produced zero keyboard nodes and no controller claim. The reference comparison contract is frozen without exact external parity.                         |
| T2   | Repair keyboard visibility while preserving the chosen layout | already-satisfied | `3646aad0ca`               | `ACTIONS=1 node /tmp/orca-controller-repro.mjs` plus the three viewport reproductions                                                                                          | The fresh granted baseline already opens, types `az`, replaces via macro, deletes, dismisses and reopens in the original field. No faulty keyboard hunk was reproduced, so no keyboard source changed. Native/physical checks remain pending. |
| T3   | Encode reference opening and dismissal modes                  | done              | `63b2161e25`               | `timeout 900 pnpm --dir mobile test src/gamepad/wheel/wheel-state.test.ts --maxWorkers=2`                                                                                      | Exit 0; 40 tests passed for held release, persistent centre retention, one-level submenu back, disconnect and no-action transitions.                                                                                                          |
| T4   | Make dial motion authoritative and continuous                 | done              | `b39f179a1c`, `c2a6e3ee89` | `timeout 900 pnpm --dir mobile test src/gamepad/wheel/wheel-state.test.ts src/gamepad/wheel/wheel-dial.test.ts src/gamepad/wheel/use-wheel-controller.test.tsx --maxWorkers=2` | Exit 0; 86 tests passed. Fractional reversal, multi-step motion, neutral/reset, short bounds, long wraps and touch drag use authoritative dial state, not index inference. Exact external tuning remains unverified.                          |
| T5   | Render and operate the reference wheel composition            | blocked           | `c0451f65a0`               | `timeout 900 pnpm --dir mobile test src/gamepad/wheel/WheelOverlay.test.tsx --maxWorkers=2`; final-bundle Chromium captures                                                    | 16 existing overlay tests pass. Real page evidence demonstrates GO, session DO and a Pages child with one-level Back without action execution. Matched authorized-reference and native-emulator evidence is unavailable.                      |

## T1 evidence

### Keyboard mechanism and bundle generation

The real baseline mobile-web bundle was built directly with:

```sh
node config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs
```

Result: exit 0; build ID `a1198a033f096229830602e49bf030e9332d27558dc7b45e5147dbc118aade63`, 19 routes, 89 chunks and 214 assets. A temporary Chromium harness outside the Git index served those exact assets with Brotli content encoding and supplied the real bridge `init`, `controllerDevices` and `controllerSample` frames. It rewrote to `/h/test`, rendered the real `Search` textbox, and focused it before sending Start.

With `controller` in `grants.native`, the page emitted `controller-claim`; Start mounted `[data-controller-keys]` with 45 buttons. Mounted root rectangles were 844×390, 640×280 and 390×844 at the matching viewport. Both AZERTY halves, macros above the key rows, bottom anchoring and the original center UI were visible in captures. The same route, focused target and Start samples with only the controller grant removed mounted zero keyboard nodes and zero key buttons. This is an evidence-backed availability mechanism: without the optional route grant the page runtime is intentionally inert. It is not evidence for weakening the grant check.

`d8f3f257bf2` introduced the keyboard and page composition and added `controller` plus `native.controller.immersive` to every route's optional grants. Its parent has no working split-keyboard snapshot, so no revert was made. No keyboard source hunk has been shown faulty by this reproduction.

Limit: this is the actual built served page with a protocol-level connected session in Chromium, not an Orca native emulator or physical controller. Native WebView generation, physical Start timing and installed-bundle freshness remain acceptance evidence to collect separately.

### Frozen reference comparison contract

The available authority is the approved plan and current implementation. `out/controller-validation/ux-rules.md`, `maquette-interaction.js`, `maquette-wheel-plus.js` and `maquette-quick.js` are absent from the checkout and Git history. No denied external styling request was retried.

The frozen, implementable comparison points are: edge-anchored ring and stable keyed slots; a fixed selector and hub; continuous cumulative/fractional position independent of selected identity; short-list bounds and long-list loops; held versus persistent lifecycle; one-level submenu back with a dimmed parent and marked opener; real Orca readouts and theme tokens; non-activating drags and firm confirmation; and reduced motion with unchanged semantics. Exact Pocketdeck sweep constants, extension precedence and visual parity cannot be established from the missing cache and must not be inferred from the fixed 36° approximation.

## T2 evaluation

T2 is `already-satisfied`, not a claim that every native acceptance item passed. The smallest Git-guided correction is no correction: the exact baseline source and generated bundle pass the reproduced safe-search flow when the route receives its declared optional controller grant. The no-grant absence is intentional capability gating and must not be repaired by displaying a disconnected keyboard. No mirror, stretched keys, or layout rewrite was introduced.

## T3 implementation

`WheelState` keeps the existing absent-mode shape for stick-held wheels and adds `mode: 'persistent'` only for touch summons. `summon`, centre, back, descend, ascend and disconnect stay in `reduceWheel`; no dispatcher or action binding was added to those transitions. Controller orchestration remains with T4 because staging the pre-existing 362-line controller trips the repository's 300-line rule; T4 owns that file plus `dial-steering.ts` and can extract motion orchestration rather than suppressing the rule. `ControllerChrome.tsx` needed no T3 change because its existing `onOpenChange` ownership callback already captures either opening mode; the visible summon control belongs to T5.

## T4 implementation

`createDialSweep` now owns cumulative fractional detents, angle wrapping, arming, a smoothstep deflection curve, short-list clamps and long-list history. `dial-steering.ts` routes stick, D-pad, touch pick and persistent summon through that model and retains absolute state-machine arming while a submenu has no lock. `use-wheel-controller.ts` supplies the actual position to the view store and routes centre/Back through the guarded lifecycle. The view store no longer computes turns from index changes. Existing controller invariants were updated only where continuous publishing, count-based detents and bounded short lists intentionally changed expectations.

The controller was kept under the repository 300-line rule by moving small steering/menu-motion helpers into `dial-steering.ts`; targeted `oxlint` on all T4 implementation files passed with zero warnings/errors after the final refactor.

## T4 touch integration correction

A follow-up T4 correction exposes fractional `drag(delta)` on the same sweep and a pure `canOpen(wheel)` query for T5. `timeout 900 pnpm --dir mobile test src/gamepad/wheel/wheel-dial.test.ts src/gamepad/wheel/use-wheel-controller.test.tsx --maxWorkers=2` passed 46 tests; targeted lint again passed with zero warnings/errors.

## T5 implementation and rendered evidence

`RotaryWheel.tsx` now uses stable segment IDs under one shared fractional rotation, with an edge-anchored ring, fixed selector, inward readable hub, real labels, unavailable/opened/selected treatments and reduced-motion handling. Touch drags call fractional `drag`; a completed drag suppresses accidental slot activation. `WheelOverlay.tsx` adds closed-state GO/DO touch summons only for presets that exist, reuses the dial for a dimmed parent and child, retains real preview cards and guarded trigger controls, and uses existing locale keys. `wheel-card.tsx` needed no change.

Rendered checks used the actual built page at 844×390 with the controller-granted bridge session, not a static prototype. Touch GO mounted the ring and hub; a drag did not navigate or execute; Pages opened a child composition with two hubs and Back returned to one; Cancel closed it. A session-route touch DO mounted on the right. No agent decision, message, launch, workspace creation or destructive operation was invoked. Captures were refreshed against build `6aba5113136580ccd5b43fccb537d9b62b0cef56efded61368ae51374398b459`. They are not matched-reference evidence and do not establish physical-input reliability.

The final combined targeted run was:

```sh
timeout 900 pnpm --dir mobile test src/gamepad/wheel/wheel-state.test.ts src/gamepad/wheel/wheel-dial.test.ts src/gamepad/wheel/use-wheel-controller.test.tsx src/gamepad/wheel/WheelOverlay.test.tsx --maxWorkers=2
```

Exit 0: 4 files, 102 tests passed. The overlay mock emits existing React `act(...)` warnings but exits successfully.

## Integration checks and build evidence

- `timeout 900 pnpm check:changed --base=5c6e4e02aa9`: failed after 2m58s. This historical range contains 428 tracked changed files rather than only this implementation and ran 55 checks. It produced SIGKILL/esbuild failures, missing-doc and localization failures; the localization issue was fixed. It was not used as evidence of this branch's isolated correctness.
- `timeout 900 pnpm check:changed --base=09c5e48dfbef2fe5f640cb3a08465645ee7f45a3` (first run): 17 checks passed, 2 failed (`main-blocking-api-ratchet`, missing new mobile locale keys).
- Localization remediation reused existing keys. Direct `node config/scripts/localization/catalog-validation/verify-mobile-localization.mjs` passed (7,799 references) and the coverage command passed with 156 allowlisted candidates. No locale catalog was edited.
- Exact-baseline gate rerun: 18 of 19 checks passed, including format, oxlint, changed-code quality, unit tests, import boundaries and both localization checks. Only `main-blocking-api-ratchet` failed with `Error: The service was stopped` from esbuild.
- `node config/scripts/static-analysis/ratchets/runtime-lifecycle/check-main-blocking-api-ratchet.mjs`: same standalone esbuild failure. `ESBUILD_WORKER_THREADS=0` did not change it. This check scans unchanged desktop sources; no out-of-scope source was edited to work around it.
- Final `timeout 900 node config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs`: exit 0; build ID `6aba5113136580ccd5b43fccb537d9b62b0cef56efded61368ae51374398b459`, 19 routes, 89 chunks, 214 assets.
- Final `node config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs`: exit 1. The packaged-bundle phase printed OK for the same build ID and assets, then the mobile-web verifier printed `The service was stopped`.
- `timeout 900 pnpm --dir mobile apk:android --abi arm64-v8a`: exit 1 before prebuild because no Android SDK was found. Java, `adb` and a native Orca emulator are also unavailable, so no APK or native-emulator claim is made.

## Deviations

- Exact Pocketdeck sweep constants could not be read. T4 uses the existing 0.6 arming threshold and a smoothstep curve to full deflection instead of claiming reference-identical tuning. This is a reference-evidence limitation, not exact visual/motion parity.

- T3 controller wiring is deferred to T4 after the commit hook enforced the existing controller's 300-line cap. T3's required pure state-machine invariants pass; no lint suppression or empty controller edit was used.
- The implementation report is at the repository root instead of the plan-named ignored `docs/` bundle directory. The approved plan remains ephemeral and no ignored file was force-added.

## Blockers

- Exact reference tuning/styling evidence is unavailable because the named cached files are absent. External styling access remains denied by the plan.
- This Linux machine has no Java, Android SDK/`adb`, or native Orca emulator. Connected native-emulator and physical-input acceptance cannot be claimed from the Chromium page harness.
- T3 controller regression run `timeout 900 pnpm --dir mobile test src/gamepad/wheel/use-wheel-controller.test.tsx --maxWorkers=2`: exit 1; 27 passed, 6 failed. T3 repaired the four baseline lifecycle failures (held centre, B dismissal, publish-on-close and submenu back); the remaining failures are dial/menu steering behavior assigned to T4, plus one asynchronous menu case to recheck after T4.
- Baseline targeted run `timeout 900 pnpm --dir mobile test src/gamepad/wheel/wheel-state.test.ts src/gamepad/wheel/wheel-dial.test.ts src/gamepad/wheel/use-wheel-controller.test.tsx --maxWorkers=2`: exit 1; 71 passed, 10 failed, all in `use-wheel-controller.test.tsx`. The failures reflect the current fixed-detent/short-list behavior and must be accounted for during T3/T4 rather than hidden.

## Checks run

- `sha256sum /tmp/controller-recovery-visible-sp-2026-12-03-approved.md` — exit 0; exact required hash.
- Repository preflight fetch/rev-parse/status/branch-collision commands — exit 0; values recorded above.
- `pnpm install --frozen-lockfile --store-dir node_modules/.pnpm-store` — exit 0.
- Baseline targeted wheel tests (command in Blockers) — exit 1; 71 passed, 10 failed.
- `timeout 900 pnpm build:mobile-web` — initial exit 1, `The service was stopped`.
- `timeout 900 node config/scripts/build/mobile-web-app/build-mobile-web-app-bundle.mjs` — exit 0; build recorded above.
- `node config/scripts/build/mobile-web-app/verify-mobile-web-app-bundle.mjs` — packaged-bundle check printed OK for the same build ID, then the mobile-web verifier printed `The service is no longer running: write EPIPE`; a later unmasked final verification is still required.
- Temporary Chromium reproduction `node /tmp/orca-controller-repro.mjs` at three viewports — exit 0 at each; results above.
- `GRANT=0 node /tmp/orca-controller-repro.mjs` — exit 0; no keyboard without the grant.
- `ACTIONS=1 node /tmp/orca-controller-repro.mjs` — exit 0; touch `a`, `z` produced `az`; Select all + `@` produced `@`; Delete word produced an empty original field; Start dismissal/reopening produced 0 then 1 keyboard root. This was run after T1 evidence capture and is recorded for T2 evaluation.

## Pull request

https://github.com/Theodagan/orcapad/pull/6 — target `main`, head `controller-recovery-r7c2`. No merge was performed.

## Finding IDs

No review finding identifiers were supplied. Plan reference IDs DIAL-0/10/13/17/18/21 are comparison-contract references, not findings and not claims of resolution.
