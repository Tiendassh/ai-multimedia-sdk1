import { config } from '../../config.ts';
import type { MediaType } from '../../repositories/interfaces.ts';
import {
  ExternalAudioGpuProvider,
  ExternalImageGpuProvider,
  ExternalVideoGpuProvider,
} from './externalGpu.ts';
import { MockAudioProvider, MockImageProvider, MockVideoProvider } from './mock.ts';
import type {
  AudioProvider,
  BaseMediaProvider,
  EnginePlatform,
  ImageProvider,
  MediaProviderPublicInfo,
  VideoProvider,
} from './types.ts';

export class MediaProviderRegistry {
  private readonly imageProviders = new Map<string, ImageProvider>();
  private readonly videoProviders = new Map<string, VideoProvider>();
  private readonly audioProviders = new Map<string, AudioProvider>();

  constructor() {
    const mockImage = new MockImageProvider();
    const mockVideo = new MockVideoProvider();
    const mockAudio = new MockAudioProvider();
    this.imageProviders.set(mockImage.id, mockImage);
    this.videoProviders.set(mockVideo.id, mockVideo);
    this.audioProviders.set(mockAudio.id, mockAudio);

    const extImage = new ExternalImageGpuProvider(
      {
        id: 'gpu-image',
        name: 'Motor GPU Imagen (Externo)',
        mediaType: 'image',
        platform: 'google-colab',
        baseUrl: config.IMAGE_GPU_BASE_URL,
        endpoint: config.IMAGE_GPU_ENDPOINT,
        apiKey: config.IMAGE_GPU_API_KEY,
        timeoutMs: config.IMAGE_GPU_TIMEOUT_MS,
        capabilities: ['txt2img', 'negative-prompt', 'seed', 'external-rest'],
        isMock: false,
      },
      'Conecta un notebook de Google Colab, Kaggle o servidor GPU propio compatible con POST JSON.'
    );

    const extVideo = new ExternalVideoGpuProvider(
      {
        id: 'gpu-video',
        name: 'Motor GPU Video (Externo)',
        mediaType: 'video',
        platform: 'kaggle',
        baseUrl: config.VIDEO_GPU_BASE_URL,
        endpoint: config.VIDEO_GPU_ENDPOINT,
        apiKey: config.VIDEO_GPU_API_KEY,
        timeoutMs: config.VIDEO_GPU_TIMEOUT_MS,
        capabilities: ['txt2video', 'img2video', 'resolution', 'external-rest'],
        isMock: false,
      },
      'Conecta un motor externo de generación de video alojado fuera de Render.'
    );

    const extAudio = new ExternalAudioGpuProvider(
      {
        id: 'gpu-audio',
        name: 'Motor GPU Audio / TTS (Externo)',
        mediaType: 'audio',
        platform: 'external-gpu',
        baseUrl: config.AUDIO_GPU_BASE_URL,
        endpoint: config.AUDIO_GPU_ENDPOINT,
        apiKey: config.AUDIO_GPU_API_KEY,
        timeoutMs: config.AUDIO_GPU_TIMEOUT_MS,
        capabilities: ['tts', 'voice-selection', 'multilingual', 'external-rest'],
        isMock: false,
      },
      'Conecta un motor TTS o de síntesis de audio externo mediante HTTP/HTTPS.'
    );

    this.imageProviders.set(extImage.id, extImage);
    this.videoProviders.set(extVideo.id, extVideo);
    this.audioProviders.set(extAudio.id, extAudio);
  }

  getById(id: string): BaseMediaProvider | undefined {
    return (
      this.imageProviders.get(id) ??
      this.videoProviders.get(id) ??
      this.audioProviders.get(id)
    );
  }

  getImageProvider(id: string): ImageProvider | undefined {
    return this.imageProviders.get(id);
  }

  getVideoProvider(id: string): VideoProvider | undefined {
    return this.videoProviders.get(id);
  }

  getAudioProvider(id: string): AudioProvider | undefined {
    return this.audioProviders.get(id);
  }

  listInfo(mediaType?: MediaType): MediaProviderPublicInfo[] {
    const all: BaseMediaProvider[] = [
      ...this.imageProviders.values(),
      ...this.videoProviders.values(),
      ...this.audioProviders.values(),
    ];
    const filtered = mediaType ? all.filter((p) => p.mediaType === mediaType) : all;
    return filtered.map((p) => p.getPublicInfo());
  }

  updateProvider(
    id: string,
    patch: Partial<{
      name: string;
      platform: EnginePlatform;
      baseUrl: string;
      endpoint: string;
      apiKey?: string;
      timeoutMs: number;
    }>
  ): MediaProviderPublicInfo {
    const provider = this.getById(id);
    if (!provider) {
      throw new Error(`Proveedor multimedia no encontrado: ${id}`);
    }
    if (provider.isMock) {
      throw new Error('El proveedor MOCK interno no admite edición de URL externa.');
    }
    provider.updateConfig(patch);
    return provider.getPublicInfo();
  }
}
