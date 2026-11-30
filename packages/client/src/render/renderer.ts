import * as THREE from 'three';
import { QUALITY, type Quality } from '../quality';
import { createBodycamPass, type PostParams } from './bodycamPass';

/** Internal output resolution. The page canvas is this size and the browser scales it to the window. */
export const W = 1280;
export const H = 720;

export type GameRenderer = {
  gl: THREE.WebGLRenderer;
  ctx: CanvasRenderingContext2D;
  exposure: number;
  setQuality(q: Quality): void;
  resetExposure(): void;
  render(scene: THREE.Scene, camera: THREE.Camera, post: PostParams, dt: number): void;
};

export function createRenderer(screen: HTMLCanvasElement, quality: Quality): GameRenderer {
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
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
  });
  // The outline pass reads scene depth.
  rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
  const pass = createBodycamPass(rt.texture, rt.depthTexture, W, H);
  let preset = QUALITY[quality];

  const self: GameRenderer = {
    gl,
    ctx,
    exposure: 1.6,
    setQuality(q) {
      preset = QUALITY[q];
      const w = Math.round(W * preset.renderScale);
      const h = Math.round(H * preset.renderScale);
      gl.setSize(w, h, false);
      rt.setSize(w, h);
      gl.shadowMap.enabled = preset.shadows;
      gl.shadowMap.needsUpdate = true;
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
  self.setQuality(quality);
  return self;
}

export function shadowMapSize(q: Quality): number {
  return QUALITY[q].shadowMap;
}
