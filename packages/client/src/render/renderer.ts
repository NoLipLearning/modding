import * as THREE from 'three';
import { drawnFrom } from './unseen';
import { drawScales, outputScale, type QualityPreset } from '../quality';
import { setBodyExposure } from './bodyLight';
import { createBodycamPass, type PostParams } from './bodycamPass';

/**
 * The picture's size in layout units: everything that draws on the page canvas (the HUD, the video
 * overlay) places things on a 1280x720 grid. The canvas itself holds `OUT` times as many pixels each
 * way, so text and the 3D picture are sharp on screens bigger than 720p.
 */
export const W = 1280;
export const H = 720;

/** Canvas pixels per layout unit on this page (fixed when the page loads). */
export const OUT = outputScale();

export type GameRenderer = {
  gl: THREE.WebGLRenderer;
  ctx: CanvasRenderingContext2D;
  exposure: number;
  /** Test only (`photo.ts`): the game goes on, but nothing is painted. */
  blind: boolean;
  setQuality(preset: QualityPreset): void;
  resetExposure(): void;
  render(scene: THREE.Scene, camera: THREE.Camera, post: PostParams, dt: number): void;
  /**
   * Builds the shader programs the scene and the bodycam pass need, in parallel where the browser
   * can, so the first drawn frame does not stall on compiling them one after another.
   */
  prewarm(scene: THREE.Scene, camera: THREE.Camera): Promise<void>;
  /** The next picture also builds what a person's shadow needs, which `gl.compile` leaves out. */
  warmShadows(): void;
};

/** A speck far under the ground that casts a shadow the way a body does (bent by bones). */
function shadowCaster(): THREE.SkinnedMesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
  // With normals, like a body: without them it would be another shader.
  geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const mesh = new THREE.SkinnedMesh(
    geo,
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  );
  const bone = new THREE.Bone();
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  mesh.position.y = -50;
  mesh.castShadow = true;
  // Wherever it is, it counts as in view of every lamp.
  mesh.frustumCulled = false;
  return mesh;
}

export function createRenderer(screen: HTMLCanvasElement, initial: QualityPreset): GameRenderer {
  screen.width = Math.round(W * OUT);
  screen.height = Math.round(H * OUT);
  const ctx = screen.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  // Everything drawn on the canvas from here on is placed in 1280x720 units.
  ctx.scale(OUT, OUT);
  const gl = new THREE.WebGLRenderer({
    antialias: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  gl.setPixelRatio(1);
  gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  gl.toneMapping = THREE.NoToneMapping;
  gl.shadowMap.type = THREE.PCFShadowMap;
  const rt = new THREE.WebGLRenderTarget(W, H, {
    type: THREE.HalfFloatType,
    // The flat daytime shadows (Low preset) mark pixels so overlapping shapes don't darken twice.
    stencilBuffer: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
  });
  // The outline pass reads scene depth.
  rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  const pass = createBodycamPass(rt.texture, rt.depthTexture, W, H);
  let preset = initial;
  const caster = shadowCaster();
  let warmCaster = false;

  const self: GameRenderer = {
    gl,
    ctx,
    exposure: 1.6,
    blind: false,
    setQuality(next) {
      preset = next;
      const s = drawScales(preset.renderScale, OUT);
      gl.setSize(Math.round(W * s.post), Math.round(H * s.post), false);
      rt.setSize(Math.round(W * s.scene), Math.round(H * s.scene));
      gl.shadowMap.enabled = preset.shadows;
      gl.shadowMap.needsUpdate = true;
    },
    async prewarm(scene, camera) {
      await Promise.all([gl.compileAsync(scene, camera), gl.compileAsync(pass.scene, pass.camera)]);
    },
    warmShadows() {
      warmCaster = true;
    },
    resetExposure() {
      self.exposure = 1.6;
      pass.resetExposure();
    },
    render(scene, camera, post, dt) {
      drawnFrom(camera);
      if (self.blind) {
        // What painting would have left behind for the next frame's hands and held things.
        scene.updateMatrixWorld();
        return;
      }
      setBodyExposure(self.exposure);
      gl.setRenderTarget(rt);
      if (warmCaster) scene.add(caster);
      gl.render(scene, camera);
      if (warmCaster) scene.remove(caster);
      warmCaster = false;
      self.exposure = pass.measureExposure(gl, self.exposure, dt);
      pass.setUniforms(post, self.exposure, preset.bloom);
      const persp = camera as THREE.PerspectiveCamera;
      pass.setDepth(persp.near, persp.far, rt.width, rt.height);
      gl.setRenderTarget(null);
      gl.render(pass.scene, pass.camera);
      ctx.drawImage(gl.domElement, 0, 0, W, H);
    },
  };
  self.setQuality(initial);
  return self;
}
