/**
 * The credits screen (plan D9): every outside source the game uses, matching
 * docs/asset-licenses.md (a test checks that every source there is listed here).
 */
export type Credit = { what: string; who: string; licence: string; url: string };

export const CREDITS: readonly Credit[] = [
  {
    what: 'Impact, footstep and door sounds',
    who: 'Kenney',
    licence: 'CC0',
    url: 'https://kenney.nl/assets/impact-sounds',
  },
  {
    what: 'Latch, click and door sounds',
    who: 'Kenney',
    licence: 'CC0',
    url: 'https://kenney.nl/assets/rpg-audio',
  },
  {
    what: 'Gunshots',
    who: 'The Free Firearm Sound Library',
    licence: 'CC0',
    url: 'https://opengameart.org/content/the-free-firearm-sound-library',
  },
  {
    what: 'Handgun reload',
    who: 'OpenGameArt',
    licence: 'CC0',
    url: 'https://opengameart.org/content/handgun-reload-sound-effect',
  },
  {
    what: 'Locked door',
    who: 'OpenGameArt',
    licence: 'CC0',
    url: 'https://opengameart.org/content/door-lock-sounds',
  },
  {
    what: 'Falls onto things',
    who: 'rubberduck',
    licence: 'CC0',
    url: 'https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx',
  },
  {
    what: 'Punches and falls',
    who: 'rubberduck',
    licence: 'CC0',
    url: 'https://opengameart.org/content/100-cc0-sfx',
  },
  {
    what: 'Splashes',
    who: 'rubberduck',
    licence: 'CC0',
    url: 'https://opengameart.org/content/40-cc0-water-splash-slime-sfx',
  },
  {
    what: 'Swinging fists',
    who: 'artisticdude',
    licence: 'CC0',
    url: 'https://opengameart.org/content/swishes-sound-pack',
  },
  {
    what: 'Car crash',
    who: 'qubodup',
    licence: 'CC0',
    url: 'https://opengameart.org/content/crash-collision',
  },
  { what: 'Iron gate', who: 'OpenGameArt', licence: 'CC0', url: 'https://opengameart.org/content/iron-door' },
  {
    what: 'Gravel footsteps',
    who: 'Corsica_S, extracted by Iwan Gabovitch',
    licence: 'CC0',
    url: 'https://opengameart.org/content/42-snow-and-gravel-footsteps',
  },
  {
    what: 'Crickets',
    who: 'OpenGameArt',
    licence: 'CC0',
    url: 'https://opengameart.org/content/crickets-ambient-noise-loopable',
  },
  {
    what: 'Car engine',
    who: 'OpenGameArt',
    licence: 'CC0',
    url: 'https://opengameart.org/content/car-sound-effects-pack-low-quality',
  },
  {
    what: 'Radio static',
    who: 'OpenGameArt',
    licence: 'CC0',
    url: 'https://opengameart.org/content/radio-noise-1',
  },
  {
    what: 'Voices (Kokoro-82M)',
    who: 'hexgrad',
    licence: 'Apache-2.0',
    url: 'https://huggingface.co/hexgrad/Kokoro-82M',
  },
  {
    what: 'Voice program (Kokoro)',
    who: 'hexgrad',
    licence: 'Apache-2.0',
    url: 'https://github.com/hexgrad/kokoro',
  },
  {
    what: 'Lip sync word list (CMU Pronouncing Dictionary)',
    who: 'Carnegie Mellon University',
    licence: 'BSD-style',
    url: 'https://github.com/cmusphinx/pocketsphinx',
  },
  {
    what: 'Fonts: Barlow, Barlow Condensed, IBM Plex Mono',
    who: 'Jeremy Tribby; IBM',
    licence: 'SIL Open Font License 1.1',
    url: 'https://openfontlicense.org',
  },
  {
    what: 'City, characters and animations',
    who: 'Quaternius',
    licence: 'CC0',
    url: 'https://quaternius.com',
  },
  { what: '3D engine', who: 'three.js authors', licence: 'MIT', url: 'https://threejs.org' },
  {
    what: 'Cutting flat shapes into triangles (Unity version)',
    who: 'Mapbox (earcut)',
    licence: 'ISC',
    url: 'https://github.com/mapbox/earcut',
  },
  { what: 'Data checks', who: 'Zod authors', licence: 'MIT', url: 'https://zod.dev' },
  {
    what: 'Desktop app',
    who: 'Electron and Chromium authors',
    licence: 'MIT and others',
    url: 'https://www.electronjs.org',
  },
  {
    what: 'Sound methods (desktop)',
    who: 'The Chromium Authors',
    licence: 'BSD 3-Clause',
    url: 'https://www.chromium.org',
  },
  {
    what: 'Sound directions (desktop)',
    who: 'Bill Gardner and Keith Martin, MIT Media Lab',
    licence: 'Free to use with credit',
    url: 'https://sound.media.mit.edu/resources/KEMAR.html',
  },
  {
    what: 'Sound file reader (desktop)',
    who: 'NVorbis authors',
    licence: 'MIT',
    url: 'https://github.com/NVorbis/NVorbis',
  },
  {
    what: 'Cutting flat shapes into triangles (earcut)',
    who: 'Mapbox',
    licence: 'ISC',
    url: 'https://github.com/mapbox/earcut',
  },
  {
    what: 'Speech to words (Moonshine Tiny)',
    who: 'Useful Sensors',
    licence: 'MIT',
    url: 'https://huggingface.co/onnx-community/moonshine-tiny-ONNX',
  },
  {
    what: 'Speech to words program (desktop)',
    who: 'ONNX Runtime, Microsoft',
    licence: 'MIT',
    url: 'https://onnxruntime.ai',
  },
  {
    what: 'Cutting shapes into triangles (desktop)',
    who: 'earcut, Mapbox',
    licence: 'ISC',
    url: 'https://github.com/mapbox/earcut',
  },
];

/** Made here, by us: no outside source. */
export const OURS =
  "Menu music, stings and the KPLD radio songs are synthesised by the game's own scripts. Calls, jokes and dialogue are original.";

export const LEGAL = [
  'Paid Leave PD is satire. The department, its town and everyone in it are made up. It is not affiliated with, or endorsed by, any real police department or agency.',
  "Privacy: the beta counts a few anonymous numbers (games opened, shifts played, where people stop, your answers to the quick questions). No name, email, voice or anything you type is sent. Turn it off in Settings > Share anonymous numbers. Bug reports send only what you write plus the game's state.",
];
