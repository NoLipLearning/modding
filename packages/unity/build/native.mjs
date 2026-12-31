// Whoever asks for a file of the browser game's sounds gets bridge/nativeSound.ts, which has the same names in it and hands
// what is to be heard on to C#. The sound files among themselves keep each other, as does that file.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const to = resolve(dirname(fileURLToPath(import.meta.url)), '../bridge/nativeSound.ts');
/** These two are no sounds, but say what is to be said: they ask like everybody else. */
const ASK = /\/client\/src\/audio\/(shiftRadio|predict)\.ts$/;

export const nativeSound = {
  name: 'native-sound',
  setup(b) {
    b.onResolve({ filter: /(^|\/)audio\/\w+$|^\.\/(speech|clips)$/ }, ({ importer, path }) => {
      const who = importer.replaceAll('\\', '/');
      if (who.endsWith('/bridge/nativeSound.ts')) return null;
      if (path.startsWith('./') && !path.includes('audio/')) return ASK.test(who) ? { path: to } : null;
      return who.includes('/client/src/audio/') ? null : { path: to };
    });
  },
};
