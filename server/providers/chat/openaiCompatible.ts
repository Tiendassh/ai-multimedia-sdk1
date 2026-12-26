import { joinEndpointUrl, validateExternalUrl } from '../../security/ssrf.ts';
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatProvider,
  ChatProviderInfo,
} from './types.ts';

export interface OpenAiCompatibleOptions {
  id: string;
  name: string;
  kind: 'openai-compatible' | 'openrouter' | 'custom';
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  models: string[];
  description: string;
  requireApiKey?: boolean;
  extraHeaders?: Record<string, string>;
  includeUsageInStream?: boolean;
}

export class OpenAiCompatibleChatProvider implements ChatProvider {
  readonly id: string;
  private readonly opts: OpenAiCompatibleOptions;

  constructor(opts: OpenAiCompatibleOptions) {
    this.id = opts.id;
    this.opts = opts;
  }

  private isConfigured(): boolean {
    const hasUrl = Boolean(this.opts.baseUrl.trim());
    const needsKey = this.opts.requireApiKey ?? true;
    const hasKey = Boolean(this.opts.apiKey.trim());
    return hasUrl && (!needsKey || hasKey);
  }

  getInfo(): ChatProviderInfo {
    const configured = this.isConfigured();
    return {
      id: this.id,
      name: this.opts.name,
      kind: this.opts.kind,
      configured,
      supportsStreaming: true,
      supportsCancellation: true,
      isMock: false,
      defaultModel: this.opts.defaultModel || 'default-model',
      models: this.opts.models.length > 0 ? this.opts.models : [this.opts.defaultModel || 'default-model'],
      status: configured ? 'ready' : 'not_configured',
      description: this.opts.description,
      hasApiKey: Boolean(this.opts.apiKey.trim()),
      baseUrlConfigured: Boolean(this.opts.baseUrl.trim()),
    };
  }

  private prepareTargetUrl(): string {
    if (!this.isConfigured()) {
      throw new Error(`El proveedor "${this.opts.name}" no está configurado en el servidor.`);
    }
    const validation = validateExternalUrl(this.opts.baseUrl);
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(`URL bloqueada para "${this.opts.name}": ${validation.reason}`);
    }
    return joinEndpointUrl(validation.normalizedUrl, '/chat/completions');
  }

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(this.opts.extraHeaders ?? {}),
    };
    if (this.opts.apiKey.trim()) {
      headers.Authorization = `Bearer ${this.opts.apiKey.trim()}`;
    }
    return headers;
  }

  async complete(req: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const url = this.prepareTargetUrl();
    const model = req.model?.trim() || this.opts.defaultModel;

    const response = await fetch(url, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify({
        model,
        messages: req.messages,
        temperature: req.temperature,
        max_tokens: req.maxTokens,
        stream: false,
      }),
      signal: req.signal,
    });

    if (!response.ok) {
      throw new Error(`El proveedor respondió HTTP ${response.status}. Verificá modelo, URL y clave en el servidor.`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: { total_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
      model?: string;
    };

    const content = data.choices?.[0]?.message?.content ?? '';
    return {
      content,
      model: data.model || model,
      providerId: this.id,
      tokenEstimate: data.usage?.total_tokens ?? Math.max(1, Math.ceil(content.length / 4)),
      ...(typeof data.usage?.prompt_tokens === 'number' ? { inputTokens: data.usage.prompt_tokens } : {}),
      ...(typeof data.usage?.completion_tokens === 'number' ? { outputTokens: data.usage.completion_tokens } : {}),
      ...(typeof data.usage?.total_tokens === 'number' ? { totalTokens: data.usage.total_tokens } : {}),
      finishReason: data.choices?.[0]?.finish_reason ?? 'stop',
      isMock: false,
    };
  }

  async streamComplete(
    req: ChatCompletionRequest,
    onChunk: (textDelta: string) => void
  ): Promise<ChatCompletionResponse> {
    const url = this.prepareTargetUrl();
    const model = req.model?.trim() || this.opts.defaultModel;

    const response = await fetch(url, {
      method: 'POST',
      headers: this.buildHeaders(),
      body: JSON.stringify({
        model,
        messages: req.messages,
        temperature: req.temperature,
        max_tokens: req.maxTokens,
        stream: true,
        ...(this.opts.includeUsageInStream ? { stream_options: { include_usage: true } } : {}),
      }),
      signal: req.signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`El proveedor de streaming respondió HTTP ${response.status}.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';
    let inputTokens: number | undefined;
    let outputTokens: number | undefined;
    let totalTokens: number | undefined;
    let responseModel = model;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
            model?: string;
          };
          if (parsed.model) responseModel = parsed.model;
          if (typeof parsed.usage?.prompt_tokens === 'number') inputTokens = parsed.usage.prompt_tokens;
          if (typeof parsed.usage?.completion_tokens === 'number') outputTokens = parsed.usage.completion_tokens;
          if (typeof parsed.usage?.total_tokens === 'number') totalTokens = parsed.usage.total_tokens;
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            fullContent += delta;
            onChunk(delta);
          }
        } catch {
          // Ignorar fragmento SSE parcial o no JSON
        }
      }
    }

    return {
      content: fullContent,
      model: responseModel,
      providerId: this.id,
      tokenEstimate: totalTokens ?? Math.max(1, Math.ceil(fullContent.length / 4)),
      ...(inputTokens !== undefined ? { inputTokens } : {}),
      ...(outputTokens !== undefined ? { outputTokens } : {}),
      ...(totalTokens !== undefined ? { totalTokens } : {}),
      finishReason: 'stop',
      isMock: false,
    };
  }
}
