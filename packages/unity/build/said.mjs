// What the browser game says and asks differently when it runs in Unity. It says "allow it in the address bar" and has a
// speech service to pick; a game that is installed has neither. The files themselves stay as they are: this changes them on
// their way into generated/game.js, and stops the build when a sentence is not there any more.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SENTRY } from './address.mjs';

const bridge = (f) => resolve(dirname(fileURLToPath(import.meta.url)), '../bridge', f);
const mic = bridge('mic.ts');
const voice = bridge('voice.ts');
/** For who hires a worker to make bodies: bridge/side.ts has the one Unity's engine can have. */
const SIDE = {
  'render/sculpt/ahead.ts': "new URL('./shapeWorker.ts', import.meta.url), { type: 'module' }",
  'render/raccoonView.ts': "new URL('./raccoonWorker.ts', import.meta.url), { type: 'module' }",
};
const ALLOW =
  'Allow this game to use it: on a Mac in System Settings, Privacy & Security, Microphone; on Windows in Settings, Privacy & security, Microphone. Then start the game again.';
/** Does this build send videos (bridge/sentry.ts)? If not, the game must not say so. */
const SENDS = !!SENTRY;
const NO_SAVE = 'The file could not be saved to your Downloads.';
/** Eric (Dec 28): whoever sends a bug report gets no video file on their computer, unless they tick the box for one. */
const NO_FILE = [
  ['if (!id && !copy) downloadClip(clip, name);', ''],
  [`", not uploaded (saved on the player's computer)"`, '", not uploaded"'],
  [
    '` The clip is in your Downloads as ${name}.`',
    "(copy ? ` The clip is in your Downloads as ${name}.` : ' The video could not be sent.')",
  ],
];
/** For each file: what it gets from bridge/mic.ts under a browser's name for it, and what it says instead. */
const FILES = {
  'mic/capture.ts': [['navigator', 'AudioContext']],
  'mic/offline.ts': [['Worker']],
  'mic/mic.ts': [[], ["d.listener?.() ?? 'offline'", "'offline' as 'offline' | 'browser'"]],
  'net/voice.ts': [['navigator', 'RTCPeerConnection', 'MediaStream', 'Audio']],
  'net/voiceMix.ts': [
    [],
    ['Mic blocked: allow it in the address bar, then rejoin', 'Mic blocked: allow it in the settings of this computer, then start the game again'],
    ['This browser can’t use a microphone: you can hear your team, they can’t hear you', 'No microphone: you can hear your team, they can’t hear you'],
  ],
  'ui/voiceUi.ts': [
    ['navigator', 'AudioContext'],
    ['The microphone is blocked. Allow it in the address bar and try again.', `The microphone is blocked. ${ALLOW}`],
    ['Check the mic your browser picked, or unmute it.', 'Check which mic this computer uses, or unmute it.'],
      ],
  'ui/micUi.ts': [
    [],
    ["getElementById('micTestBtn')", "getElementById('micTestSet')"],
    ['Your voice is deleted from this tab.', 'Your voice is deleted.'],
    ["The browser blocked the microphone. Click the lock icon by the address, allow the microphone, then try again. You can keep playing", `The microphone is blocked. ${ALLOW} You can keep playing`],
    ["listenerSel()?.value !== 'browser' || speechCtor()", 'true'],
  ],
  'hud/hud.ts': [
    [],
    ['MIC BLOCKED: allow the microphone in the browser, or use T / the wheel', "MIC BLOCKED: allow it in the settings of this computer, or use T / the wheel"],
    ["THIS BROWSER CAN'T HEAR YOU: use T / the wheel (Chrome or Edge can)", 'THE LISTENER DOES NOT WORK HERE: use T / the wheel'],
    ['getting the listener ready ${m.loading}%  (once only; T / the wheel work meanwhile)', 'getting the listener ready (T / the wheel work meanwhile)'],
  ],
  'video/export.ts': [
    [],
    ["['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']", "['video/mp4']"],
    ["{ type: 'video/webm' }", "{ type: 'video/mp4' }"],
    ["?? 'video/webm'", "?? 'video/mp4'"],
    ['paid-leave-pd-video.webm', 'paid-leave-pd-video.mp4'],
  ],
  'app.ts': [
    [],
    ["This browser can't record the game, so no video goes with this one.", "This computer can't record the game, so no video goes with this one."],
    ['seconds is attached (${', `seconds is ${SENDS ? 'attached' : 'ready and stays on this computer'} (` + '${'],
    ['The browser would not start the download. Try again, or allow downloads for this page.', NO_SAVE],
    ['The browser would not start the download. Try again, or allow downloads for this page.', NO_SAVE],
    ...(SENDS ? NO_FILE : []),
    ["'The browser would not start the download.'", JSON.stringify(NO_SAVE)],
  ],
  // In the browser the radio text is in the same place and the two are drawn over each other.
  'hordeHud.ts': [[], ['<span style="font-size:28px">', '<span style="display:block;margin-top:86px;font-size:28px">']],
  'settings.ts': [[], ['voiceCommands: raw.voiceCommands === true', 'voiceCommands: false']],
}; // prettier-ignore

const change = (text, all, where) => {
  for (const [from, to] of all) {
    const at = text.replace(/\s+/g, ' ').includes(from) && !text.includes(from) ? spread(from) : from;
    if (typeof at === 'string' ? !text.includes(at) : !at.test(text))
      throw new Error(`${where} does not say this any more (build/said.mjs): ${from}`);
    text = text.replace(at, () => to);
  }
  return text;
};
/** The same words over several lines. */
const spread = (s) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));

export const said = {
  name: 'said',
  setup(b) {
    b.onLoad({ filter: /[\\/]client[\\/]src[\\/].*\.ts$/ }, ({ path }) => {
      const name = path.replaceAll('\\', '/').split('/client/src/')[1];
      if (Object.hasOwn(SIDE, name)) {
        const kind = name.includes('raccoon') ? "'raccoon'" : "'shapes'";
        // With the names in the text left as they are: `Worker` is this one from here on, also as a type.
        const text = change(readFileSync(path, 'utf8'), [[SIDE[name], kind]], name);
        return { contents: `import { Worker } from ${JSON.stringify(bridge('side.ts'))};\n${text}`, loader: 'ts', resolveDir: dirname(path) };
      } // prettier-ignore
      if (!Object.hasOwn(FILES, name)) return null;
      const [has, ...all] = FILES[name];
      const text = change(readFileSync(path, 'utf8'), all, name);
      const first = has.length
        ? `import { ${has.join(', ')} } from ${JSON.stringify(name === 'net/voice.ts' ? voice : mic)};\n`
        : '';
      return { contents: first + text, loader: 'ts', resolveDir: dirname(path) };
    });
  },
};

/** The same for index.html. */
export const page = (html) =>
  change(
    html,
    [
      ['this computer (private, any browser, ~40 MB download once)', 'this computer (private, no internet)'],
      ['When the call starts, your browser asks to use the microphone.', 'When the call starts, the game uses your microphone.'],
      ['The video, the call, its seed and your browser go with it,', SENDS ? 'The video, the call, its seed and your kind of computer go with it,' : 'The call, its seed and your kind of computer go with it,'],
      ...(SENDS ? [['id="bugSaveCopy" checked', 'id="bugSaveCopy"']] : []),
      ['Your progress is kept in this browser.', 'Your progress is kept on this computer.'],
      // Two buttons have this name, so in the browser the one in the settings does nothing and the one in the lobby does both.
      ['id="micTestBtn">Test microphone', 'id="micTestSet">Test microphone'],
      // It leaves out what only Chrome can do: always listening, through Google.
      ['<div class="field"> <span class="lbl" id="voiceCommandsLbl">', '<div class="field" style="display: none"><span class="lbl" id="voiceCommandsLbl">'],
      // There is one kind of people here; the browser game's blocks were not brought over.
      ['<div class="field"> <label for="bodiesSel">', '<div class="field" style="display: none"><label for="bodiesSel">'],
      [`<option value="browser"> the browser's speech service (Chrome/Edge, sends your audio to it) </option>`, ''],
    ],
    'index.html',
  ); // prettier-ignore
