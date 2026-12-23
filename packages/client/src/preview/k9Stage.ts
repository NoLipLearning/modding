import * as THREE from 'three';
/** Plain light, no tone mapping: how the game shades its people. */
export function pupStage(el: HTMLElement, w: number, h: number, ratio = 2, bg = 0x9fc24a) {
  const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(ratio);
  R.setSize(w, h);
  el.append(R.domElement);
  R.shadowMap.enabled = true;
  const S = new THREE.Scene();
  S.background = new THREE.Color(bg);
  S.add(new THREE.HemisphereLight(0xffffff, 0xb0a890, 2.0));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.4);
  key.position.set(1.8, 3.2, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.02;
  const c = key.shadow.camera;
  c.left = -3;
  c.right = 3;
  c.top = 2.5;
  c.bottom = -2;
  S.add(key);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.ShadowMaterial({ opacity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  S.add(floor);
  return { R, S, cam: new THREE.PerspectiveCamera(26, w / h, 0.05, 60) };
}
