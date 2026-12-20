import { joinEndpointUrl, validateExternalUrl } from '../../security/ssrf.ts';
import type { MediaType } from '../../repositories/interfaces.ts';
import type {
  AudioGenerationRequest,
  AudioProvider,
  ConnectionStatus,
  EnginePlatform,
  ImageGenerationRequest,
  ImageProvider,
  MediaGenerationOutput,
  MediaProviderConfig,
  MediaProviderPublicInfo,
  VideoGenerationRequest,
  VideoProvider,
} from './types.ts';

function previewBaseUrl(url: string): string {
  if (!url.trim()) return 'No configurada';
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return 'URL inválida';
  }
}

abstract class BaseExternalGpuProvider {
  readonly id: string;
  readonly mediaType: MediaType;
  readonly isMock = false;
  protected cfg: MediaProviderConfig;
  protected lastError = false;
  protected readonly description: string;

  constructor(cfg: MediaProviderConfig, description: string) {
    this.id = cfg.id;
    this.mediaType = cfg.mediaType;
    this.cfg = { ...cfg };
    this.description = description;
  }

  protected getStatus(): ConnectionStatus {
    if (!this.cfg.baseUrl.trim()) return 'not_configured';
    if (this.lastError) return 'error';
    return 'ready';
  }

  getPublicInfo(): MediaProviderPublicInfo {
    return {
      id: this.id,
      name: this.cfg.name,
      mediaType: this.cfg.mediaType,
      platform: this.cfg.platform,
      baseUrlConfigured: Boolean(this.cfg.baseUrl.trim()),
      baseUrlPreview: previewBaseUrl(this.cfg.baseUrl),
      endpoint: this.cfg.endpoint,
      hasApiKey: Boolean(this.cfg.apiKey?.trim()),
      timeoutMs: this.cfg.timeoutMs,
      status: this.getStatus(),
      capabilities: [...this.cfg.capabilities],
      isMock: false,
      description: this.description,
    };
  }

  updateConfig(
    patch: Partial<{
      name: string;
      platform: EnginePlatform;
      baseUrl: string;
      endpoint: string;
      apiKey?: string;
      timeoutMs: number;
    }>
  ): void {
    if (patch.baseUrl !== undefined && patch.baseUrl.trim() !== '') {
      const check = validateExternalUrl(patch.baseUrl);
      if (!check.valid) {
        throw new Error(`URL externa rechazada: ${check.reason}`);
      }
      this.cfg.baseUrl = check.normalizedUrl ?? patch.baseUrl.trim();
    } else if (patch.baseUrl === '') {
      this.cfg.baseUrl = '';
    }

    if (patch.name !== undefined) this.cfg.name = patch.name.trim() || this.cfg.name;
    if (patch.platform !== undefined) this.cfg.platform = patch.platform;
    if (patch.endpoint !== undefined) {
      this.cfg.endpoint = patch.endpoint.startsWith('/') ? patch.endpoint : `/${patch.endpoint}`;
    }
    if (patch.apiKey !== undefined) {
      this.cfg.apiKey = patch.apiKey.trim() || undefined;
    }
    if (patch.timeoutMs !== undefined) this.cfg.timeoutMs = patch.timeoutMs;
    this.lastError = false;
  }

  async testConnection() {
    if (!this.cfg.baseUrl.trim()) {
      return {
        reachable: false,
        status: 'not_configured' as const,
        message: 'URL base no configurada. Indicá el endpoint público de Colab, Kaggle o servidor GPU.',
      };
    }

    const check = validateExternalUrl(this.cfg.baseUrl);
    if (!check.valid || !check.normalizedUrl) {
      this.lastError = true;
      return {
        reachable: false,
        status: 'error' as const,
        message: check.reason || 'URL bloqueada por política de seguridad.',
      };
    }

    const healthUrl = joinEndpointUrl(check.normalizedUrl, '/health');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(8000, this.cfg.timeoutMs));

    try {
      const headers: Record<string, string> = {};
      if (this.cfg.apiKey) headers.Authorization = `Bearer ${this.cfg.apiKey}`;
      const res = await fetch(healthUrl, { method: 'GET', headers, signal: controller.signal });
      if (!res.ok) {
        this.lastError = true;
        return {
          reachable: false,
          status: 'error' as const,
          message: `El motor GPU respondió HTTP ${res.status} en /health.`,
        };
      }
      this.lastError = false;
      return {
        reachable: true,
        status: 'ready' as const,
        message: `Conexión verificada con ${this.cfg.name} (HTTP ${res.status}).`,
      };
    } catch {
      this.lastError = true;
      return {
        reachable: false,
        status: 'error' as const,
        message: 'No se pudo contactar al motor GPU externo (timeout o servidor apagado).',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  protected async dispatchRequest(
    body: Record<string, unknown>,
    onProgress: (progress: number) => void,
    externalSignal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    if (!this.cfg.baseUrl.trim()) {
      throw new Error(
        `El motor "${this.cfg.name}" no está configurado. Configuralo en Proveedores GPU o usá el proveedor MOCK.`
      );
    }

    const check = validateExternalUrl(this.cfg.baseUrl);
    if (!check.valid || !check.normalizedUrl) {
      throw new Error(`URL bloqueada: ${check.reason}`);
    }

    const targetUrl = joinEndpointUrl(check.normalizedUrl, this.cfg.endpoint);
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), this.cfg.timeoutMs);
    const onAbort = () => timeoutController.abort();
    externalSignal.addEventListener('abort', onAbort, { once: true });

    try {
      onProgress(20);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (this.cfg.apiKey) {
        headers.Authorization = `Bearer ${this.cfg.apiKey}`;
      }

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: timeoutController.signal,
      });

      onProgress(80);
      if (!response.ok) {
        this.lastError = true;
        throw new Error(`El motor GPU respondió HTTP ${response.status}.`);
      }

      const data = (await response.json()) as {
        mimeType?: string;
        artifactUrl?: string;
        summary?: string;
        metadata?: Record<string, unknown>;
      };
      this.lastError = false;

      if (data.artifactUrl) {
        const artifactCheck = validateExternalUrl(data.artifactUrl);
        if (!artifactCheck.valid) {
          throw new Error('La URL de salida devuelta por el motor externo no es válida o fue bloqueada.');
        }
      }

      return {
        mimeType: data.mimeType || 'application/json',
        artifactUrl: data.artifactUrl,
        summary: data.summary || `Trabajo completado por ${this.cfg.name}.`,
        metadata: {
          isMock: false,
          platform: this.cfg.platform,
          ...(data.metadata ?? {}),
        },
      };
    } finally {
      clearTimeout(timer);
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

export class ExternalImageGpuProvider extends BaseExternalGpuProvider implements ImageProvider {
  override readonly mediaType = 'image' as const;

  async generateImage(
    jobId: string,
    req: ImageGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    return this.dispatchRequest({ jobId, mediaType: 'image', ...req }, onProgress, signal);
  }
}

export class ExternalVideoGpuProvider extends BaseExternalGpuProvider implements VideoProvider {
  override readonly mediaType = 'video' as const;

  async generateVideo(
    jobId: string,
    req: VideoGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    return this.dispatchRequest({ jobId, mediaType: 'video', ...req }, onProgress, signal);
  }
}

export class ExternalAudioGpuProvider extends BaseExternalGpuProvider implements AudioProvider {
  override readonly mediaType = 'audio' as const;

  async generateAudio(
    jobId: string,
    req: AudioGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput> {
    return this.dispatchRequest({ jobId, mediaType: 'audio', ...req }, onProgress, signal);
  }
}
