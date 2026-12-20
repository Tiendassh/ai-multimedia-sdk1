import type {
  AuthStatus,
  ChatMessageItem,
  ChatProviderInfo,
  ConfigResponse,
  ConsentStatus,
  ConversationItem,
  EnginePlatform,
  HealthResponse,
  MediaJobItem,
  MediaProviderInfo,
  MediaType,
  PromptTemplateItem,
} from '../types.ts';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function requestJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers ?? {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...init, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : null) || `Error HTTP ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const apiClient = {
  getHealth: () => requestJson<HealthResponse>('/api/health'),
  getAuthStatus: () => requestJson<AuthStatus>('/api/auth/status'),
  setupAdmin: (password: string) =>
    requestJson<{ token: string; user: { id: string; role: string }; expiresAt: string }>(
      '/api/auth/setup',
      { method: 'POST', body: JSON.stringify({ password }) }
    ),
  login: (password: string) =>
    requestJson<{ token: string; user: { id: string; role: string }; expiresAt: string }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ password }) }
    ),
  logout: () => requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getConfig: () => requestJson<ConfigResponse>('/api/config'),
  getProviders: () =>
    requestJson<{ chat: ChatProviderInfo[]; media: MediaProviderInfo[] }>('/api/providers'),
  getChatProviders: () => requestJson<{ providers: ChatProviderInfo[] }>('/api/chat/providers'),
  getMediaProviders: (type?: MediaType) =>
    requestJson<{ providers: MediaProviderInfo[] }>(
      type ? `/api/media/providers?type=${type}` : '/api/media/providers'
    ),

  updateMediaProvider: (
    id: string,
    patch: {
      name?: string;
      platform?: EnginePlatform;
      baseUrl?: string;
      endpoint?: string;
      apiKey?: string;
      timeoutMs?: number;
    }
  ) =>
    requestJson<MediaProviderInfo>(`/api/media/providers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  testMediaProvider: (id: string) =>
    requestJson<{ reachable: boolean; status: 'ready' | 'not_configured' | 'error'; message: string }>(
      `/api/media/providers/${id}/test`,
      { method: 'POST' }
    ),

  getConversations: () =>
    requestJson<{ conversations: ConversationItem[] }>('/api/conversations'),
  createConversation: (payload: Partial<ConversationItem>) =>
    requestJson<ConversationItem>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateConversation: (id: string, patch: Partial<ConversationItem>) =>
    requestJson<ConversationItem>(`/api/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteConversation: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/conversations/${id}`, { method: 'DELETE' }),
  getMessages: (conversationId: string) =>
    requestJson<{ messages: ChatMessageItem[] }>(`/api/conversations/${conversationId}/messages`),
  clearMessages: (conversationId: string) =>
    requestJson<{ ok: boolean }>(`/api/conversations/${conversationId}/messages`, {
      method: 'DELETE',
    }),

  sendChatCompletion: (payload: {
    providerId: string;
    model?: string;
    conversationId?: string;
    personaName?: string;
    systemPrompt?: string;
    contextNotes?: string;
    temperature: number;
    maxTokens: number;
    stream: false;
    adultModeRequested?: boolean;
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  }, signal?: AbortSignal) =>
    requestJson<{
      content: string;
      model: string;
      providerId: string;
      tokenEstimate: number;
      isMock: boolean;
    }>('/api/chat/completions', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    }),

  async streamChatCompletion(
    payload: {
      providerId: string;
      model?: string;
      conversationId?: string;
      personaName?: string;
      systemPrompt?: string;
      contextNotes?: string;
      temperature: number;
      maxTokens: number;
      adultModeRequested?: boolean;
      messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    },
    handlers: {
      onDelta: (text: string) => void;
      onDone: (meta: { content: string; model: string; providerId: string; tokenEstimate: number; isMock: boolean }) => void;
      signal: AbortSignal;
    }
  ): Promise<void> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;

    const res = await fetch('/api/chat/completions', {
      method: 'POST',
      headers,
      body: JSON.stringify({ ...payload, stream: true }),
      signal: handlers.signal,
    });

    if (!res.ok || !res.body) {
      const errJson = await res.json().catch(() => null);
      const msg = errJson?.error || `Error HTTP ${res.status} al iniciar streaming.`;
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';

      for (const block of parts) {
        const lines = block.split('\n');
        let dataLine = '';
        currentEvent = 'message';
        for (const line of lines) {
          if (line.startsWith('event:')) currentEvent = line.slice(6).trim();
          if (line.startsWith('data:')) dataLine += line.slice(5).trim();
        }
        if (!dataLine) continue;
        const parsed = JSON.parse(dataLine);
        if (currentEvent === 'delta' && typeof parsed.text === 'string') {
          handlers.onDelta(parsed.text);
        } else if (currentEvent === 'done') {
          handlers.onDone(parsed);
        } else if (currentEvent === 'error') {
          throw new Error(parsed.message || 'Error durante streaming.');
        } else if (currentEvent === 'cancelled') {
          const abortErr = new Error(parsed.message || 'Generación cancelada.');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
      }
    }
  },

  getPrompts: () => requestJson<{ prompts: PromptTemplateItem[] }>('/api/prompts'),
  createPrompt: (payload: Omit<PromptTemplateItem, 'id' | 'variables' | 'createdAt' | 'updatedAt'>) =>
    requestJson<PromptTemplateItem>('/api/prompts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updatePrompt: (id: string, patch: Partial<Omit<PromptTemplateItem, 'id' | 'variables' | 'createdAt' | 'updatedAt'>>) =>
    requestJson<PromptTemplateItem>(`/api/prompts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deletePrompt: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/prompts/${id}`, { method: 'DELETE' }),

  getMediaJobs: () => requestJson<{ jobs: MediaJobItem[] }>('/api/media/jobs'),
  getMediaJob: (id: string) => requestJson<MediaJobItem>(`/api/media/jobs/${id}`),
  createMediaJob: (body: Record<string, unknown>) =>
    requestJson<MediaJobItem>('/api/media/jobs', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  cancelMediaJob: (id: string) =>
    requestJson<MediaJobItem>(`/api/media/jobs/${id}/cancel`, { method: 'POST' }),

  async fetchArtifactBlobUrl(jobId: string): Promise<string> {
    const headers: Record<string, string> = {};
    if (memoryToken) headers.Authorization = `Bearer ${memoryToken}`;
    const res = await fetch(`/api/media/jobs/${jobId}/artifact`, { headers });
    if (!res.ok) throw new Error('No se pudo cargar el archivo del trabajo.');
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  getConsent: () => requestJson<ConsentStatus>('/api/safety/consent'),
  updateConsent: (payload: {
    ageConfirmed18Plus: boolean;
    consentPolicyAccepted: boolean;
    adultModeEnabled: boolean;
  }) =>
    requestJson<ConsentStatus>('/api/safety/consent', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
