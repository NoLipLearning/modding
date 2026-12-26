/** Records the screen canvas (watermark included) to a .webm file. */
/** Embedded pages (e.g. a published claude.ai page) block downloads, so the button would do nothing there. */
function isEmbedded(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function canExport(canvas: HTMLCanvasElement): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function' && !isEmbedded();
}

const TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

/** `sound`: what the player hears, or null when there is none to record. */
export function createExporter(canvas: HTMLCanvasElement, sound: () => MediaStream | null = () => null) {
  let rec: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  return {
    get active() {
      return rec !== null;
    },
    start(): void {
      if (rec || !canExport(canvas)) return;
      try {
        const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? 'video/webm';
        const tracks = [...canvas.captureStream(30).getTracks(), ...(sound()?.getAudioTracks() ?? [])];
        rec = new MediaRecorder(new MediaStream(tracks), { mimeType: type });
        chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
          a.download = 'paid-leave-pd-video.webm';
          document.body.append(a);
          a.click();
          chunks = [];
          setTimeout(() => {
            a.remove();
            URL.revokeObjectURL(a.href);
          }, 4000);
        };
        rec.start();
      } catch {
        rec = null;
      }
    },
    stop(): void {
      try {
        rec?.stop();
      } catch {
        /* already stopped */
      }
      rec = null;
    },
  };
}

/** Saves a blob as a file download; false when the page can't (embedded in another page). */
export function downloadBlob(blob: Blob, name: string): boolean {
  if (isEmbedded()) return false;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(a.href);
  }, 4000);
  return true;
}
