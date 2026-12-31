// The microphone itself: capture.ts under odd orders and answers, its sums, the game's side of it (packages/unity/bridge/mic.ts,
// which several listeners share) and the voices that are kept for the replay (store.ts).
import { SEEDS, pinned, put } from '../kit.mjs';
import { about, answer, clipSays, resetMic, say, settle, sound, taken } from '../talk/fakes.mjs';
import { dice } from '../talk/words.mjs';
const { createCapture, downsample, rms } = await import('../../../../packages/client/src/mic/capture.ts');
const store = await import('../../../../packages/client/src/mic/store.ts');
pinned('client/src/mic/capture.ts', 'client/src/mic/store.ts', 'unity/bridge/mic.ts');

const r = dice(5);
// Sums.
for (let i = 0; i < 60; i++) {
  const rate = r.of([48000, 44100, 96000, 22050, 16000, 8000, 16001, 11025, 192000]);
  const chunks = Array.from({ length: r.int(5) }, () =>
    Float32Array.from({ length: r.int(700) }, () => (r() * 2 - 1) * r.of([1, 0.001, 30])),
  );
  put(
    'sums ' + i,
    { rate, chunks: chunks.map((c) => [...c]) },
    { down: [...downsample(chunks, rate)], rms: chunks.map((c) => rms(c)) },
  );
}

// Any order of things.
for (let seed = 1; seed <= 80; seed++) {
  const how = { rate: r.of([48000, 44100, 16000]), here: seed % 20 !== 0, worklet: r() < 0.6 };
  resetMic(how.rate, how.worklet, how.here);
  taken();
  const cap = createCapture();
  const steps = [];
  const out = [];
  for (let i = 0; i < 60; i++) {
    const s = r.of([
      ['open'], ['open'], ['answer', r.of(['yes', 'yes', 'yes', 'NotFoundError', 'NotAllowedError', 'OverconstrainedError', 'AbortError'])],
      ['begin'], ['begin'], ['end'], ['sound', r.of([0, 0.01, 0.3, 0.9]), r.of([128, 2048]), r.of([1, 5, 40, 90])], ['sound', 0.5, 128, 30], ['sound', 0.4, 2048, 200],
      ['decay', r.of([0.016, 0.1, 0.5])], ['decay', 0.016], ...(r() < 0.3 ? [['close']] : []),
    ]); // prettier-ignore
    steps.push(s);
    if (s[0] === 'open') void cap.open().then((ok) => say('open', ok));
    else if (s[0] === 'answer') answer(s[1]);
    else if (s[0] === 'sound') sound(s[1], s[2], s[3]);
    else if (s[0] === 'end') say(about(cap.end()));
    else cap[s[0]](s[1]);
    await settle();
    out.push({ log: taken(), state: cap.state, level: cap.level, holding: cap.holding, clip: clipSays() });
  }
  put('capture ' + seed, { ...how, steps }, out);
}

// One microphone, several listeners. The host is Unity's side, as Listener.cs is.
const host = {
  State: 'asking',
  Rate: 48000,
  left: 0,
  k: 0,
  Open: () => say('host opens'),
  Close: () => say('host closes'),
};
host.Read = (to) => {
  const n = Math.min(to.length, host.left);
  for (let i = 0; i < n; i++) to[i] = ((host.k++ * 37) % 101) / 50 - 1;
  host.left -= n;
  return n;
};
host.Said = () => null;
globalThis.hosts = { mic: host };
const bridge = await import('../../../../packages/unity/bridge/mic.ts');
for (let seed = 1; seed <= 60; seed++) {
  Object.assign(host, { State: 'asking', Rate: r.of([48000, 44100]), left: 0, k: 0 });
  taken();
  const streams = [];
  const steps = [];
  const out = [];
  for (let i = 0; i < 40; i++) {
    const s = r.of([
      ['ask'],
      ['ask'],
      ['state', r.of(['asking', 'on', 'on', 'on', 'none', 'denied'])],
      ['sound', r.of([100, 256, 2048, 5000, 8192, 20000])],
      ['sound', 800],
      ['tick'],
      ['tick'],
      ['tick'],
      ['tick'],
      ['stop', r.int(4)],
    ]);
    steps.push(s);
    if (s[0] === 'ask')
      void bridge.navigator.mediaDevices.getUserMedia().then(
        (stream) => {
          const id = streams.push(stream) - 1;
          const ctx = new bridge.AudioContext();
          const tap = ctx.createScriptProcessor(2048);
          say(`${id} on at ${ctx.sampleRate}`);
          tap.onaudioprocess = (e) => {
            const pcm = e.inputBuffer.getChannelData(0);
            say(`${id} hears ${pcm.length}: ${Math.round(pcm[0] * 50)} ${Math.round(pcm[2047] * 50)}`);
          };
          ctx.createMediaStreamSource(stream).connect(tap).connect(ctx.createGain()).connect(ctx.destination);
        },
        (e) => say('refused', e.name),
      );
    else if (s[0] === 'state') host.State = s[1];
    else if (s[0] === 'sound') host.left += s[1];
    else if (s[0] === 'tick') bridge.hearken();
    else streams[s[1]]?.getTracks().forEach((t) => t.stop());
    await settle();
    out.push({ log: taken(), live: streams.map((x) => x.getAudioTracks()[0].readyState === 'live') });
  }
  put('shared ' + seed, { rate: host.Rate, steps }, out);
  // Leave nothing open for the next one.
  host.State = 'none';
  bridge.hearken();
  await settle();
  for (const s of streams) s.getTracks()[0].stop();
}

// The player's voice.
const ids = ['hands', 'stop', 'ask:name'];
let most = 0;
for (const seed of SEEDS)
  for (let g = 0; g < 10; g++) {
    store.newCall();
    store.setReplayVoice('real');
    let now = 0;
    let t = 0;
    const steps = [];
    const out = [];
    for (let i = 0; i < 900; i++) {
      now += r.of(g ? [0, 10, 900, 4000, 4001] : [0, 10, 200]);
      t += r() * 0.05;
      const s = r.of([
        ['stage', r.of(ids)],
        ['stage', 'hands'],
        ['claim', 'hands'],
        ['claim', 'hands'],
        ['claim', r.of(ids)],
        ['for', r.of(ids), t - r() * 2],
        ['for', 'hands', t - r() * 0.1],
        ...(g && r() < 0.02 ? [['new'], ['delete']] : []),
        ['mode', r.of(['real', 'game', 'muted'])],
      ]);
      steps.push([now, t, ...s]);
      let back = null;
      if (s[0] === 'stage')
        store.stage(
          s[1],
          { samples: new Float32Array(3).fill(i), rate: 16000, seconds: i },
          `said ${i}`,
          now,
        );
      else if (s[0] === 'claim') back = store.claim(s[1], t, now);
      else if (s[0] === 'for') back = store.voiceFor(s[1], s[2]);
      else if (s[0] === 'new') store.newCall();
      else if (s[0] === 'delete') store.deleteAll();
      else store.setReplayVoice(s[1]);
      most = Math.max(most, store.saidCount());
      out.push([
        back && { id: back.id, t: back.t, heard: back.heard, seconds: back.clip.seconds },
        store.saidCount(),
        store.replayVoice(),
      ]);
    }
    put(`store ${seed} ${g}`, steps, out);
  }
if (most !== 60) throw Error('the store was never full');
