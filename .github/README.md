# Orcapad Lite

[Orca](https://github.com/stablyai/orca)'s Android app, driven by a gamepad. Push a stick to open a wheel, pull a trigger to choose: jump between sessions, answer your agents and start new ones without touching the screen.

It is a thin layer on top of Orca's own app, made for Android handhelds, and it works with the official Orca desktop app. With no gamepad connected, it looks and behaves like Orca.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="readme/wheel-go-dark.png"><img src="readme/wheel-go-light.png" alt="The GO wheel open on Needs you, with one session waiting for an answer" width="800"></picture>
</p>

## The wheels

They use Orca's own colours, type and corners, and follow its light and dark themes.

|                                                                                                                            |                                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **GO** · left stick<br>Where to go: what needs you, sessions, workspaces, settings.                                        | <picture><source media="(prefers-color-scheme: dark)" srcset="readme/wheel-go-dark.png"><img src="readme/wheel-go-light.png" alt="The GO wheel" width="440"></picture>                                                           |
| **DO** · right stick<br>What to do here: launch or stop an agent, open its files, source control or history.               | <picture><source media="(prefers-color-scheme: dark)" srcset="readme/wheel-do-dark.png"><img src="readme/wheel-do-light.png" alt="The DO wheel open on Launch agent" width="440"></picture>                                      |
| **Launch agent**<br>Agent, project and options, one ring at a time.                                                        | <picture><source media="(prefers-color-scheme: dark)" srcset="readme/wheel-launch-dark.png"><img src="readme/wheel-launch-light.png" alt="The Launch agent form as nested rings" width="440"></picture>                          |
| **Decision** · X on a request<br>Shows exactly what the agent wants to run. Choosing only prepares the answer; A sends it. | <picture><source media="(prefers-color-scheme: dark)" srcset="readme/wheel-decision-dark.png"><img src="readme/wheel-decision-light.png" alt="The decision wheel for a Bash command, with Allow and Deny" width="440"></picture> |

In a terminal, X opens a fifth wheel with the keys a gamepad lacks, such as Tab and Clear. Your own keys from Orca's Terminal settings → Key row are in it too, up to 12.

### Make them yours

With GO, DO or a key wheel open, press Y + X to edit it. ↑ and ↓ move the entry, A pins it, X hides it and B finishes. Y + X again, within a few seconds, brings back what you just hid. To bring back everything, choose **Show hidden** in the Menu panel.

## Notices

While the app is open, the strip at the bottom tells you when an agent finishes, fails or needs you, and when a computer goes offline or comes back. The **Recent** tab of the left panel keeps the latest ones until you close the app.

## Controls

| Input                    | What it does                                                            |
| ------------------------ | ----------------------------------------------------------------------- |
| Left / right stick, held | Open GO / DO. Rotate to turn, let go to close.                          |
| L2 / R2 in a wheel       | The trigger away from the wheel chooses; the one on its side goes back. |
| D-pad, A                 | Move and select                                                         |
| B                        | Leave a dialog, a mode or a side panel                                  |
| L1 / R1                  | Previous / next tab                                                     |
| L2 / R2                  | Scroll                                                                  |
| X                        | Decisions on a request, key wheel in a terminal                         |
| Y + X in a wheel         | Edit the wheel; again to undo a hide                                    |
| Start                    | Show or hide the keyboard                                               |
| Select                   | Focus mode: hide the panels and hints                                   |
| Y + B                    | Back                                                                    |
| Y + L1 / R1              | Move to the left / right panel; hold to open or close it                |
| Y + ← / →                | Resize the focused panel                                                |
| Y + ↓                    | Jump to the end                                                         |
| Y + L2 / R2              | Deny / allow a request (A confirms); Esc / Enter in a terminal          |
| Y + Select, held         | Stop the agent (A confirms)                                             |

The strip at the bottom of the screen shows what works right now. You can also open a wheel by swiping in from the screen's edge.

## Install

There is no release to download yet: build it from source. You need Node.js 24, pnpm, JDK 17 or later, the Android SDK and NDK, Rust with the `aarch64-linux-android` target, and `cargo-ndk`.

```sh
pnpm install
cd mobile
pnpm install
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

It installs beside Orca as **Orcapad Lite**. Then, in Orca on your computer, open Settings → Mobile and scan the code.

## Good to know

- This is a test version. It has been tried on one device, a Retroid Pocket Flip 2 (Android 13).
- The pad's own labels are in English and French, following Orca's language. Any other language shows English.
- The decision wheel warns about commands that look destructive, such as `rm` or a force push. It is a reminder, not a guarantee: long commands reach the pad cut short, and no list is complete. Read the command before you allow it.
- Orca's push notifications are not set up for this app.
- Dictation cannot be started from the pad.

## How it stays up to date

Nearly everything lives in two folders, `mobile/src/pad` and `mobile/modules/pocketdeck-pad`, and only four of Orca's own files are changed. A script re-applies the layer on each new Orca Android release and reports what broke. The design and its rules are in [ARCHITECTURE.md](../mobile/src/pad/ARCHITECTURE.md).

## Credits

[Orca](https://github.com/stablyai/orca) is made by its contributors and released under the [MIT licence](../LICENSE); its own README is [here](../README.md). The wheels come from PocketDeck. Orcapad Lite is an independent project, not an official Orca app.
