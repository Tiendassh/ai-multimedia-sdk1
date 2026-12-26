export interface ChatMessageInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionRequest {
  messages: ChatMessageInput[];
  model?: string;
  temperature: number;
  maxTokens: number;
  stream: boolean;
  personaName?: string;
  signal?: AbortSignal;
}

export interface ChatCompletionResponse {
  content: string;
  model: string;
  providerId: string;
  tokenEstimate: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  finishReason: string;
  isMock: boolean;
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

export interface ChatProvider {
  readonly id: string;
  getInfo(): ChatProviderInfo;
  complete(req: ChatCompletionRequest): Promise<ChatCompletionResponse>;
  streamComplete(
    req: ChatCompletionRequest,
    onChunk: (textDelta: string) => void
  ): Promise<ChatCompletionResponse>;
}
