# Cutting a desktop release (plan D7)

One command, from the repo root, on the computer whose installer you want (Windows makes the
Windows installer, a Mac makes the Mac one):

```bash
npm run desktop:install     # once, after cloning
npm run assets:import       # once, so the 3D packs go inside the app
# bump "version" in packages/desktop/package.json (1.0.0, then 1.0.1...)
GH_TOKEN=<a token that can write releases> npm run desktop:release
```

That builds the game, packs the co-op server, makes the installer and uploads it with its update
file to GitHub Releases. `npm run desktop:dist` does the same without uploading (the installer lands in
`packages/desktop/dist/`).

## The update check

Each launch the installed game asks GitHub Releases for a newer version. If there is one it says
"Version X is out" with **Download and restart** or **Later**. Nothing downloads without a yes, the
career is kept, and any failure (offline, no release yet) is ignored so the game always starts.

**Decision for Eric before friends can update:** the code repository is private, and a private
repository's releases can't be read by players. Either make a separate public repository just for the
installers (for example `critical-incident-releases`, change `repo:` in
`packages/desktop/electron-builder.yml`), or keep sending friends the new installer by hand.

## Signing

Off until Eric decides (prices and what players see: `docs/desktop-audit.md`). Unsigned builds work:
Windows shows "Windows protected your PC" (More info > Run anyway); a Mac needs right-click > Open the
first time. Turning it on later is settings only: a Windows certificate or Microsoft's signing service
in `win:`, and an Apple Developer ID in `mac.identity` plus notarisation.
