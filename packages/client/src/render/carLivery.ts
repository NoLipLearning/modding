import * as THREE from 'three';

/** Canvas pictures for the patrol car's doors, roof and trunk, drawn once and shared. */

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const HEAVY = 'Impact, "Arial Black", "Helvetica Neue", sans-serif';

/** The front door: the shield and the department's name. White ground to match the door paint. */
export function doorFrontTex(): THREE.CanvasTexture {
  return canvasTex(512, 256, (x) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 512, 256);
    // Shield badge: gold, navy edge, a little pause symbol on it.
    x.beginPath();
    x.moveTo(30, 36);
    x.lineTo(150, 36);
    x.lineTo(150, 120);
    x.quadraticCurveTo(150, 190, 90, 222);
    x.quadraticCurveTo(30, 190, 30, 120);
    x.closePath();
    x.fillStyle = '#f2b61c';
    x.fill();
    x.lineWidth = 9;
    x.strokeStyle = '#142a66';
    x.stroke();
    x.fillStyle = '#142a66';
    x.fillRect(66, 80, 20, 78);
    x.fillRect(96, 80, 20, 78);
    x.textAlign = 'left';
    x.fillStyle = '#10131c';
    x.font = `54px ${HEAVY}`;
    x.fillText('PAID LEAVE', 170, 98);
    x.font = `44px ${HEAVY}`;
    x.fillStyle = '#1a3f9a';
    x.fillText('POLICE DEPT.', 172, 154);
    x.fillStyle = '#10131c';
    x.fillRect(170, 174, 320, 5);
    x.font = 'bold 24px "Arial Black", sans-serif';
    x.fillText('SERVING  •  SNOOZING', 170, 212);
  });
}

/** The rear door: the motto. */
export function doorRearTex(): THREE.CanvasTexture {
  return canvasTex(512, 256, (x) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 512, 256);
    x.textAlign = 'center';
    x.fillStyle = '#10131c';
    x.font = `italic bold 58px Georgia, "Times New Roman", serif`;
    x.fillText('To Protect', 256, 84);
    x.fillStyle = '#1a3f9a';
    x.fillText('and Pause', 256, 150);
    x.fillStyle = '#10131c';
    x.font = 'bold 24px "Arial Black", sans-serif';
    x.fillText('EMERGENCIES: PLEASE HOLD', 256, 214);
  });
}

const unitCache = new Map<string, THREE.CanvasTexture>();
/** The unit number, big and white on black, for the roof and the trunk lid. */
export function unitTex(unit: string): THREE.CanvasTexture {
  let t = unitCache.get(unit);
  if (!t) {
    t = canvasTex(256, 256, (x) => {
      x.fillStyle = '#101216';
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = `200px ${HEAVY}`;
      x.fillText(unit, 128, 138, 240);
    });
    unitCache.set(unit, t);
  }
  return t;
}
