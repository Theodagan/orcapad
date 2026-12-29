<p align="center">
  <img src="readme/icon.png" alt="Orcapad icon" width="128">
</p>

<h1 align="center">Orcapad</h1>

<p align="center">
  <b>Your coding agents, on a gamepad.</b><br>
  <a href="https://github.com/stablyai/orca">Orca</a>’s Android app, made for handhelds.
</p>

<p align="center">
  <a href="#get-it"><img src="readme/get.png" alt="Get Orcapad" width="96"></a><br>
  <sub>Free · Open source</sub>
</p>

<div align="center">

|   VERSION    |    PRICE    |         WORKS WITH         |      LANGUAGES      |   SIZE    |
| :----------: | :---------: | :------------------------: | :-----------------: | :-------: |
|  **0.0.85**  |  **Free**   |       **Android 7+**       | **English, French** | **50 MB** |
| Test version | MIT licence | 64-bit ARM, with a gamepad |    Follows Orca     |    APK    |

</div>

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="readme/hero-dark.png"><img src="readme/hero-light.png" alt="A handheld with its left stick pushed: the GO wheel is open on Needs you" width="100%"></picture>
</p>

## About

Your agents don’t need a keyboard. They need a yes, a no, or somewhere to go next.

Orcapad puts Orca under your thumbs. Push a stick to open a wheel, turn to what you want, pull a trigger. Jump between sessions, answer a request, start a new agent, all without touching the screen.

It works with the official Orca app on your computer. Unplug the gamepad, and it looks and behaves like Orca.

## Preview

<table>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="readme/decision-dark.png"><img src="readme/decision-light.png" alt="See it before it runs: the decision wheel warns that rm -rf is destructive" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="readme/launch-dark.png"><img src="readme/launch-light.png" alt="New agent, no typing: agent, project and options as nested rings" width="100%"></picture></td>
  </tr>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="readme/notices-dark.png"><img src="readme/notices-light.png" alt="Know who needs you: the Recent list, and a notice in the bottom strip" width="100%"></picture></td>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="readme/panels-dark.png"><img src="readme/panels-light.png" alt="Everything in reach: sessions on the left, files on the right" width="100%"></picture></td>
  </tr>
  <tr>
    <td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="readme/edit-dark.png"><img src="readme/edit-light.png" alt="Make it yours: move, pin or hide entries on the wheel" width="100%"></picture></td>
    <td width="50%" valign="middle">
      <h3>Light. Dark. Yours.</h3>
      The wheels use Orca’s own colours, type and corners, and follow its theme.<br><br>
      <sub>Real screens from a Retroid Pocket Flip 2, with demo projects.</sub>
    </td>
  </tr>
</table>

## Features

**GO, on the left stick.** What needs you, your sessions, workspaces and settings.

**DO, on the right stick.** Launch or stop an agent. Open its files, source control or history.

**Decisions.** Press X on a request to read exactly what the agent wants to run. Choosing only prepares the answer. Nothing is sent until you press A.

**Terminal keys.** Press X in a terminal for the keys a gamepad lacks, such as Tab and Clear. Add up to 12 of your own from Orca’s Terminal settings → Key row.

**Notices.** While the app is open, a line at the bottom tells you when an agent finishes, fails or needs you, or when a computer goes offline or comes back. **Recent**, in the left panel, keeps the latest ones until you close the app.

**Your order.** Press Y + X on an open wheel to move, pin or hide what’s on it.

## What’s New

**Version 0.0.85**

- Built on Orca’s Android release 0.0.85.
- French, following Orca’s language.
- Edit your wheels: move, pin or hide any entry.
- Your own keys on the terminal key wheel.
- Notices, and a Recent list.
- A warning on commands that look destructive.
- Fixed: X could stop opening the wheels when you came back to a session.

## Controls

| Press                        | To                                                                      |
| ---------------------------- | ----------------------------------------------------------------------- |
| **Left / right stick**, held | Open GO / DO. Rotate to turn, let go to close.                          |
| **L2 / R2** in a wheel       | The trigger away from the wheel chooses. The one on its side goes back. |
| **X**                        | Open decisions on a request, or keys in a terminal                      |
| **D-pad**, then **A**        | Move, then select                                                       |
| **B**                        | Leave a dialog, a mode or a side panel                                  |
| **Y + B**                    | Go back                                                                 |
| **L1 / R1**                  | Previous / next tab                                                     |
| **L2 / R2**                  | Scroll                                                                  |
| **Start**                    | Show or hide the keyboard                                               |
| **Select**                   | Focus mode: hide the panels and hints                                   |

<details>
<summary><b>All the shortcuts</b></summary>
<br>

| Press                              | To                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------- |
| **Y + L1 / R1**                    | Go to the left / right panel. Hold to open or close it.                |
| **Y + ← / →**                      | Resize the focused panel                                               |
| **Y + ↓**                          | Jump to the end                                                        |
| **Y + L2 / R2**                    | Deny / allow a request, then A to confirm. In a terminal: Esc / Enter. |
| **Y + Select**, held               | Stop the agent, then A to confirm                                      |
| **Y + X** on GO, DO or a key wheel | Edit it: ↑ ↓ moves, A pins, X hides, B finishes                        |
| **Y + X** right after hiding       | Bring the entry back                                                   |

To bring back every hidden entry, choose **Show hidden** in the left panel’s Menu tab. You can also open a wheel by swiping in from the edge of the screen.

</details>

The strip at the bottom of the screen always shows what works right now.

## Get it

There is no download yet: you build it from source. You need Node.js 24, pnpm, JDK 17 or later, the Android SDK and NDK, Rust with the `aarch64-linux-android` target, and `cargo-ndk`.

```sh
pnpm install
cd mobile
pnpm install
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
adb install -r app/build/outputs/apk/release/app-release.apk
```

Then, in Orca on your computer, open **Settings → Mobile** and scan the code. Orcapad installs beside Orca and doesn’t replace it.

## Coming soon: PocketDeck

Orcapad’s wheels come from **PocketDeck**, our full gamepad app for coding agents. It will be released soon.

## Before you start

- **It’s a test version.** It has been tried on one device, a Retroid Pocket Flip 2 with Android 13.
- **Read before you allow.** The destructive warning is a reminder, not a guarantee. Long commands reach the pad cut short, and no list is complete.
- **No push notifications.** Notices only appear while the app is open.
- **No dictation from the gamepad.** Use the microphone button on the screen.

## Information

|                     |                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Made for**        | Android handhelds and phones with a gamepad                                                                 |
| **Requires**        | Android 7 or later on 64-bit ARM, and Orca on your computer                                                 |
| **Pad languages**   | English and French. Any other language shows English.                                                       |
| **Privacy**         | The gamepad layer makes no connections of its own and adds no tracking. Everything goes through Orca’s app. |
| **Staying current** | A script puts the gamepad layer back on each new Orca Android release and reports what broke.               |
| **How it’s built**  | [Architecture and rules](../mobile/src/pad/ARCHITECTURE.md)                                                 |
| **Licence**         | [MIT](../LICENSE)                                                                                           |

---

<p align="center">
  <sub>Orcapad is an independent project, not an official Orca app. <a href="https://github.com/stablyai/orca">Orca</a> is made by its contributors; its own README is <a href="../README.md">here</a>.</sub>
</p>
