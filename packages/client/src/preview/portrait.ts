// PREVIEW ONLY: renders one portrait per character for the voice cast sheet (tools/cast-portraits.mjs).
// Each character is drawn with the look the game gives them (callLooks, one fixed seed), into
// window.__shots[id] as a WebP data URL. Open /portrait.html?ids=a,b to see them one by one.
import * as THREE from 'three';
import { callLooks, POSES, rollLook, type Look } from '@ci/sim';
import { CATALOG } from '../content';
import { CREW_LOOKS } from '../render/fireCrewKit';
import { createHumanView, type HumanColors } from '../render/humanView';

type Spec = { id: string; look?: { incident: string; who: string; seed: number }; group: string };

const W = 360;
const H = 440;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x24303f);
scene.add(new THREE.HemisphereLight(0xffffff, 0x4a5058, 1.6));
const sun = new THREE.DirectionalLight(0xfff2dd, 2.6);
sun.position.set(2, 4, 6);
scene.add(sun);
const rim = new THREE.DirectionalLight(0x9fc4ff, 1.2);
rim.position.set(-3, 2, -3);
scene.add(rim);
const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 50);
cam.position.set(0.35, 1.25, 4.2);
cam.lookAt(0, 1.0, 0);

const OFFICER: HumanColors = { skin: 0xd9a47c, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x3a2a1c, vest: true };
const MEDIC: HumanColors = {
  skin: 0x8d5a3b,
  top: 0xe8e8e8,
  bottom: 0x2a3550,
  hair: 0x1a1410,
  outfit: 'polo',
};
const DEPT: Record<string, HumanColors> = {
  officer: OFFICER,
  dale: { ...OFFICER, skin: 0xe0b08a, hair: 0x8a6a40, build: 'heavy' } as HumanColors,
  dozer: { ...OFFICER, skin: 0x6b4430, hair: 0x202020, build: 'heavy', hat: 'cap' } as HumanColors,
  'radio-units': { ...OFFICER, skin: 0xc8946a, hair: 0x2a1a10 },
  medic: MEDIC,
};

function lookFor(s: Spec): HumanColors | null {
  if (DEPT[s.id]) return DEPT[s.id]!;
  const crew = /^b-fire-(\d+)$/.exec(s.id);
  if (crew) return CREW_LOOKS[Number(crew[1])] ?? null;
  if (!s.look) return null;
  const { incident, who, seed } = s.look;
  if (who.startsWith('walkon:')) {
    const id = who.slice(7);
    const w = CATALOG.incidents
      .flatMap((i) => i.civilians ?? [])
      .find((c) => c.id === id && c.chance !== undefined);
    return { ...rollLook(seed, 'civ:' + id), ...(w?.sex && { sex: w.sex }) } as HumanColors;
  }
  const inc = CATALOG.incidents.find((i) => i.id === incident);
  if (!inc) return rollLook(seed, 'driver') as HumanColors;
  const looks = callLooks(inc, seed);
  if (who === 'driver') return looks.driver as HumanColors;
  if (who.startsWith('civ:')) {
    const i = (inc.civilians ?? []).findIndex((c) => c.id === who.slice(4));
    const l: Look | undefined = looks.civilians[i];
    return (l ?? rollLook(seed, who)) as HumanColors;
  }
  return looks.driver as HumanColors;
}

const shots: Record<string, string> = {};
(window as unknown as { __shots: typeof shots }).__shots = shots;

async function run(): Promise<void> {
  const specs: Spec[] = (await (await fetch('./cast/cast.json')).json()).characters;
  const want = new URLSearchParams(location.search).get('ids')?.split(',');
  for (const s of specs) {
    if (want && !want.includes(s.id)) continue;
    const c = lookFor(s);
    if (!c) continue;
    // A traffic-stop personality gets its own roll, so the eight of them don't share one face.
    const look = s.group === 'stop' ? (rollLook(s.look!.seed, 'driver') as HumanColors) : c;
    if (s.group === 'stop') look.sex = 'm';
    const v = createHumanView(look, scene);
    v.root.rotation.y = 0.32;
    v.applyPose(POSES.idle);
    for (let n = 0; n < 4; n++) {
      v.update(100 + n / 30);
      renderer.render(scene, cam);
      await new Promise((r) => requestAnimationFrame(r));
    }
    shots[s.id] = renderer.domElement.toDataURL('image/webp', 0.82);
    scene.remove(v.root);
  }
  document.title = 'ready';
}
void run();
