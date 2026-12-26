import { config } from '../../config.ts';
import { MockChatProvider } from './mock.ts';
import { OllamaChatProvider } from './ollama.ts';
import { OpenAiCompatibleChatProvider } from './openaiCompatible.ts';
import type { ChatProvider, ChatProviderInfo } from './types.ts';

export class ChatProviderRegistry {
  private readonly providers = new Map<string, ChatProvider>();

  constructor() {
    this.register(new MockChatProvider());

    this.register(
      new OpenAiCompatibleChatProvider({
        id: 'openai',
        name: 'OpenAI API',
        kind: 'openai-compatible',
        baseUrl: config.OPENAI_BASE_URL,
        apiKey: config.OPENAI_API_KEY,
        defaultModel: config.OPENAI_DEFAULT_MODEL,
        models: [config.OPENAI_DEFAULT_MODEL],
        description: 'Conexión directa con la API oficial de OpenAI; la clave permanece exclusivamente en el backend.',
        requireApiKey: true,
        includeUsageInStream: true,
      })
    );

    this.register(
      new OpenAiCompatibleChatProvider({
        id: 'openai-compatible',
        name: 'OpenAI Compatible API',
        kind: 'openai-compatible',
        baseUrl: config.OPENAI_COMPAT_BASE_URL,
        apiKey: config.OPENAI_COMPAT_API_KEY,
        defaultModel: config.OPENAI_COMPAT_DEFAULT_MODEL,
        models: [config.OPENAI_COMPAT_DEFAULT_MODEL, 'gpt-4o-mini', 'gpt-4o'],
        description: 'Compatible con endpoints /chat/completions estándar (OpenAI, Groq, Together, vLLM, etc.).',
        requireApiKey: true,
      })
    );

    this.register(
      new OpenAiCompatibleChatProvider({
        id: 'openrouter',
        name: 'OpenRouter',
        kind: 'openrouter',
        baseUrl: config.OPENROUTER_BASE_URL,
        apiKey: config.OPENROUTER_API_KEY,
        defaultModel: config.OPENROUTER_DEFAULT_MODEL,
        models: [config.OPENROUTER_DEFAULT_MODEL, 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-8b-instruct'],
        description: 'Acceso unificado a múltiples modelos a través de OpenRouter API.',
        requireApiKey: true,
        extraHeaders: {
          'X-Title': 'AI Multimedia SDK',
        },
      })
    );

    this.register(
      new OllamaChatProvider({
        baseUrl: config.OLLAMA_BASE_URL,
        defaultModel: config.OLLAMA_DEFAULT_MODEL,
      })
    );

    this.register(
      new OpenAiCompatibleChatProvider({
        id: 'custom',
        name: 'Proveedor personalizado',
        kind: 'custom',
        baseUrl: config.CUSTOM_CHAT_BASE_URL,
        apiKey: config.CUSTOM_CHAT_API_KEY,
        defaultModel: config.CUSTOM_CHAT_DEFAULT_MODEL || 'custom-model',
        models: [config.CUSTOM_CHAT_DEFAULT_MODEL || 'custom-model'],
        description: 'Conecta cualquier API HTTP compatible configurada por URL base y clave en el servidor.',
        requireApiKey: false,
      })
    );
  }

  register(provider: ChatProvider): void {
    this.providers.set(provider.id, provider);
  }

  get(id: string): ChatProvider | undefined {
    return this.providers.get(id);
  }

  listInfo(): ChatProviderInfo[] {
    return Array.from(this.providers.values()).map((p) => p.getInfo());
  }
}
