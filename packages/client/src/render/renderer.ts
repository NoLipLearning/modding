import * as THREE from 'three';
import type { QualityPreset } from '../quality';
import { createBodycamPass, type PostParams } from './bodycamPass';

/** Internal output resolution. The page canvas is this size and the browser scales it to the window. */
export const W = 1280;
export const H = 720;

export type GameRenderer = {
  gl: THREE.WebGLRenderer;
  ctx: CanvasRenderingContext2D;
  exposure: number;
  setQuality(preset: QualityPreset): void;
  resetExposure(): void;
  render(scene: THREE.Scene, camera: THREE.Camera, post: PostParams, dt: number): void;
  /**
   * Builds the shader programs the scene and the bodycam pass need, in parallel where the browser
   * can, so the first drawn frame does not stall on compiling them one after another.
   */
  prewarm(scene: THREE.Scene, camera: THREE.Camera): Promise<void>;
};

export function createRenderer(screen: HTMLCanvasElement, initial: QualityPreset): GameRenderer {
  screen.width = W;
  screen.height = H;
  const ctx = screen.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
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

  const self: GameRenderer = {
    gl,
    ctx,
    exposure: 1.6,
    setQuality(next) {
      preset = next;
      const w = Math.round(W * preset.renderScale);
      const h = Math.round(H * preset.renderScale);
      gl.setSize(w, h, false);
      rt.setSize(w, h);
      gl.shadowMap.enabled = preset.shadows;
      gl.shadowMap.needsUpdate = true;
    },
    async prewarm(scene, camera) {
      await Promise.all([gl.compileAsync(scene, camera), gl.compileAsync(pass.scene, pass.camera)]);
    },
    resetExposure() {
      self.exposure = 1.6;
      pass.resetExposure();
    },
    render(scene, camera, post, dt) {
      gl.setRenderTarget(rt);
      gl.render(scene, camera);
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
