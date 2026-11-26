import * as THREE from 'three';
import { DT, emptyInput, isFinished, smartDefault, step, type PlayerInput, type World } from '@ci/sim';
import { createWheel } from './hud/wheel';
import { frameAt } from './video/frames';
import { surfaceAt, type SimEvent, type Vec3 } from '@ci/shared';
import { createFixedLoop } from './loop';
import { createCameraRig } from './camera/rig';
import { createChestRig } from './render/viewmodel';
import { createGore } from './render/gore';
import { createInput } from './input';
import { setListener, sfx } from './audio/sfx';
import { say, stopSpeech } from './audio/speech';
import { drawPlayHud } from './hud/hud';
import { speakerName } from './hud/draw';
import type { Caption } from './hud/draw';
import type { GameRenderer } from './render/renderer';
import type { WorldViews } from './views';
import { GORE_AMOUNT, type Settings } from './settings';

export type PlayDeps = {
  views: WorldViews;
  renderer: GameRenderer;
  settings: Settings;
  screen: HTMLCanvasElement;
};

/** One live call: sim stepping, input, chest camera, sound, gore, HUD. */
export function createPlay(d: PlayDeps) {
  const wheel = createWheel();
  // `world` is declared below; the hooks read it lazily.
  const input = createInput(d.screen, () => d.settings.sens, {
    wheel,
    world: () => world,
    smart: () => (world ? smartDefault(world) : null),
  });
  const rig = createCameraRig();
  const chest = createChestRig(d.views.camera);
  const gore = createGore(d.views.scene, () => GORE_AMOUNT[d.settings.gore]);
  let world: World | null = null;
  let seen = 0;
  let captions: Caption[] = [];
  let damage = 0;
  let flash = 0;
  let testInput: Partial<PlayerInput> = {};
  let stepPhase = 0;

  const loop = createFixedLoop(() => {
    if (!world || input.paused) return;
    step(world, { ...input.build(), ...testInput });
  });

  const caption = (who: string, text: string, dur: number) => {
    if (!world) return;
    captions.push({ who, text, until: world.t + dur });
    if (captions.length > 3) captions.shift();
  };

  const driverAt = (w: World): Vec3 => ({ ...w.driver.pos, y: 0.9 });
  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();

  function onEvent(w: World, e: SimEvent): void {
    switch (e.type) {
      case 'radio':
        sfx.radio(Math.min(6, e.text.length * 0.06));
        caption('DISPATCH', e.text, Math.max(4, e.text.length * 0.065));
        say(e.text, 'dispatch');
        break;
      case 'cmd':
        caption('YOU', e.text, 2.6);
        say(e.text, 'officer', true);
        break;
      case 'speak': {
        const civ = e.who === 'civilian' ? w.civilians.find((c) => c.id === e.civ) : undefined;
        caption(
          speakerName(e.who, civ?.name, w.incident.roles.driver.label),
          e.text,
          e.who === 'officer' ? 3.5 : 2.8,
        );
        const from = e.who === 'driver' ? w.driver.pos : civ?.pos;
        if (from) {
          const dd = Math.hypot(from.x - w.officer.pos.x, from.z - w.officer.pos.z);
          say(e.text, civ ? 'civilian' : 'driver', false, Math.min(1, 6 / Math.max(6, dd)));
        } else say(e.text, e.who === 'dispatch' ? 'dispatch' : 'officer');
        break;
      }
      case 'stab':
        if (e.hit) sfx.thud();
        else sfx.whiz();
        break;
      case 'civilianHit': {
        const c = w.civilians.find((x) => x.id === e.id);
        if (c) sfx.thud({ ...c.pos, y: 1 });
        break;
      }
      case 'shot':
        if (e.by === 'officer') {
          d.views.flashes.flash(chest.muzzleWorld(), 0);
          sfx.shot();
          flash = 1;
          input.kick(0.032 + Math.random() * 0.018, (Math.random() - 0.5) * 0.024);
        } else {
          const mz = d.views.driver.gun.localToWorld(new THREE.Vector3(0, -0.2, 0.03));
          d.views.flashes.flash(mz, 1);
          sfx.shot(mz);
          flash = Math.max(flash, 0.4);
          if (e.hit?.kind !== 'officer') sfx.whiz();
        }
        if (e.hit?.kind === 'driver') sfx.thud(e.hit.p);
        gore.applyEvent(e, d.views.driver);
        break;
      case 'taser':
        sfx.taser();
        gore.applyEvent({ ...e, a: chest.muzzleWorld() }, d.views.driver);
        break;
      case 'officerHit':
        damage = 1;
        sfx.thud();
        input.kick(0.05 + Math.random() * 0.07, (Math.random() - 0.5) * 0.2);
        break;
      case 'cuffed':
        sfx.cuff(driverAt(w));
        break;
      case 'reload':
        sfx.reload();
        break;
      case 'dryFire':
        sfx.click();
        break;
      case 'takedown':
        sfx.thud(driverAt(w));
        break;
      case 'door': {
        const dr = w.level.doors?.find((x) => x.id === e.id);
        if (dr) {
          const at = { ...dr.hinge, y: 1 };
          if (e.how === 'kick') sfx.kick(at);
          else sfx.door(at, dr.kind ?? 'door', e.open, e.how === 'peek');
        }
        break;
      }
      case 'doorLocked': {
        const dr = w.level.doors?.find((x) => x.id === e.id);
        sfx.locked(dr ? { ...dr.hinge, y: 1 } : undefined);
        break;
      }
      case 'down':
      case 'fall':
      case 'settled':
        gore.applyEvent(e, d.views.driver);
        break;
      default:
        break;
    }
  }

  return {
    input,
    wheel,
    gore,
    chest,
    get world() {
      return world;
    },
    set testInput(p: Partial<PlayerInput>) {
      testInput = p;
    },
    get testInput() {
      return testInput;
    },
    start(w: World): void {
      world = w;
      d.views.setCivilians(w.incident.civilians);
      seen = 0;
      captions = [];
      damage = 0;
      flash = 0;
      stepPhase = 0;
      testInput = {};
      gore.reset();
      loop.reset();
      stopSpeech();
      rig.reset(w.frames[0]?.officer ?? { ...w.officer, weapon: w.officer.weapon });
      input.begin(w.officer.yaw);
      input.showHelp = true;
    },
    stop(): void {
      input.end();
    },
    /** Steps the sim synchronously (tests). */
    advance(seconds: number): void {
      if (!world) return;
      const n = Math.round(seconds * 30);
      for (let i = 0; i < n; i++) step(world, { ...emptyInput(world), ...testInput });
    },
    /** Returns true when the call is over and the review should show. */
    frame(dt: number): boolean {
      const w = world;
      if (!w) return false;
      if (!input.paused) input.tick(dt);
      const alpha = loop.advance(dt);
      for (; seen < w.events.length; seen++) onEvent(w, w.events[seen]!);
      const n = w.frames.length;
      const f = n >= 2 ? frameAt(w.frames, w.frames[n - 2]!.t + alpha * DT) : w.frames[n - 1];
      if (f) {
        d.views.applyFrame(f);
        const r = rig.update(f.officer, input.paused ? 0 : dt);
        const cam = d.views.camera;
        cam.position.set(r.pos.x, r.pos.y, r.pos.z);
        cam.quaternion.set(...r.quat);
        fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
        up.set(0, 1, 0).applyQuaternion(cam.quaternion);
        setListener(cam.position, fwd, up);
        chest.set(
          f.officer.alive ? f.officer.weapon : 0,
          f.officer.aimBlend,
          f.officer.recoil,
          r.bobX * 0.6,
          r.bobY,
          f.officer.fl,
        );
        const prevPhase = stepPhase;
        stepPhase += Math.hypot(w.officer.vel.x, w.officer.vel.z) * dt * 2.3;
        if (Math.floor(prevPhase / Math.PI) !== Math.floor(stepPhase / Math.PI))
          sfx.step(surfaceAt(w.level, w.officer.pos.x, w.officer.pos.z));
        sfx.setEngine(
          Math.min(0.05, 0.05 / (1 + Math.hypot(w.officer.pos.x + 4.4, w.officer.pos.z + 3) * 0.25)),
        );
        d.views.level.strobe(w.t);
        gore.update(input.paused ? 0 : dt);
        d.views.flashes.update(dt);
        d.renderer.render(
          d.views.scene,
          cam,
          {
            damage,
            angVel: r.angVel,
            rollShutter: r.rollShutter,
            flash,
            recon: false,
            fade: w.officer.alive ? 0 : Math.min(0.7, w.officer.deathT / 5),
          },
          dt,
        );
        drawPlayHud(d.renderer.ctx, w, { captions, showHelp: input.showHelp, paused: input.paused, wheel });
      }
      damage = Math.max(0, damage - dt * 0.6);
      flash = Math.max(0, flash - dt * 10);
      if (input.showHelp && w.t > 14) input.showHelp = false;
      return isFinished(w);
    },
  };
}
export type Play = ReturnType<typeof createPlay>;
