import os,sys,time,random,contextlib,hashlib,shutil,threading,traceback,json,csv,re
from pathlib import Path
root=Path(os.getenv('PD_VOX',r'D:\PaidLeaveVoices\Vox2'))
home=Path(__file__).resolve().parent
out=home/'Output'
out.mkdir(exist_ok=True)
os.environ.update(HF_HOME=str(root/'hf'),HF_HUB_CACHE=str(root/'hf/hub'),HF_HUB_OFFLINE='1',TORCH_HOME=str(root/'torch'),TQDM_DISABLE='1',NUMBA_CACHE_DIR=str(out/'numba'))
(out/'numba').mkdir(exist_ok=True)
def log(msg):
 msg=time.strftime('%H:%M:%S ')+msg
 print(msg,flush=True)
 with open(out/'progress.log','a',encoding='utf8') as f:print(msg,file=f)
def init():
 global np,sf
 import numpy as np,soundfile as sf
def valid(p):
 try:
  with sf.SoundFile(p) as f:
   if f.channels!=1 or f.samplerate!=48000 or not 0.18<f.frames/48000<90:return False
   a=f.read(dtype='float32')
   return np.isfinite(a).all() and np.max(abs(a))>.003
 except (OSError,ValueError,RuntimeError):return False
def save(p,a):
 p.parent.mkdir(exist_ok=True,parents=True)
 if not np.isfinite(a).all():raise ValueError('nonfinite samples')
 tmp=p.with_suffix('.part.wav')
 sf.write(tmp,a,48000,subtype='PCM_16')
 if not valid(tmp):raise ValueError('short, silent or corrupt take')
 tmp.replace(p)
def lock():
 global handle
 import msvcrt
 handle=open(out/'batch.lock','a+b')
 handle.seek(0)
 try:msvcrt.locking(handle.fileno(),msvcrt.LK_NBLCK,1)
 except OSError:raise SystemExit('A Studio batch is already active.')
def load():
 global torch,model
 import torch
 if not torch.cuda.is_available():raise SystemExit('CUDA missing. Check the NVIDIA driver and Vox2 environment.')
 log(f'Loading local VoxCPM2 on {torch.cuda.get_device_name(0)}, {torch.cuda.mem_get_info()[0]//1048576} MiB free')
 from voxcpm import VoxCPM
 model=VoxCPM.from_pretrained('openbmb/VoxCPM2',load_denoiser=False,local_files_only=True,optimize=False,device='cuda')
 if model.tts_model.sample_rate!=48000:raise RuntimeError('Expected 48 kHz model')
def take(p,t,ref=None):
 if shutil.disk_usage(out).free<2e9:raise SystemExit('Less than 2 GB free. Free space then resume.')
 for i in range(2):
  try:
   seed=(int(hashlib.sha256((p.stem+t).encode()).hexdigest()[:8],16)+i)%2**32
   torch.manual_seed(seed);random.seed(seed);np.random.seed(seed)
   with torch.inference_mode(),open(os.devnull,'w') as dev,contextlib.redirect_stderr(dev):
    a=np.asarray(model.generate(text=t,reference_wav_path=str(ref) if ref else None,cfg_value=2.0,inference_timesteps=10)).squeeze()
   save(p,a)
   return
  except Exception as e:
   log(f'Attempt {i+1} failed {p.name}: {e}')
   torch.cuda.empty_cache()
   if i:raise
