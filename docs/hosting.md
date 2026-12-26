# Hosting the game so friends can join co-op

The hosted game is one free web service on [Render](https://render.com). It hands out the game
page and runs the co-op server on the same address, so a friend only needs a link such as
`https://critical-incident.onrender.com/?room=ABCD`. Nobody installs anything.

## What it costs

About $7 a month (Render's Starter plan, set in `render.yaml`). The free plan gives the server a
tenth of a processor, which made co-op lag badly (pings of 500 ms and skipped updates; measured Dec 7,
2026). Starter gives half a processor and never goes to sleep. It needs a card on file in Render's
Billing page. It runs in Virginia (`region: virginia`), close to the East Coast; Render cannot move a
live service between regions, so changing it means deleting the service and syncing the blueprint again.
To go back to free, set `plan: free` in `render.yaml`.

## One-time setup (about 10 minutes)

1. Go to <https://dashboard.render.com/register> and choose **Sign up with GitHub**. Use the
   GitHub account that owns the `NoLipLearning/modding` repository.
2. When Render asks for access to GitHub, allow it for the `modding` repository (you can pick
   "Only select repositories" and choose just that one).
3. In the Render dashboard click **New +**, then **Blueprint**.
4. Pick the `modding` repository. For the branch, choose `claude/practical-edison-bwcrqu` (that's
   where the game lives; `main` only has a README).
5. Render reads `render.yaml` and shows one service called `critical-incident` on the **Free**
   plan. Click **Apply** (or **Deploy Blueprint**).
6. The first build takes a few minutes. When the service says **Live**, its address is at the top
   of the service page, something like `https://critical-incident.onrender.com`. If that name is
   taken Render adds a few letters to the end.

That address is the game. Bookmark it. Ours is <https://critical-incident.onrender.com>.

## Playing with friends

1. Open the address and click **Co-op**. A green dot means the server is online (an amber pulsing
   dot means it's still waking up). Type your name and click **Host a room**.
2. Click **Copy invite link** and send it to your friends. The link already has the room code in it.
3. They open it, type their name and click **Join**. When everyone's in, you click **Start the call together**.

## Updates

Every time a change is merged into the game branch, Render rebuilds and the link gets the new
version on its own. The new copy waits until nobody has touched a co-op game for five minutes
(`packages/server/src/door.ts`), so an update does not throw anyone out. If people play on for more
than 15 minutes Render drops that update and shows it as failed; that is fine, the next merge (or
**Manual Deploy**) brings it.

## If something goes wrong

- **The page takes a minute to load**: the server was asleep. Wait for it.
- **"Connection lost. Your seat is saved."**: wait, the game keeps trying for ten minutes, as long as
  the server keeps the room. Reloading the page also puts you back, and so does joining again on the same
  computer under the same name. Nobody else gets your officer by typing your name. "The room is gone" means the
  server itself restarted: host a new room.
- **The service won't build**: in Render open the service, click **Logs**, and paste the last
  lines into the project chat.

## For developers

- `render.yaml` holds the settings. Without a blueprint, a plain Render **Web Service** with
  build command `npm ci && npm run build`, start command `npm run server`, health check `/health`
  and environment variable `SERVE_GAME=1` does the same.
- The Co-op screen checks `/health` next to the co-op address and shows online, waking (keeps
  checking for about 90 s) or not found. Build with `VITE_GAME_URL=https://...` to make pages
  without a server (such as the claude.ai artifact) link to the online game. Build the artifact
  with `VITE_GAME_URL=https://critical-incident.onrender.com npm run build && npm run artifact`.
- `SERVE_GAME=1` makes `npm run server` also serve `packages/client/dist`. The page it serves
  carries `<meta name="coop-server" content="same-origin">`, so co-op connects back to the same
  address. Locally nothing changes: `npm run dev` plus `npm run server` still uses port 8787.
- Any other Node host that allows WebSockets works the same way (it must set `PORT`).
- The 3D asset packs are not in git, so the hosted game uses the same look as the artifact page.
