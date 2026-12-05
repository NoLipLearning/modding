# The desktop app

`packages/desktop` wraps the built web game in an Electron window (plan D2). The web game is
unchanged: the app serves `packages/client/dist` from a private `app://` address, so everything
works as it does on the website, solo play works offline, and the browser tests still cover it.

## Run it

```bash
npm run desktop:install   # once: installs Electron into packages/desktop only (about 100 MB)
npm run desktop           # builds the game, then opens it full screen
```

- **F11** switches between full screen and a window. `npm --prefix packages/desktop start -- --windowed` starts in a window.
- The main menu shows a **Quit** button inside the app (the website doesn't need one).
- Links open in your own browser, never inside the game.

## Check it

```bash
npm run desktop:smoke     # opens the app hidden, waits for the menu, plays 5 s of a call, quits
```

It exits 0 when everything worked and prints the reason when not. On a Linux machine with no
screen, run it under `xvfb-run -a`.

## Not yet

- Installers for Windows and Mac, signing and updates come later (D4). Signing costs money: Eric decides.
- Saves still live in the app's own browser storage. Moving them to a file comes with the bridge (D3).
- The fonts load from Google Fonts when online; offline the game falls back to system fonts.
- Hosting co-op from the app on a home network is D5.
