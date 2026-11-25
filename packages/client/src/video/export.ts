/** Records the screen canvas (watermark included) to a .webm file. */
export function canExport(canvas: HTMLCanvasElement): boolean {
  return typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
}

export function createExporter(canvas: HTMLCanvasElement) {
  let rec: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  return {
    get active() {
      return rec !== null;
    },
    start(): void {
      if (rec || !canExport(canvas)) return;
      try {
        const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
        rec = new MediaRecorder(canvas.captureStream(30), { mimeType: type });
        chunks = [];
        rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        rec.onstop = () => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
          a.download = 'critical-incident-video.webm';
          document.body.append(a);
          a.click();
          setTimeout(() => a.remove(), 1000);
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
