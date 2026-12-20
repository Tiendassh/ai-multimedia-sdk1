import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Send, Square, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client.ts';
import type {
  ChatMessageItem,
  ChatProviderInfo,
  ConversationItem,
  PromptTemplateItem,
} from '../../types.ts';

interface ChatPlaygroundViewProps {
  providers: ChatProviderInfo[];
  prompts: PromptTemplateItem[];
  pendingPromptDraft: {
    systemPrompt: string;
    personaName: string;
    userMessage: string;
    title: string;
  } | null;
  onConsumePromptDraft: () => void;
}

export function ChatPlaygroundView({
  providers,
  pendingPromptDraft,
  onConsumePromptDraft,
}: ChatPlaygroundViewProps) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [streamingEnabled, setStreamingEnabled] = useState(true);
  const [adultModeRequested, setAdultModeRequested] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const [providerId, setProviderId] = useState('mock');
  const [model, setModel] = useState('mock-echo-v1');
  const [personaName, setPersonaName] = useState('Guía Técnica');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [contextNotes, setContextNotes] = useState('');
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(512);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeProvider = providers.find((p) => p.id === providerId) ?? providers[0];

  useEffect(() => {
    void loadConversations();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  useEffect(() => {
    if (!pendingPromptDraft) return;
    setSystemPrompt(pendingPromptDraft.systemPrompt);
    setPersonaName(pendingPromptDraft.personaName);
    setInput(pendingPromptDraft.userMessage);
    onConsumePromptDraft();
  }, [pendingPromptDraft, onConsumePromptDraft]);

  async function loadConversations() {
    setLoading(true);
    try {
      const { conversations: list } = await apiClient.getConversations();
      setConversations(list);
      if (list.length > 0) {
        await selectConversation(list[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las conversaciones.');
    } finally {
      setLoading(false);
    }
  }

  async function selectConversation(conv: ConversationItem) {
    setActiveId(conv.id);
    setProviderId(conv.providerId);
    setModel(conv.model);
    setPersonaName(conv.personaName);
    setSystemPrompt(conv.systemPrompt);
    setContextNotes(conv.contextNotes);
    setTemperature(conv.temperature);
    setMaxTokens(conv.maxTokens);
    setError('');
    try {
      const { messages: history } = await apiClient.getMessages(conv.id);
      setMessages(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al leer el historial.');
    }
  }

  async function handleNewConversation() {
    setError('');
    try {
      const created = await apiClient.createConversation({
        title: `Prueba ${conversations.length + 1}`,
        providerId,
        model,
        personaName,
        systemPrompt: systemPrompt || 'Sos un asistente útil y claro.',
        contextNotes,
        temperature,
        maxTokens,
      });
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la conversación.');
    }
  }

  async function handleDeleteConversation(id: string) {
    try {
      await apiClient.deleteConversation(id);
      const next = conversations.filter((c) => c.id !== id);
      setConversations(next);
      if (activeId === id) {
        if (next.length > 0) {
          await selectConversation(next[0]);
        } else {
          setActiveId('');
          setMessages([]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  }

  async function handleClearHistory() {
    if (!activeId) return;
    try {
      await apiClient.clearMessages(activeId);
      setMessages([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo limpiar el historial.');
    }
  }

  async function handleSaveSettings() {
    if (!activeId) return;
    try {
      const updated = await apiClient.updateConversation(activeId, {
        providerId,
        model,
        personaName,
        systemPrompt,
        contextNotes,
        temperature,
        maxTokens,
      });
      setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
    abortRef.current = null;
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    setError('');

    let convId = activeId;
    if (!convId) {
      const created = await apiClient.createConversation({
        title: trimmed.slice(0, 36),
        providerId,
        model,
        personaName,
        systemPrompt,
        contextNotes,
        temperature,
        maxTokens,
      });
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
      convId = created.id;
    }

    const userMsg: ChatMessageItem = {
      id: `local-${Date.now()}`,
      conversationId: convId,
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setStreamingText('');
    setIsGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const requestPayload = {
      providerId,
      model,
      conversationId: convId,
      personaName,
      systemPrompt,
      contextNotes,
      temperature,
      maxTokens,
      adultModeRequested,
      messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
    };

    try {
      if (streamingEnabled) {
        let collected = '';
        await apiClient.streamChatCompletion(requestPayload, {
          signal: controller.signal,
          onDelta: (delta) => {
            collected += delta;
            setStreamingText(collected);
          },
          onDone: (meta) => {
            const assistantMsg: ChatMessageItem = {
              id: `asst-${Date.now()}`,
              conversationId: convId,
              role: 'assistant',
              content: meta.content,
              providerId: meta.providerId,
              model: meta.model,
              tokenEstimate: meta.tokenEstimate,
              createdAt: new Date().toISOString(),
            };
            setMessages((prev) => [...prev, assistantMsg]);
            setStreamingText('');
          },
        });
      } else {
        const res = await apiClient.sendChatCompletion(
          { ...requestPayload, stream: false },
          controller.signal
        );
        const assistantMsg: ChatMessageItem = {
          id: `asst-${Date.now()}`,
          conversationId: convId,
          role: 'assistant',
          content: res.content,
          providerId: res.providerId,
          model: res.model,
          tokenEstimate: res.tokenEstimate,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        if (streamingText) {
          setMessages((prev) => [
            ...prev,
            {
              id: `asst-cancel-${Date.now()}`,
              conversationId: convId,
              role: 'assistant',
              content: `${streamingText}\n\n[Generación cancelada por el usuario]`,
              providerId,
              model,
              createdAt: new Date().toISOString(),
            },
          ]);
        }
        setStreamingText('');
        setError('Generación cancelada.');
      } else {
        setStreamingText('');
        setError(err instanceof Error ? err.message : 'Error al comunicarse con el proveedor.');
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left column: Conversations list */}
      <div className="xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900">Conversaciones</span>
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva</span>
          </button>
        </div>
        <div className="divide-y divide-slate-100 max-h-[360px] xl:max-h-[540px] overflow-y-auto">
          {loading ? (
            <div className="p-4 text-xs text-slate-500">Cargando...</div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">Sin conversaciones activas.</div>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`px-4 py-3 flex items-start justify-between gap-2 transition-colors ${
                  activeId === conv.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void selectConversation(conv)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="text-sm font-medium text-slate-900 truncate">{conv.title}</div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {conv.providerId} · {conv.personaName}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteConversation(conv.id)}
                  aria-label="Eliminar conversación"
                  className="p-1 text-slate-400 hover:text-red-600 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Center column: Chat messages */}
      <div className="xl:col-span-6 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[560px]">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">
              {activeProvider?.name || providerId}
            </div>
            <div className="text-xs text-slate-500 font-mono truncate">
              {model} · {activeProvider?.isMock ? 'MOCK sin API externa' : activeProvider?.configured ? 'Conectado' : 'Sin configurar'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleClearHistory()}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Limpiar historial
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 max-h-[460px]">
          {messages.length === 0 && !streamingText && (
            <div className="h-48 flex items-center justify-center text-sm text-slate-500 text-center px-6">
              Escribí un mensaje para probar la respuesta del proveedor seleccionado.
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div className="text-xs text-slate-500 mb-1">
                {msg.role === 'user' ? 'Usuario' : personaName || 'Asistente'}
                {msg.tokenEstimate ? ` · ~${msg.tokenEstimate} tokens` : ''}
              </div>
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-900'
                }`}
              >
                {msg.content}
              </div>
            </div>
          ))}

          {isGenerating && (
            <div className="flex flex-col items-start">
              <div className="text-xs text-teal-700 mb-1">
                Generando respuesta...
              </div>
              <div className="max-w-[88%] rounded-xl px-4 py-3 text-sm bg-slate-100 text-slate-900 whitespace-pre-wrap leading-relaxed">
                {streamingText || 'Esperando primer fragmento...'}
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {error && (
          <div className="mx-5 mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <form onSubmit={handleSend} className="p-4 border-t border-slate-200 space-y-3">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend(e as unknown as FormEvent);
              }
            }}
            placeholder="Escribí un prompt de prueba (Enter para enviar, Shift+Enter para salto de línea)..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={streamingEnabled}
                onChange={(e) => setStreamingEnabled(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Usar streaming SSE</span>
            </label>

            <div className="flex items-center gap-2">
              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>

      {/* Right column: Configuration panel */}
      <div className="xl:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="text-sm font-semibold text-slate-900">Parámetros del chat</div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Proveedor</label>
          <select
            value={providerId}
            onChange={(e) => {
              const nextId = e.target.value;
              setProviderId(nextId);
              const found = providers.find((p) => p.id === nextId);
              if (found) setModel(found.defaultModel);
            }}
            className="w-full h-9 px-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} {p.configured ? '' : '(sin configurar)'}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Modelo</label>
          <input
            type="text"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Personaje / personalidad</label>
          <input
            type="text"
            value={personaName}
            onChange={(e) => setPersonaName(e.target.value)}
            className="w-full h-9 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Prompt de sistema</label>
          <textarea
            rows={4}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 resize-y"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Contexto adicional</label>
          <textarea
            rows={2}
            value={contextNotes}
            onChange={(e) => setContextNotes(e.target.value)}
            placeholder="Notas de contexto para esta prueba..."
            className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 resize-y"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label className="font-medium text-slate-700">Temperatura</label>
            <span className="font-mono text-slate-600 tabular-nums">{temperature.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={temperature}
            onChange={(e) => setTemperature(Number(e.target.value))}
            className="w-full accent-teal-700"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label className="font-medium text-slate-700">Límite de tokens</label>
            <span className="font-mono text-slate-600 tabular-nums">{maxTokens}</span>
          </div>
          <input
            type="number"
            min={16}
            max={8192}
            step={16}
            value={maxTokens}
            onChange={(e) => setMaxTokens(Number(e.target.value) || 256)}
            className="w-full h-9 px-3 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums"
          />
        </div>

        <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={adultModeRequested}
            onChange={(e) => setAdultModeRequested(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
          />
          <span>Marcar prueba con modo adulto (requiere verificación 18+ en System Status)</span>
        </label>

        <button
          type="button"
          onClick={() => void handleSaveSettings()}
          disabled={!activeId}
          className="w-full h-9 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50"
        >
          Guardar ajustes en conversación
        </button>
      </div>
    </div>
  );
}
