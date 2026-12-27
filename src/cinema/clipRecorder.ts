export interface RecordedClipResult {
  blob: Blob;
  url: string;
  extension: string;
  mimeType: string;
  durationSec: number;
}

function pickBestMimeType(): { mimeType: string; extension: string } {
  const candidates: { mimeType: string; extension: string }[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

/**
 * Captures the pure Three.js WebGL canvas (zero HTML HUD clutter) at 60 FPS
 * into a downloadable cinematic video clip, optionally muxed with Web Audio clockwork sound.
 */
export class CinemaClipRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;
  private startMs = 0;
  private format = { mimeType: 'video/webm', extension: 'webm' };
  private recording = false;

  public isRecording(): boolean {
    return this.recording;
  }

  public getElapsedSeconds(): number {
    if (!this.recording) return 0;
    return (performance.now() - this.startMs) / 1000;
  }

  public start(canvas: HTMLCanvasElement, audioStream?: MediaStream | null): boolean {
    if (this.recording) return false;
    if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      return false;
    }

    const canvasStream = canvas.captureStream(60);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (audioStream) {
      for (const t of audioStream.getAudioTracks()) {
        tracks.push(t);
      }
    }
    this.stream = new MediaStream(tracks);
    this.format = pickBestMimeType();
    this.chunks = [];

    try {
      this.recorder = new MediaRecorder(this.stream, {
        mimeType: this.format.mimeType,
        videoBitsPerSecond: 8_000_000,
      });
    } catch {
      this.recorder = new MediaRecorder(this.stream);
    }

    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.chunks.push(ev.data);
      }
    };

    this.startMs = performance.now();
    this.recording = true;
    this.recorder.start(200);
    return true;
  }

  public stop(): Promise<RecordedClipResult | null> {
    if (!this.recorder || !this.recording) {
      return Promise.resolve(null);
    }

    const rec = this.recorder;
    const durationSec = Math.max(0.5, (performance.now() - this.startMs) / 1000);
    const { mimeType, extension } = this.format;

    return new Promise((resolve) => {
      rec.onstop = () => {
        this.recording = false;
        this.cleanupTracks();
        if (this.chunks.length === 0) {
          resolve(null);
          return;
        }
        const blob = new Blob(this.chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        this.chunks = [];
        resolve({ blob, url, extension, mimeType, durationSec });
      };
      try {
        rec.stop();
      } catch {
        this.recording = false;
        this.cleanupTracks();
        resolve(null);
      }
    });
  }

  public cancel(): void {
    if (this.recorder && this.recording) {
      this.recorder.onstop = null;
      try {
        this.recorder.stop();
      } catch {
        // ignore stop errors on cancel
      }
    }
    this.recording = false;
    this.chunks = [];
    this.cleanupTracks();
  }

  private cleanupTracks(): void {
    if (this.stream) {
      // Stop canvas capture video tracks cleanly; keep shared AudioContext tracks alive
      this.stream.getVideoTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.recorder = null;
  }
}
