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

## Co-op on your own network (plan D5)

On the Co-op screen the app has a second button, **Host on this network**. It starts the co-op
server inside the app, so friends on the same Wi-Fi can play with no internet and no hosted server.

- The lobby shows a longer **network code** like `ABCD-EFG-WXYZ`. A friend with the app types it
  into Join. The first seven characters say where the host's computer is on the network; the last
  four are the room.
- **Copy invite link** gives an address like `http://192.168.1.23:8787/?room=WXYZ`. A friend
  without the app opens it in a browser on the same network; the host's app serves the game page.
- The plain **Host a room** button still uses the online game, as before, for friends elsewhere.
- The first time, Windows or macOS may ask whether the game may accept connections. Say yes for
  private networks. The game uses port 8787 (or the next three if it is taken).
- Leaving the room or quitting the app stops the server.

How it is built: `npm run desktop:server` packs `packages/server` into one file,
`packages/desktop/server/server.mjs` (not kept in git; `npm run desktop` makes it). The app loads
it on demand. `npm run desktop:smoke` also starts a hosted game and checks the page can reach it
at this computer's network address.

## Not yet

- The installers (D4) must carry two more things for network hosting: `packages/desktop/server/`
  inside the app, and the repo's `content/` folder as `resources/content`.
- Installers for Windows and Mac, signing and updates come later (D4). Signing costs money: Eric decides.
- Saves still live in the app's own browser storage. Moving them to a file comes with the bridge (D3).
- The fonts load from Google Fonts when online; offline the game falls back to system fonts.
