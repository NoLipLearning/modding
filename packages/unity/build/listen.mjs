// The listener for talking to suspects: Moonshine Tiny (MIT, English, 28 MB), the model the browser game downloads the first
// time somebody uses the microphone. In a game that is installed it comes along, so it works without internet from the start.
//   node build/listen.mjs [folder, else Assets/StreamingAssets/listener]
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
/** One fixed version, and what is in it: another one never gets into the game unseen. */
const FROM =
  'https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/a6da1241cd305dcd64eab1edbd615f2bb9aabb95';
const FILES = {
  'encoder.onnx': ['onnx/encoder_model_quantized.onnx', 'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a'],
  'decoder.onnx': ['onnx/decoder_model_merged_quantized.onnx', 'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367'],
  'words.txt': ['tokenizer.json', '7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f', list],
}; // prettier-ignore

/** Of the 3.7 MB about its words, only the words, one on each line by number. */
function list(json) {
  const { vocab } = JSON.parse(json.toString('utf8')).model;
  const words = [];
  for (const [w, id] of Object.entries(vocab)) words[id] = w;
  if (words.some((w) => w.includes('\n'))) throw new Error('a word with a line end in it');
  return Buffer.from(words.join('\n'));
}

export async function listener(to) {
  mkdirSync(to, { recursive: true });
  for (const [name, [file, sum, make]] of Object.entries(FILES)) {
    const at = join(to, name);
    if (existsSync(at)) continue;
    const got = await fetch(`${FROM}/${file}`);
    if (!got.ok) throw new Error(`${file}: ${got.status}`);
    const bytes = Buffer.from(await got.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== sum)
      throw new Error(`${file} is not what it was`);
    writeFileSync(`${at}.part`, make ? make(bytes) : bytes);
    renameSync(`${at}.part`, at);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const to = resolve(process.argv[2] ?? resolve(here, '../Assets/StreamingAssets/listener'));
  await listener(to);
  console.log(
    `the listener is ready in ${to}, ${readFileSync(join(to, 'words.txt'), 'utf8').split('\n').length} words`,
  );
}
