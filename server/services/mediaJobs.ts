import crypto from 'node:crypto';
import type {
  MediaJobRecord,
  MediaJobsRepository,
  MediaType,
} from '../repositories/interfaces.ts';
import type { MediaProviderRegistry } from '../providers/media/registry.ts';
import type {
  AudioGenerationRequest,
  ImageGenerationRequest,
  MediaGenerationOutput,
  VideoGenerationRequest,
} from '../providers/media/types.ts';

interface StoredArtifact {
  mimeType: string;
  buffer: Buffer;
}

export class MediaJobService {
  private readonly repo: MediaJobsRepository;
  private readonly registry: MediaProviderRegistry;
  private readonly controllers = new Map<string, AbortController>();
  private readonly artifacts = new Map<string, StoredArtifact>();

  constructor(repo: MediaJobsRepository, registry: MediaProviderRegistry) {
    this.repo = repo;
    this.registry = registry;
  }

  getArtifact(jobId: string): StoredArtifact | undefined {
    return this.artifacts.get(jobId);
  }

  async listJobs(limit = 50): Promise<MediaJobRecord[]> {
    return this.repo.list(limit);
  }

  async getJob(jobId: string): Promise<MediaJobRecord | null> {
    return this.repo.getById(jobId);
  }

  async createJob(params: {
    userId: string;
    type: MediaType;
    providerId: string;
    adultModeRequested: boolean;
    payload: Record<string, unknown>;
  }): Promise<MediaJobRecord> {
    const provider = this.registry.getById(params.providerId);
    if (!provider || provider.mediaType !== params.type) {
      throw new Error(
        `El proveedor "${params.providerId}" no es válido para trabajos de tipo "${params.type}".`
      );
    }

    const info = provider.getPublicInfo();
    const id = `job-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    const record: MediaJobRecord = {
      id,
      userId: params.userId,
      type: params.type,
      providerId: provider.id,
      providerName: info.name,
      isMock: provider.isMock,
      status: 'pending',
      progress: 0,
      adultModeRequested: params.adultModeRequested,
      requestPayload: params.payload,
      createdAt: now,
      updatedAt: now,
    };

    await this.repo.create(record);

    const controller = new AbortController();
    this.controllers.set(id, controller);

    // Ejecutar de forma asíncrona sin bloquear el POST /api/media/jobs
    setImmediate(() => {
      void this.runJob(id, params.type, provider.id, params.payload, controller);
    });

    return record;
  }

  private async runJob(
    id: string,
    type: MediaType,
    providerId: string,
    payload: Record<string, unknown>,
    controller: AbortController
  ): Promise<void> {
    if (controller.signal.aborted) {
      await this.repo.update(id, { status: 'cancelled', updatedAt: new Date().toISOString() });
      this.controllers.delete(id);
      return;
    }

    await this.repo.update(id, { status: 'processing', progress: 5 });

    const onProgress = (progress: number) => {
      const safePct = Math.max(0, Math.min(99, Math.round(progress)));
      void this.repo.update(id, { progress: safePct });
    };

    try {
      let output: MediaGenerationOutput;
      if (type === 'image') {
        const provider = this.registry.getImageProvider(providerId);
        if (!provider) throw new Error('Proveedor de imagen no disponible.');
        output = await provider.generateImage(
          id,
          payload as unknown as ImageGenerationRequest,
          onProgress,
          controller.signal
        );
      } else if (type === 'video') {
        const provider = this.registry.getVideoProvider(providerId);
        if (!provider) throw new Error('Proveedor de video no disponible.');
        output = await provider.generateVideo(
          id,
          payload as unknown as VideoGenerationRequest,
          onProgress,
          controller.signal
        );
      } else {
        const provider = this.registry.getAudioProvider(providerId);
        if (!provider) throw new Error('Proveedor de audio no disponible.');
        output = await provider.generateAudio(
          id,
          payload as unknown as AudioGenerationRequest,
          onProgress,
          controller.signal
        );
      }

      if (controller.signal.aborted) {
        await this.repo.update(id, { status: 'cancelled' });
        return;
      }

      let artifactUrl = output.artifactUrl;
      if (output.artifactBuffer) {
        this.artifacts.set(id, {
          mimeType: output.mimeType,
          buffer: output.artifactBuffer,
        });
        artifactUrl = `/api/media/jobs/${id}/artifact`;
      }

      await this.repo.update(id, {
        status: 'completed',
        progress: 100,
        completedAt: new Date().toISOString(),
        result: {
          mimeType: output.mimeType,
          artifactUrl,
          summary: output.summary,
          metadata: output.metadata,
        },
      });
    } catch (err) {
      const isAbort =
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError');

      if (isAbort) {
        await this.repo.update(id, {
          status: 'cancelled',
          error: 'Trabajo cancelado por el usuario.',
        });
      } else {
        const message =
          err instanceof Error ? err.message : 'Error inesperado al ejecutar el trabajo multimedia.';
        await this.repo.update(id, {
          status: 'failed',
          error: message,
        });
      }
    } finally {
      this.controllers.delete(id);
    }
  }

  async cancelJob(jobId: string): Promise<MediaJobRecord | null> {
    const current = await this.repo.getById(jobId);
    if (!current) return null;

    if (current.status === 'completed' || current.status === 'failed' || current.status === 'cancelled') {
      return current;
    }

    const controller = this.controllers.get(jobId);
    if (controller) {
      controller.abort();
      this.controllers.delete(jobId);
    }

    return this.repo.update(jobId, {
      status: 'cancelled',
      error: 'Trabajo cancelado por el usuario.',
    });
  }
}
