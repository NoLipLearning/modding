# Beta numbers (friends-beta plan, B1)

The "confirm first" list for the friends beta, and where the anonymous numbers live.

## What bug reports already collect

A bug or crash report (the bug button, or an automatic crash) already sends: game build, screen
(menu/play/review), call and seed, how far into the shift and the call, co-op room size and lag
verdict, frame rate, graphics preset, browser name string and window size. They become GitHub issues.
The new numbers do not repeat any of that: they only count events (below).

## Where the numbers live: one GitHub issue

Render's free server forgets its disk on every restart, and it restarts often (it sleeps when idle).
Free databases were the other option, but each is a new account, a new password for Eric and a new
service that can change its free plan. The server already has a GitHub token for bug reports, so the
totals are kept in **one GitHub issue** titled "Beta numbers (kept by the server, do not edit)":

- The game sends small batches to `POST /stats`. The server adds them up per day in memory.
- Every 5 minutes (and when Render stops the server) it writes the totals into that issue as JSON.
- On start it reads them back, so a restart loses at most a few minutes of counts.
- No token on the server (local play, the desktop app): it counts in memory and saves nothing.

Tested: `packages/server/test/stats.test.ts` "a test write survives a server restart".

### What is counted (and nothing else)

| Event                                      | Extra field                                             |
| ------------------------------------------ | ------------------------------------------------------- |
| The game opened                            | none                                                    |
| A ride-along, shift, Daily or case started | which kind                                              |
| A shift finished                           | which shift of this player's (1, 2, 3...)               |
| A call finished                            | its grade                                               |
| The page closed                            | where (menu, ride-along, shift, call, review, settings) |
| Laugh tap, play-again answer               | yes / maybe / no                                        |
| Fun score                                  | 1 to 10                                                 |

Each batch carries a random id the game makes once per browser. The server only keeps a short
scrambled form of it, to count players a day. Any other field, or free text, is thrown away
(a test checks this). No names, emails, addresses or chat.

## Browsers the game fully works in today

|                             | Play                                    | Mic (voice orders, co-op voice) | Clips                                                   | Co-op |
| --------------------------- | --------------------------------------- | ------------------------------- | ------------------------------------------------------- | ----- |
| Chrome, Edge (Windows, Mac) | yes                                     | yes                             | yes                                                     | yes   |
| Firefox                     | yes                                     | yes                             | yes (WebM)                                              | yes   |
| Safari (Mac)                | yes                                     | yes, after a permission prompt  | slower; falls back to a still if the encoder is missing | yes   |
| Phones and tablets          | not supported (keyboard and mouse game) |                                 |                                                         |       |

Chrome or Edge is the one to recommend to friends. The browser tests run in Chromium.

## The tutorial after the town, time of day and characters work

Still passes: the ride-along is played to the end by a new-player bot at day, dusk and night
(`packages/client/e2e/ride-along.spec.ts`, plan B5, PR 178).
