"""bodies.py <study> [times a second]: where each body is and how it is held, into bodies.json.
RTMPose (Apache-2.0) finds 17 joints per person; MediaPipe's face tool (Apache-2.0) gives which way a visible face
points and what brows, eyes and mouth do. Only joints and numbers are kept, never a picture of a face.
Chest cameras cut people off, so each row says how much of the body was seen. The names for poses come from acts.tsv."""
import os, sys
import cv2, numpy as np
import mediapipe as mpi
from mediapipe.tasks import python as mp
from mediapipe.tasks.python import vision
from rtmlib import Body
from common import study_from_args

s = study_from_args(__doc__)
RATE = float(sys.argv[2]) if len(sys.argv) > 2 else 2
MODELS = os.environ.get('MEASURE_MODELS', os.path.expanduser('~/.cache/measure'))
body = Body(mode='lightweight', backend='onnxruntime', device='cpu')
face = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
    base_options=mp.BaseOptions(model_asset_path=os.path.join(MODELS, 'face_landmarker.task')),
    output_face_blendshapes=True, output_facial_transformation_matrixes=True, num_faces=2, min_face_detection_confidence=0.35))
J = ['nose', 'eyeL', 'eyeR', 'earL', 'earR', 'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR']
KEEP = ['jawOpen', 'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthPressLeft', 'mouthPucker', 'browDownLeft', 'browInnerUp', 'browOuterUpLeft', 'eyeBlinkLeft', 'eyeSquintLeft', 'eyeWideLeft']
rows = []
for t, img in s.frames(1 / RATE, 960):
    if any(x[0] <= t <= x[1] for x in s.cfg.get('hide', [])):
        pass  # joints only, nothing readable is stored
    h, w = img.shape[:2]
    pts, conf = body(img)
    people = []
    for p, c in zip(pts, conf):
        seen = c > 0.45
        if seen.sum() < 4:
            continue
        box = p[seen]
        people.append({'box': [round(float(v), 3) for v in (box[:, 0].min() / w, box[:, 1].min() / h, box[:, 0].max() / w, box[:, 1].max() / h)],
                       'joints': {J[i]: [round(float(p[i, 0] / w), 3), round(float(p[i, 1] / h), 3), round(float(c[i]), 2)] for i in range(17) if seen[i]}, 'seen': round(float(seen.mean()), 2)})
    people.sort(key=lambda q: -(q['box'][2] - q['box'][0]) * (q['box'][3] - q['box'][1]))
    row = {'t': t, 'people': people[:4]}
    # the face is small and in shade: look at a doubled picture
    r = face.detect(mpi.Image(image_format=mpi.ImageFormat.SRGB, data=cv2.cvtColor(cv2.resize(img, None, fx=1.6, fy=1.6), cv2.COLOR_BGR2RGB)))
    faces = []
    for k, M in enumerate(r.facial_transformation_matrixes):
        a = {b.category_name: b.score for b in r.face_blendshapes[k]}
        yaw = float(np.degrees(np.arctan2(M[0, 2], M[2, 2])))
        faces.append({'x': round(r.face_landmarks[k][1].x, 3), 'y': round(r.face_landmarks[k][1].y, 3), 'yaw': round(yaw), 'pitch': round(float(np.degrees(np.arcsin(np.clip(-M[1, 2], -1, 1))))),
                      'tilt': round(float(np.degrees(np.arctan2(M[1, 0], M[1, 1])))), 'face': {n: round(a.get(n, 0), 2) for n in KEEP}})
    if faces:
        row['faces'] = faces
    rows.append(row)
    if round(t * RATE) % 100 == 0:
        print(t, flush=True)
s.write('bodies.json', {'how': 'measured', 'rate': RATE, 'signs': 'x and y are parts of the picture from the top left; yaw 0 means the face points at the camera', 'rows': rows})
print(sum(bool(r['people']) for r in rows), 'of', len(rows), 'moments with a body;', sum('faces' in r for r in rows), 'with a readable face')
