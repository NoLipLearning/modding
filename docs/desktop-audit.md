# Desktop app audit (plan D1, Dec 5 2026)

The "confirm first" list from plan 06, answered before the rest of the desktop work (D3 to D11).

## 1. Electron and its tools (checked on npm, Dec 5)

| Tool             | In the repo                 | Newest  | Use                                                                     |
| ---------------- | --------------------------- | ------- | ----------------------------------------------------------------------- |
| electron         | 45.3.4 (`packages/desktop`) | 45.6.1  | The app itself. Bump to 45.6.1 in D7 (same major, bug fixes only).      |
| electron-builder | not yet                     | 26.18.0 | Installers for Windows (NSIS) and Mac (dmg). Added in D7.               |
| electron-updater | not yet                     | 6.8.11  | The "a new version is out" check, reading GitHub releases. Added in D7. |

Read the electron-builder docs again when D7 starts; do not copy settings from memory.

## 2. Can everything be bundled and sold?

Checked against `docs/asset-licenses.md` and the code.

| What                                                            | Licence                           | Bundle and sell?     | Note                                                                                                                                                                                                                                    |
| --------------------------------------------------------------- | --------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sound effects (Kenney, Free Firearm Sound Library, OpenGameArt) | CC0                               | Yes                  | No credit needed; the credits screen lists them anyway (D9).                                                                                                                                                                            |
| Menu music, stings, car radio songs                             | Ours (synthesised by our scripts) | Yes                  |                                                                                                                                                                                                                                         |
| Voice clips (Kokoro-82M)                                        | Apache-2.0                        | Yes                  | Credit Kokoro in the credits screen. The old non-commercial voice is gone.                                                                                                                                                              |
| 3D packs (Quaternius city kit, characters, animations)          | CC0                               | Yes                  | Not in git (about 342 MB); D4 copies them into the app at build time.                                                                                                                                                                   |
| Fonts: Barlow, Barlow Condensed, IBM Plex Mono                  | SIL Open Font License 1.1         | Yes, inside the game | **Must be bundled for offline play.** Today they load from Google Fonts, so the app has no fonts offline. D4 ships the font files with their OFL licence text. (OFL forbids selling the fonts on their own, not a game that uses them.) |
| three.js, zod and other npm code                                | MIT and similar                   | Yes                  | Electron-builder can list them; the credits screen links the list.                                                                                                                                                                      |
| Electron / Chromium                                             | MIT plus Chromium's notices       | Yes                  | Electron ships its own `LICENSES.chromium.html`; keep it in the installer.                                                                                                                                                              |

Nothing needs replacing. The only action is the fonts (D4).

## 3. Code signing: what it costs and what players see

|         | Cost                                                                                                                                                                                                                                                                                                        | Without it                                                                                                                                                                                                            |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mac     | Apple Developer Program, **99 USD a year** (Apple's enrollment page, Dec 5). Covers Developer ID signing and notarisation.                                                                                                                                                                                  | macOS refuses to open the app by double-click ("cannot be opened because the developer cannot be verified"). Players must right-click > Open, or allow it in System Settings > Privacy & Security. Many will give up. |
| Windows | Microsoft Artifact Signing (was "Trusted Signing"), Basic tier. Microsoft's price page did not show the price when read today; it was 9.99 USD a month when it launched. Eric should check the Azure calculator before deciding. A classic certificate from a seller costs more (a few hundred USD a year). | SmartScreen shows "Windows protected your PC" with a small "More info > Run anyway" link. Works, but looks untrustworthy.                                                                                             |

The game works either way. D7 wires signing in but leaves it off until Eric decides.
Recommendation for the friends beta: no signing yet (friends can click through). Before selling: sign the Mac build at least, because the Mac warning stops most people.

## 4. Can the app read the browser save?

No. The app loads the game from its own address (`app://game`), and browsers keep saves per address, so
a save made on the website is invisible to the app (and the other way round). The app needs the
existing export code: D3's first launch offers "Bring in a browser save" with a paste box, using the
same import the Settings screen already has.

## 5. Size on disk

| Part                                                                 | Size                                             |
| -------------------------------------------------------------------- | ------------------------------------------------ |
| Built game (`packages/client/dist`, includes voice clips and sounds) | 34 MB                                            |
| 3D packs                                                             | about 342 MB                                     |
| Electron runtime (unpacked)                                          | 274 MB                                           |
| **Installed app**                                                    | **about 650 MB**                                 |
| Installer download (compressed)                                      | roughly 300 to 350 MB (estimate; measured in D7) |

The packs are the biggest part. If the download feels too big, D4 can drop the unused pieces of the
city kit (the game uses a fraction of the 300+ models), which could save well over 100 MB.
