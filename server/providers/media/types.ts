import type { MediaType } from '../../repositories/interfaces.ts';

export type EnginePlatform = 'mock' | 'google-colab' | 'kaggle' | 'external-gpu' | 'custom-http';
export type ConnectionStatus = 'ready' | 'not_configured' | 'error';

export interface MediaProviderConfig {
  id: string;
  name: string;
  mediaType: MediaType;
  platform: EnginePlatform;
  baseUrl: string;
  endpoint: string;
  apiKey?: string;
  timeoutMs: number;
  capabilities: string[];
  isMock: boolean;
}

export interface MediaProviderPublicInfo {
  id: string;
  name: string;
  mediaType: MediaType;
  platform: EnginePlatform;
  baseUrlConfigured: boolean;
  baseUrlPreview: string;
  endpoint: string;
  hasApiKey: boolean;
  timeoutMs: number;
  status: ConnectionStatus;
  capabilities: string[];
  isMock: boolean;
  description: string;
}

export interface MediaGenerationOutput {
  mimeType: string;
  artifactBuffer?: Buffer;
  artifactUrl?: string;
  summary: string;
  metadata: Record<string, unknown>;
}

export interface ImageGenerationRequest {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  count: number;
  seed?: number;
  extraParams?: Record<string, unknown>;
}

export interface VideoGenerationRequest {
  prompt: string;
  referenceImageUrl?: string;
  durationSeconds: number;
  resolution: string;
  extraParams?: Record<string, unknown>;
}

export interface AudioGenerationRequest {
  text: string;
  voice: string;
  language: string;
  speed?: number;
  extraParams?: Record<string, unknown>;
}

export interface BaseMediaProvider {
  readonly id: string;
  readonly mediaType: MediaType;
  readonly isMock: boolean;
  getPublicInfo(): MediaProviderPublicInfo;
  updateConfig(patch: Partial<Pick<MediaProviderConfig, 'name' | 'platform' | 'baseUrl' | 'endpoint' | 'apiKey' | 'timeoutMs'>>): void;
  testConnection(): Promise<{ reachable: boolean; status: ConnectionStatus; message: string }>;
}

export interface ImageProvider extends BaseMediaProvider {
  readonly mediaType: 'image';
  generateImage(
    jobId: string,
    req: ImageGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput>;
}

export interface VideoProvider extends BaseMediaProvider {
  readonly mediaType: 'video';
  generateVideo(
    jobId: string,
    req: VideoGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput>;
}

export interface AudioProvider extends BaseMediaProvider {
  readonly mediaType: 'audio';
  generateAudio(
    jobId: string,
    req: AudioGenerationRequest,
    onProgress: (progress: number) => void,
    signal: AbortSignal
  ): Promise<MediaGenerationOutput>;
}
