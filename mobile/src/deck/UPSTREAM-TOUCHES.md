# Upstream touches

Baseline: upstream `c82839fb7b6` merged with the fork's pad plumbing (decided 2026-11-09).

Everything new lives in `mobile/src/deck/` and `mobile/app/deck/`. Any edit outside those two
folders gets **one appended line** here, in this format:

```
path — reason — task
```

Append only. Never reorder, rewrap or rewrite an existing line: parallel deck branches edit this
file in the same commit as their touch, and appended lines merge without conflict.

mobile/package.json — `deck:upstream-check` script entry for the PRD §5.3 merge checklist — T3
mobile/src/storage/preferences.ts — stored `interface` preference for the deck entry switch — T5
mobile/app/index.tsx — entry redirects to the deck when the interface preference says so — T7
mobile/src/settings/mobile-settings-menu-items.ts — the Interface row that switches shells — T7
mobile/src/settings/settings-menu-screen.tsx — re-renders the menu when the Interface row switches — T7
mobile/src/storage/interface-preference.ts — in-memory interface switch for the entry route and Settings, neither of which may import the deck (DECK-R40) — T8
mobile/src/app-update/fork-release-update-source.ts — the fork APK channel; Orca screens ask it too, and Orca may not import the deck (DECK-R40) — T22
mobile/src/app-update/app-update-channel.ts — picks the fork channel on Android (DECK-R47) — T22
mobile/src/app-update/app-update-runtime.ts — Android update checks now read the fork releases — T22
.github/workflows/mobile-android-release.yml — the fork release key is required and the tag prefix is the fork's (DECK-R45/R46) — T15, T16
mobile/scripts/prepare-android-release.mjs — the fork's tag prefix in the version resolution — T16
mobile/src/mobile-release/prepare-android-release-script.test.ts — expects the fork's tag prefix — T16
mobile/src/gamepad/controller-provider.tsx — the deck reads live samples for chords Orca's resolver table cannot express (Y modifier, D2) — T26
mobile/package.json, mobile/pnpm-lock.yaml — `expo-intent-launcher` for the in-app APK install (D6) — T18
mobile/app.json — declares REQUEST_INSTALL_PACKAGES for the in-app APK install (D6) — T18
mobile/src/gamepad/gamepad-boundary.test.ts — the deck resolves its own Y chord table, so deck/controller joins controller-input as a place raw controls are named — T26
mobile/src/gamepad/ControllerShell.tsx — on `/deck` routes the shell stops resolving intents and stops mounting Orca's back binding, native-focus fallback, hint strip and wheel overlay, so the deck's dispatcher is the only reader (names the route prefix, never imports the deck) — T26
mobile/src/gamepad/** *.test.ts(x) — the pad tests moved onto the current intent, binding and renderer types, which is what the red tests-typecheck gate was reporting (64 errors, 23 files); no baseline entry was added — run 4 item 1
mobile/src/gamepad/evidence/wheel-product-default-gate.ts — `unapprovedProductDefaults` takes records read from disk, which are unknown until they validate, so its decision parameter is `readonly unknown[]` — run 4 item 1
mobile/src/i18n/locales/en.json, mobile/src/i18n/en-runtime-required.json — localized deck destination, session, workspace, approval and dictation strings — T49–T69
docs/deck-handoff/runlog.md, docs/deck-handoff/implementation-report.md — Run 5 execution evidence required by the automation contract — T49–T64
mobile/package.json, mobile/pnpm-lock.yaml — SDK-pinned `expo-battery` for Overview's device battery tile — T53
src/main/runtime/rpc/server/runtime-rpc-mobile-method-routing.ts — expose the owner-approved read-only `workspacePorts.scan`, `workspacePorts.scanHost` and `stats.summary` routes to mobile — T54
mobile/**, .github/workflows/mobile-android-release.yml, config/mobile-localization-coverage-allowlist.json — sync to upstream `97fbb71adfe2` (Expo 58 / RN 0.88): kept the fork identity in app.json and package.json, the fork APK release pipeline, the fork update channel on upstream's Play/retired-tag exports, the Interface row in the grouped settings menu, and the ControllerShell wrapper around upstream's new screens; ported deck/gamepad imports to upstream's moved modules; the allowlist keeps upstream's ratchet plus the pad's reviewed exclusions — T1
mobile/src/mobile-web-shell/bridge/**, mobile/src/mobile-web-shell/host-bridge/**, mobile/src/mobile-web-shell/page-document/**, mobile/src/mobile-web-shell/MobileWebShellScreen.tsx, mobile/src/mobile-web-shell/routing/page-route-refusal.ts, mobile/web-entry (pending T2), config/scripts/build/mobile-web-app/mobile-web-page-routes.mjs — the pad channel over the bridge (T1 of the maquette wheel port): the page claims `controller` and the shell streams paced samples plus the device set to the claim; route manifests advertise the grant as optional; the envelope's field schemas and readers and the host's exchange lanes were split into their own files for the line caps — T1
mobile/src/gamepad/controller-input/{controller-policy,page-controller-runtime}.ts, mobile/src/gamepad/controller-input/controller-reader.ts, mobile/src/gamepad/controller-input/{multicast-controller-reader,held-input-repeat,native-controller-reader,controller-runtime}.ts, mobile/src/mobile-web-shell/page-document/use-shell-controller-stream.ts, mobile/web-entry/index.tsx — the controller layer runs inside the page (T2 of the maquette wheel port): the reader gained an optional device channel so the page's resolver takes its dead zones from the hardware the shell forwards, and the page claims the pad channel from `web-entry`; the policy math moved out of `controller-runtime` so the page can rebuild it without the native module — T2
mobile/src/gamepad/wheel/{wheel-items,wheel-layouts,wheel-dial,dial-steering,wheel-describe,wheel-menu-loading,wheel-card,describe-item}.ts(x), mobile/src/gamepad/wheel/WheelOverlay.tsx, mobile/src/gamepad/wheel/{use-wheel-controller,wheel-state}.ts — the dial, the item registry, the card and the edit/special/morph mechanics of the maquette wheel port (T3–T9): presets are now the trial record around one catalog, the ring turns on the D-pad and on touch, and the controller hook was split so it stays under the line cap — T3–T9
mobile/src/gamepad/bindings/{use-focus-mode-action,go-wheel-actions,session-wheel-actions}.ts, mobile/src/gamepad/controller-provider.tsx, mobile/src/session/MobileSessionSurface.tsx, mobile/src/gamepad/ControllerShell.tsx — focus mode becomes the shell's one registration for every screen, so the session stops owning it and View ▸ gathers it from the registry — T10
mobile/src/onboarding/MobileOnboardingPage.tsx, mobile/src/onboarding/mobile-onboarding-styles.ts — the onboarding pages scroll under the carousel so the footer is reachable in landscape — T13
