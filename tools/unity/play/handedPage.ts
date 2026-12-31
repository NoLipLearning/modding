/** What Unity is given for one picture, as one number (handed.mjs): the same bundle as `play.js`. */
import '../../../packages/unity/bridge/video';
import { views } from '../../../packages/unity/bridge/play';
import * as stage from '../../../packages/unity/bridge/stage';

const bits = new DataView(new ArrayBuffer(4));
let sum = 0;
const mix = (n: number) => {
  bits.setFloat32(0, n);
  sum = Math.imul(sum ^ bits.getInt32(0), 16777619);
};
(globalThis as unknown as Record<string, unknown>).handed = {
  /** Hands over what stands there now. Gives how many numbers it took and their fingerprint. */
  picture(): [number, number] {
    const n = stage.handOver(views!, views!.camera.fov, null, views!.camera);
    sum = 0x811c9dc5 | 0;
    for (let i = 0; i < n; i++) mix(stage.out[i]!);
    return [n, sum >>> 0];
  },
  /** The same work without reading it afterwards, for the clock. */
  only: () => stage.handOver(views!, views!.camera.fov, null, views!.camera),
};
