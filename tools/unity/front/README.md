# The display and the menus in C#

`packages/unity/Assets/Scripts/Front/` (namespace `PaidLeave.Front`) is `packages/client/src/hud`, `ui`, the keys, the settings and
the saves written again in C#. The old TypeScript stays as it is and is the model: **same words, same numbers, same order, same
faults**. This folder checks that, without Unity:

    npx tsx tools/unity/front/check.mjs            # every part, side by side, a few seconds
    npx tsx tools/unity/front/check.mjs saves page # only these

`dotnet` 8 is needed. A part is two files:

- `parts/<name>.mjs`: `export async function ask()` gives `{ text, want }`. It makes its questions (`dice` for chances that are the
  same every time), runs the **old files themselves** through `old({ page, files, swap })` from `old.mjs`, and writes down what they did.
- `<Name>Part.cs`: a static class with `static string Run(string text)`, which answers the same questions with the C# and gives JSON.

`drawing(canvas, ORDERS)` / `Told.Drawing(sheet)` say what is on a sheet; `told(element, ORDERS)` / `Told.Page(element)` what is in the page.

The parts `layout*` and `window*` share `sight.mjs` and `Sight.cs`: both pages go through the same steps, and after each one every box,
every text, every order of the painting, the cursor, the focus and the scrolling are compared (`*odd`: on pages of boxes with any style at all).
`npx tsx tools/unity/front/speed.mjs` says how long one picture of the page takes, old and new.

## What is there

| Old                                                                                                            | New                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a canvas and its `ctx`                                                                                         | `Sheet`, `Pen` (`Pen.cs`): the same names with a capital, `ctx.fillStyle = x` is `pen.FillStyle = x`                                                                 |
| `ctx.measureText(s).width`                                                                                     | `pen.MeasureText(s)`                                                                                                                                                 |
| `document`, elements                                                                                           | `Doc`, `El`, `Art` (canvas), `Still` (img), `Film` (video), `Words` (`Page/Dom.cs`)                                                                                  |
| `el('div', 'cls', 'text')`, `mmss`                                                                             | `Doc.El("div", "cls", "text")`, `Doc.Mmss(s)`                                                                                                                        |
| `document.getElementById`, `querySelector(All)`                                                                | `Doc.ById`, `Doc.Query`, `Doc.QueryAll`                                                                                                                              |
| `e.dataset.fooBar`, `e.style.maxHeight`                                                                        | `e.Data["foo-bar"]`, `e.Style["max-height"]`                                                                                                                         |
| `addEventListener` on an element; on document or window                                                        | `e.On("click", () => ...)`; `Doc.On("keydown", e => ...)`                                                                                                            |
| `setTimeout`, `setInterval`, `clear...`, `requestAnimationFrame`, `performance.now`, `Date.now`, `Math.random` | `Clock.SetTimeout`, `SetInterval`, `Clear`, `RequestFrame`, `Now`, `Date()`, `Random()`                                                                              |
| `Promise.resolve().then(f)`                                                                                    | `Clock.Soon(f)`                                                                                                                                                      |
| `MutationObserver`, `IntersectionObserver`, `ResizeObserver`                                                   | `Watch.Attributes`, `Watch.Seen`, `Watch.Size`                                                                                                                       |
| `bridge/ui/layout.ts`                                                                                          | `Layout`, `PageBox` (`Page/Layout.cs`): where everything goes                                                                                                            |
| `bridge/ui/paint.ts`                                                                                           | `Painting`, `IPainter` (`Page/Paint.cs`): the boxes as orders for the sheets                                                                                         |
| `bridge/ui/window.ts`                                                                                          | `PageWindow` (`Page/Window.cs`): the mouse, the keys, what is typed, the painting once a picture                                                                     |
| `localStorage`                                                                                                 | `Kept.Get / Set / Remove`                                                                                                                                            |
| `${n}`, `toFixed`, `Math.round`, `parseFloat`, `Number(s)`, `s.slice(0, n)`, `JSON`                            | `Js.Str`, `Js.Fixed`, `Js.Round`, `Js.ParseFloat`, `Js.Num`, `Js.Head`, `Json` (never C#'s own way with numbers: it differs, and it follows the computer's language) |
| settings, keys, saves, daily, modifiers, ranks, cosmetics, quality, credits, demo                              | `Keep/`: `Settings`, `Keys`, `SaveData`, `Daily`, `Mod`, `Rank`, `Locker`, `QualityPreset`, `Credit`, `Demo`                                                         |

## Rules

- **C# 9 and .NET Standard 2.1**, because Unity compiles it: no `namespace X;`, records, `init`, `global using`, primary constructors,
  `[..]` lists, raw strings, `required`, no names of lambda types left out (`var f = () => 1`). No Unity types here at all, except in `*Unity.cs`.
- One class name is one class: Unity stops at two of the same name. `hud/fpvHud.ts` is `Hud/FpvHud.cs`, class `FpvHud`; `ui/daily.ts` is
  `Ui/DailyUi.cs`, class `DailyUi` (every class in `Ui/` ends with `Ui`, no exceptions but names that end so already). Functions keep their names with a capital.
- Things of the rules (`World`, `Incident`, `Review`, `Shift`) are not C# yet. Something that only passes through is `Json`. The display
  reads **facts**: a plain class for each file (`ObjectivesFacts`) with what the drawing needs, `static Read(Json)`, and nothing else. What works
  them out of the old `World` is `packages/unity/bridge/front/<name>.ts` (`export function objectivesFacts(world, ...)`): only calling the old
  rules and copying values. It goes away when the rules are in C#. All of it goes over **once a picture**, never a call for each thing.
- What the old file gets handed as callbacks (`onPlay: () => void`) the new one gets as `Action` / `Func`.
- `build/said.mjs` changes some words for Unity. `old()` does that too, so what the check says is what counts.
- Nothing half done: no `TODO`, no stand-in. What cannot be done here is said in the report.
- A fault in the old code is copied, and reported.
- Comments: few, plain, in the tone of the files here.
