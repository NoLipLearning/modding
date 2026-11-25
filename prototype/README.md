# Critical Incident — browser prototype (throwaway)

A one-night test of the core idea before building the real game in Unreal Engine 5.
It is **not** the real game and will not be built on. What we learn from it goes back
into `docs/superpowers/specs/2026-11-25-bodycam-police-game-design.md`.

## Play it

Open `index.html` in Chrome or Edge (double-click it). It needs an internet connection
the first time to load three.js and fonts.

## What's in it

- Chest-mounted bodycam look: fisheye lens, grain, auto-exposure, compression smear, burned-in timestamp
- Mission 01: night traffic stop on Route 9, with the light bar, headlights and flashlight
- One AI driver with a compliance meter and three possible intents (armed, compliant, runs)
- The "real incident" beat: the driver reaches back into the car. It only fires if it still makes sense
- Voice commands (Q / E / G / T), pistol, taser, takedown, handcuffs, first aid
- Gore with a Full / Reduced / Off setting
- Review screen scored on procedure (verbal commands, justified force, aid, weapon secured)
- **Incident video**: your run re-rendered from the incident log with narration, freeze-frames,
  a circled weapon, a 3D reconstruction angle, a face blur, a shot timeline and a GAME FOOTAGE watermark.
  Press R during the video to record a .webm (this works when the file is opened locally).

## Not in it (on purpose)

Multiplayer, photoreal art, more missions, and AI-written narration. The prototype uses templates
and the browser's built-in voice instead.
