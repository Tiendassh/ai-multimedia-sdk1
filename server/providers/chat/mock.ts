import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatProvider,
  ChatProviderInfo,
} from './types.ts';

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.trim().split(/\s+/).length * 1.3));
}

function buildMockReply(req: ChatCompletionRequest): string {
  const lastUser = [...req.messages].reverse().find((m) => m.role === 'user');
  const systemMsg = req.messages.find((m) => m.role === 'system');
  const userText = lastUser?.content?.trim() || 'Mensaje vacío';
  const persona = req.personaName?.trim() || 'Asistente MOCK';
  const model = req.model || 'mock-echo-v1';

  const summaryParts = [
    `[Respuesta MOCK — sin API externa conectada]`,
    `Personaje: ${persona} | Modelo simulado: ${model} | Temp: ${req.temperature.toFixed(1)} | Límite: ${req.maxTokens} tokens.`,
    systemMsg
      ? `Prompt de sistema detectado (${systemMsg.content.length} caracteres).`
      : `Sin prompt de sistema configurado.`,
    `Entrada recibida: "${userText.slice(0, 260)}${userText.length > 260 ? '…' : ''}"`,
    `Para obtener respuestas reales de un modelo LLM, configurá OpenAI Compatible, OpenRouter, Ollama o un proveedor personalizado en variables de entorno.`,
  ];

  return summaryParts.join('\n\n');
}

function delayWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Solicitud cancelada por el usuario.', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Solicitud cancelada por el usuario.', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export class MockChatProvider implements ChatProvider {
  readonly id = 'mock';

  getInfo(): ChatProviderInfo {
    return {
      id: this.id,
      name: 'MOCK Local (Simulación)',
      kind: 'mock',
      configured: true,
      supportsStreaming: true,
      supportsCancellation: true,
      isMock: true,
      defaultModel: 'mock-echo-v1',
      models: ['mock-echo-v1', 'mock-structured-v1'],
      status: 'ready',
      description:
        'Proveedor local de prueba para validar historial, streaming, cancelación y prompts sin claves externas.',
      hasApiKey: false,
      baseUrlConfigured: true,
    };
  }

  async complete(req: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    await delayWithAbort(180, req.signal);
    const content = buildMockReply(req);
    return {
      content,
      model: req.model || 'mock-echo-v1',
      providerId: this.id,
      tokenEstimate: estimateTokens(content),
      finishReason: 'stop',
      isMock: true,
    };
  }

  async streamComplete(
    req: ChatCompletionRequest,
    onChunk: (textDelta: string) => void
  ): Promise<ChatCompletionResponse> {
    const fullText = buildMockReply(req);
    const words = fullText.split(/(\s+)/);
    let emitted = '';

    for (let i = 0; i < words.length; i += 2) {
      const piece = `${words[i] ?? ''}${words[i + 1] ?? ''}`;
      await delayWithAbort(28, req.signal);
      emitted += piece;
      onChunk(piece);
    }

    return {
      content: emitted,
      model: req.model || 'mock-echo-v1',
      providerId: this.id,
      tokenEstimate: estimateTokens(emitted),
      finishReason: 'stop',
      isMock: true,
    };
  }
}
