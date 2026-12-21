#!/usr/bin/env bash
# Paid Leave PD: set up a rented graphics card (RunPod, Vast.ai, any Linux machine with an NVIDIA card)
# and start the Voice Studio on it. Run from the unpacked zip:
#   cd /workspace && unzip -oq paid-leave-voices-*.zip -d paidleave && bash paidleave/tools/voice-studio/rent-setup.sh
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
export PD_VOX="$ROOT/vox" PD_VOICE_OUT="$ROOT/out" PD_LOCAL_LINES=1 HF_HOME="$ROOT/vox/hf" PYTHONUNBUFFERED=1
echo "== 1/3 Installing the audio tools (a minute)"
if ! command -v ffmpeg >/dev/null; then
  (apt-get update -qq && apt-get install -y -qq ffmpeg unzip) >/dev/null 2>&1 || echo "Could not install ffmpeg; clips will not encode."
fi
echo "== 2/3 Installing VoxCPM2 (a few minutes)"
# torch is held at 2.5-2.8: newer torch drops torch.jit.script, which VoxCPM 2.0.3 still uses.
pip install -q "voxcpm==2.0.3" "torch>=2.5,<2.9" "torchaudio>=2.5,<2.9" soundfile faster-whisper huggingface_hub
echo "== 3/3 Downloading the voice model (about 5 GB)"
python -c "from huggingface_hub import snapshot_download; snapshot_download('openbmb/VoxCPM2')"
nvidia-smi --query-gpu=name,memory.total --format=csv,noheader || true
echo "== Starting the Voice Studio. Open the link below in your browser."
exec python -u tools/voice-studio/studio.py --rented --out "$PD_VOICE_OUT"
