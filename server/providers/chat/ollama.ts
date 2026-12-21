import { joinEndpointUrl, validateExternalUrl } from '../../security/ssrf.ts';
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatProvider,
  ChatProviderInfo,
} from './types.ts';

export interface OllamaProviderOptions {
  baseUrl: string;
  defaultModel: string;
  apiKey?: string;
}

export class OllamaChatProvider implements ChatProvider {
  readonly id = 'ollama';
  private readonly opts: OllamaProviderOptions;

  constructor(opts: OllamaProviderOptions) {
    this.opts = opts;
  }

  getInfo(): ChatProviderInfo {
    const configured = Boolean(this.opts.baseUrl.trim());
    return {
      id: this.id,
      name: 'Ollama',
      kind: 'ollama',
      configured,
      supportsStreaming: true,
      supportsCancellation: true,
      isMock: false,
      defaultModel: this.opts.defaultModel || 'llama3.2',
      models: [this.opts.defaultModel || 'llama3.2', 'qwen2.5:7b', 'mistral'],
      status: configured ? 'ready' : 'not_configured',
      description:
        'Conector para instancias Ollama locales o remotas configuradas mediante OLLAMA_BASE_URL en el servidor.',
      hasApiKey: Boolean(this.opts.apiKey?.trim()),
      baseUrlConfigured: configured,
    };
  }

  private getTargetUrl(): string {
    if (!this.opts.baseUrl.trim()) {
      throw new Error('Ollama no está configurado. Definí OLLAMA_BASE_URL en el servidor.');
    }
    // Loopback allowed ONLY because OLLAMA_BASE_URL comes from server env, never client input
    const validation = validateExternalUrl(this.opts.baseUrl, { allowLoopbackFromEnv: true });
    if (!validation.valid || !validation.normalizedUrl) {
      throw new Error(`URL inválida para Ollama: ${validation.reason}`);
    }
    return joinEndpointUrl(validation.normalizedUrl, '/api/chat');
  }

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.opts.apiKey?.trim()) headers.Authorization = `Bearer ${this.opts.apiKey.trim()}`;
    return headers;
  }

  async complete(req: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const url = this.getTargetUrl();
    const model = req.model?.trim() || this.opts.defaultModel;

    const response = await fetch(url, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        model,
        messages: req.messages,
        stream: false,
        options: {
          temperature: req.temperature,
          num_predict: req.maxTokens,
        },
      }),
      signal: req.signal,
    });

    if (!response.ok) {
      throw new Error(`Ollama respondió HTTP ${response.status}. Verificá que el servicio y el modelo estén disponibles.`);
    }

    const data = (await response.json()) as {
      message?: { content?: string };
      model?: string;
      eval_count?: number;
    };

    const content = data.message?.content ?? '';
    return {
      content,
      model: data.model || model,
      providerId: this.id,
      tokenEstimate: data.eval_count ?? Math.max(1, Math.ceil(content.length / 4)),
      finishReason: 'stop',
      isMock: false,
    };
  }

  async streamComplete(
    req: ChatCompletionRequest,
    onChunk: (textDelta: string) => void
  ): Promise<ChatCompletionResponse> {
    const url = this.getTargetUrl();
    const model = req.model?.trim() || this.opts.defaultModel;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: req.messages,
        stream: true,
        options: {
          temperature: req.temperature,
          num_predict: req.maxTokens,
        },
      }),
      signal: req.signal,
    });

    if (!response.ok || !response.body) {
      throw new Error(`Ollama (streaming) respondió HTTP ${response.status}.`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';

    const consumeLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line) return;
      const parsed = JSON.parse(line) as { message?: { content?: string } };
      const delta = parsed.message?.content;
      if (delta) {
        fullContent += delta;
        onChunk(delta);
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const rawLine of lines) consumeLine(rawLine);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeLine(buffer);

    return {
      content: fullContent,
      model,
      providerId: this.id,
      tokenEstimate: Math.max(1, Math.ceil(fullContent.length / 4)),
      finishReason: 'stop',
      isMock: false,
    };
  }
}
