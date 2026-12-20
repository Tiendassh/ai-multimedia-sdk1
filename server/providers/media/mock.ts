import type {
  AudioGenerationRequest,
  AudioProvider,
  ImageGenerationRequest,
  ImageProvider,
  MediaGenerationOutput,
  MediaProviderPublicInfo,
  VideoGenerationRequest,
  VideoProvider,
} from './types.ts';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if ((current + ' ' + word).trim().length <= maxChars) {
      current = (current + ' ' + word).trim();
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current.slice(0, maxChars));
  }
  return lines.length > 0 ? lines : ['(Sin prompt)'];
}

function delayStep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Trabajo cancelado.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Trabajo cancelado.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function createMockSvgBuffer(params: {
  title: string;
  subtitle: string;
  prompt: string;
  footer: string;
  width: number;
  height: number;
  accent: string;
}): Buffer {
  const w = Math.min(1024, Math.max(480, params.width));
  const h = Math.min(1024, Math.max(360, params.height));
  const lines = wrapText(params.prompt, 48, 4);
  const textEls = lines
    .map(
      (line, idx) =>
        `<text x="44" y="${Math.round(h * 0.48) + idx * 28}" fill="#0f172a" font-family="system-ui, sans-serif" font-size="18" font-weight="500">${escapeXml(line)}</text>`
    )
    .join('\n  ');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="#f8fafc"/>
  <rect x="20" y="20" width="${w - 40}" height="${h - 40}" rx="12" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
  <line x1="20" y1="88" x2="${w - 20}" y2="88" stroke="#e2e8f0" stroke-width="1"/>
  <rect x="44" y="42" width="10" height="10" rx="2" fill="${escapeXml(params.accent)}"/>
  <text x="64" y="53" fill="#0f172a" font-family="system-ui, sans-serif" font-size="14" font-weight="700">${escapeXml(params.title)}</text>
  <text x="44" y="132" fill="#475569" font-family="monospace" font-size="13">${escapeXml(params.subtitle)}</text>
  ${textEls}
  <line x1="44" y1="${h - 76}" x2="${w - 44}" y2="${h - 76}" stroke="#e2e8f0" stroke-width="1"/>
  <text x="44" y="${h - 46}" fill="#64748b" font-family="monospace" font-size="12">${escapeXml(params.footer)}</text>
</svg>`;
  return Buffer.from(svg, 'utf-8');
}

function createTestWavBuffer(durationSec: number, frequencyHz: number): Buffer {
  const sampleRate = 16000;
  const clampedDuration = Math.min(4, Math.max(1, durationSec));
  const numSamples = Math.floor(sampleRate * clampedDuration);
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // Byte rate
  buffer.writeUInt16LE(2, 32); // Block align
  buffer.writeUInt16LE(16, 34); // Bits per sample
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const envelope = Math.min(1, t * 20) * Math.min(1, (clampedDuration - t) * 20);
    // Gentle two-note chime indicating mock audio test
    const activeFreq = t < clampedDuration / 2 ? frequencyHz : frequencyHz * 1.25;
    const sample = Math.sin(2 * Math.PI * activeFreq * t) * 0.22 * envelope;
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buffer;
}

export class MockImageProvider implements ImageProvider {
  readonly id = 'mock-image';
  readonly mediaType = 'image' as const;
  readonly isMock = true;

  getPublicInfo(): MediaProviderPublicInfo {
    return {
      id: this.id,
      name: 'MOCK Imagen (Sin GPU)',
      mediaType: 'image',
      platform: 'mock',
      baseUrlConfigured: true,
      baseUrlPreview: 'local://mock-image-simulator',
      endpoint: '/internal/mock/image',
      hasApiKey: false,
      timeoutMs: 15000,
      status: 'ready',
      capabilities: ['prompt-positivo', 'prompt-negativo', 'dimensiones', 'seed', 'svg-ficha-prueba'],
      isMock: true,
      description: 'Genera una ficha SVG etiquetada como MOCK para validar el flujo sin simular una imagen fotográfica real.',
    };
  }

  updateConfig(): void {
    // MOCK interno no modifica URLs externas
  }

  async testConnection() {
    return {
      reachable: true,
      status: 'ready' as const,
      message: 'Simulador MOCK operativo en memoria (sin motor GPU real conectado).',
    };
  }

  async generateImage(
    jobId: string,
    req: ImageGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    onProgress(20);
    await delayStep(350, signal);
    onProgress(60);
    await delayStep(400, signal);
    onProgress(90);
    await delayStep(250, signal);

    const seed = req.seed ?? Math.floor(Math.random() * 999999);
    const buffer = createMockSvgBuffer({
      title: 'MOCK · Ficha de prueba de imagen (Sin GPU)',
      subtitle: `${req.width}×${req.height}px · Cantidad: ${req.count} · Seed: ${seed}`,
      prompt: req.prompt,
      footer: `Job ${jobId} · No se ejecutó un modelo real de difusión`,
      width: req.width,
      height: req.height,
      accent: '#0f766e',
    });

    return {
      mimeType: 'image/svg+xml',
      artifactBuffer: buffer,
      summary: 'Ficha SVG MOCK generada para validar el flujo de cola y previsualización (sin GPU conectada).',
      metadata: {
        isMock: true,
        width: req.width,
        height: req.height,
        count: req.count,
        seed,
        negativePrompt: req.negativePrompt ?? '',
      },
    };
  }
}

export class MockVideoProvider implements VideoProvider {
  readonly id = 'mock-video';
  readonly mediaType = 'video' as const;
  readonly isMock = true;

  getPublicInfo(): MediaProviderPublicInfo {
    return {
      id: this.id,
      name: 'MOCK Video (Sin GPU)',
      mediaType: 'video',
      platform: 'mock',
      baseUrlConfigured: true,
      baseUrlPreview: 'local://mock-video-simulator',
      endpoint: '/internal/mock/video',
      hasApiKey: false,
      timeoutMs: 25000,
      status: 'ready',
      capabilities: ['progreso-asincrono', 'duracion', 'resolucion', 'storyboard-mock'],
      isMock: true,
      description: 'Simula estados y progreso de un trabajo de video y entrega una ficha técnica SVG (no genera MP4 falso).',
    };
  }

  updateConfig(): void {
    // MOCK interno no modifica URLs externas
  }

  async testConnection() {
    return {
      reachable: true,
      status: 'ready' as const,
      message: 'Simulador MOCK de video disponible (no renderiza video real).',
    };
  }

  async generateVideo(
    jobId: string,
    req: VideoGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    for (const pct of [15, 35, 55, 78, 92]) {
      onProgress(pct);
      await delayStep(320, signal);
    }

    const buffer = createMockSvgBuffer({
      title: 'MOCK · Resumen de trabajo de video (Sin GPU)',
      subtitle: `Resolución: ${req.resolution} · Duración: ${req.durationSeconds}s`,
      prompt: req.prompt,
      footer: `Job ${jobId} · Archivo MP4 no generado porque no hay motor GPU conectado`,
      width: 800,
      height: 450,
      accent: '#1d4ed8',
    });

    return {
      mimeType: 'image/svg+xml',
      artifactBuffer: buffer,
      summary: 'Simulación de progreso completada. No se generó un archivo MP4 real porque no hay motor GPU conectado.',
      metadata: {
        isMock: true,
        resolution: req.resolution,
        durationSeconds: req.durationSeconds,
        hasReferenceImage: Boolean(req.referenceImageUrl),
      },
    };
  }
}

export class MockAudioProvider implements AudioProvider {
  readonly id = 'mock-audio';
  readonly mediaType = 'audio' as const;
  readonly isMock = true;

  getPublicInfo(): MediaProviderPublicInfo {
    return {
      id: this.id,
      name: 'MOCK Audio (Sin GPU)',
      mediaType: 'audio',
      platform: 'mock',
      baseUrlConfigured: true,
      baseUrlPreview: 'local://mock-audio-simulator',
      endpoint: '/internal/mock/audio',
      hasApiKey: false,
      timeoutMs: 15000,
      status: 'ready',
      capabilities: ['wav-tono-prueba', 'idioma', 'voz', 'cancelacion'],
      isMock: true,
      description: 'Genera una señal WAV breve de tonos de prueba para verificar el reproductor (no es síntesis TTS real).',
    };
  }

  updateConfig(): void {
    // MOCK interno no modifica URLs externas
  }

  async testConnection() {
    return {
      reachable: true,
      status: 'ready' as const,
      message: 'Simulador MOCK de audio disponible (señal WAV de tonos, sin voz TTS real).',
    };
  }

  async generateAudio(
    jobId: string,
    req: AudioGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    onProgress(25);
    await delayStep(300, signal);
    onProgress(70);
    await delayStep(300, signal);

    const freqByVoice = req.voice.toLowerCase().includes('masc') ? 293.66 : 392.0;
    const approxSec = Math.min(3, Math.max(1.2, req.text.length / 40));
    const wavBuffer = createTestWavBuffer(approxSec, freqByVoice);

    return {
      mimeType: 'audio/wav',
      artifactBuffer: wavBuffer,
      summary: 'Audio WAV de tonos de prueba generado para comprobar el reproductor (no es síntesis de voz TTS real).',
      metadata: {
        isMock: true,
        voice: req.voice,
        language: req.language,
        speed: req.speed ?? 1,
        jobId,
        durationSeconds: Number(approxSec.toFixed(2)),
        textLength: req.text.length,
      },
    };
  }
}
