export type NavSection =
  | 'dashboard'
  | 'chat'
  | 'prompts'
  | 'image'
  | 'video'
  | 'audio'
  | 'gpu'
  | 'api'
  | 'status';

export interface AuthStatus {
  envConfigured: boolean;
  claimed: boolean;
  needsFirstRunSetup: boolean;
  authRequired: boolean;
  activeSessions: number;
}

export interface HealthResponse {
  status: string;
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  persistence: {
    adapter: string;
    connected: boolean;
    supabaseActive: boolean;
  };
  mockProvidersReady: boolean;
}

export interface ChatProviderInfo {
  id: string;
  name: string;
  kind: 'mock' | 'openai-compatible' | 'openrouter' | 'ollama' | 'custom';
  configured: boolean;
  supportsStreaming: boolean;
  supportsCancellation: boolean;
  isMock: boolean;
  defaultModel: string;
  models: string[];
  status: 'ready' | 'not_configured';
  description: string;
  hasApiKey: boolean;
  baseUrlConfigured: boolean;
}

export type MediaType = 'image' | 'video' | 'audio';
export type MediaJobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type EnginePlatform = 'mock' | 'google-colab' | 'kaggle' | 'external-gpu' | 'custom-http';

export interface MediaProviderInfo {
  id: string;
  name: string;
  mediaType: MediaType;
  platform: EnginePlatform;
  baseUrlConfigured: boolean;
  baseUrlPreview: string;
  endpoint: string;
  hasApiKey: boolean;
  timeoutMs: number;
  status: 'ready' | 'not_configured' | 'error';
  capabilities: string[];
  isMock: boolean;
  description: string;
}

export interface ConversationItem {
  id: string;
  userId: string;
  title: string;
  providerId: string;
  model: string;
  personaName: string;
  systemPrompt: string;
  contextNotes: string;
  temperature: number;
  maxTokens: number;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  providerId?: string;
  model?: string;
  tokenEstimate?: number;
  createdAt: string;
}

export interface PromptTemplateItem {
  id: string;
  name: string;
  category: string;
  description: string;
  systemPrompt: string;
  userTemplate: string;
  variables: string[];
  personaName: string;
  createdAt: string;
  updatedAt: string;
}

export interface MediaJobItem {
  id: string;
  userId: string;
  type: MediaType;
  providerId: string;
  providerName: string;
  isMock: boolean;
  status: MediaJobStatus;
  progress: number;
  adultModeRequested: boolean;
  requestPayload: Record<string, unknown>;
  result?: {
    mimeType: string;
    artifactUrl?: string;
    summary: string;
    metadata: Record<string, unknown>;
  };
  error?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface ConsentStatus {
  userId: string;
  ageConfirmed18Plus: boolean;
  consentPolicyAccepted: boolean;
  adultModeEnabled: boolean;
  verifiedAt: string;
}

export interface ApiEndpointDoc {
  method: string;
  path: string;
  auth: boolean;
  description: string;
}

export interface ConfigResponse {
  sdkName: string;
  mode: string;
  env: {
    nodeEnv: string;
    persistenceAdapter: string;
    supabaseConfigured: boolean;
    consoleAuthEnvConfigured: boolean;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
    sessionTtlMinutes: number;
    chatProvidersEnv: Record<string, boolean>;
    mediaProvidersEnv: Record<string, boolean>;
  };
  auth: AuthStatus;
  safety: {
    minorPolicy: string;
    nonConsensualRealPersonPolicy: string;
    adultTestingRequiresAgeGate: boolean;
  };
  endpoints: ApiEndpointDoc[];
}
