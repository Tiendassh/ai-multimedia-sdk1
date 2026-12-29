import type {
  ConversationRecord,
  ConversationsRepository,
  MessageRecord,
  MessagesRepository,
  PersistenceRepositories,
} from './interfaces.ts';

type SupabaseRow = Record<string, unknown>;

function asRecord(value: unknown): SupabaseRow {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as SupabaseRow)
    : {};
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function conversationFromRow(row: SupabaseRow): ConversationRecord {
  const metadata = asRecord(row.metadata);
  return {
    id: asString(row.id),
    userId: asString(row.user_id),
    title: asString(row.title, 'Nueva conversación'),
    providerId: asString(metadata.providerId, 'mock'),
    model: asString(metadata.model, 'mock-echo-v1'),
    personaName: asString(metadata.personaName, 'Cami'),
    systemPrompt: asString(metadata.systemPrompt),
    contextNotes: asString(metadata.contextNotes),
    temperature: asNumber(metadata.temperature, 0.7),
    maxTokens: asNumber(metadata.maxTokens, 512),
    createdAt: asString(row.created_at),
    updatedAt: asString(row.updated_at),
  };
}

function messageFromRow(row: SupabaseRow): MessageRecord {
  const metadata = asRecord(row.metadata);
  const role = asString(row.role);
  return {
    id: asString(row.id),
    conversationId: asString(row.conversation_id),
    role: role === 'system' || role === 'assistant' ? role : 'user',
    content: asString(row.content),
    providerId: asString(metadata.providerId) || undefined,
    model: asString(metadata.model) || undefined,
    tokenEstimate: typeof metadata.tokenEstimate === 'number' ? metadata.tokenEstimate : undefined,
    createdAt: asString(row.created_at),
  };
}

function conversationToRow(record: ConversationRecord) {
  return {
    id: record.id,
    user_id: record.userId,
    channel: 'web',
    project_key: 'gusty-ai-control',
    title: record.title,
    metadata: {
      providerId: record.providerId,
      model: record.model,
      personaName: record.personaName,
      systemPrompt: record.systemPrompt,
      contextNotes: record.contextNotes,
      temperature: record.temperature,
      maxTokens: record.maxTokens,
    },
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

/**
 * Server-only Supabase REST adapter for durable conversation history.
 * The service-role credential must never be exposed to the browser.
 */
export function createSupabaseMemoryRepositories(
  fallback: PersistenceRepositories,
  options: { url: string; serviceRoleKey: string }
): PersistenceRepositories {
  const baseUrl = options.url.replace(/\/+$/, '');
  const serviceRoleKey = options.serviceRoleKey;

  async function request<T>(
    table: string,
    query: Record<string, string>,
    init: { method?: string; body?: unknown; prefer?: string } = {}
  ): Promise<T> {
    const url = new URL(`${baseUrl}/rest/v1/${table}`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

    const headers = new Headers({
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      Accept: 'application/json',
    });
    if (init.body !== undefined) headers.set('Content-Type', 'application/json');
    if (init.prefer) headers.set('Prefer', init.prefer);

    const response = await fetch(url, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const raw = await response.text();
    if (!response.ok) {
      throw new Error(`Supabase REST ${table} respondió HTTP ${response.status}: ${raw.slice(0, 500)}`);
    }
    if (!raw) return [] as T;
    return JSON.parse(raw) as T;
  }

  const conversations: ConversationsRepository = {
    async listByUser(userId) {
      const rows = await request<SupabaseRow[]>('gac_memory_conversations', {
        select: '*',
        user_id: `eq.${userId}`,
        archived_at: 'is.null',
        order: 'updated_at.desc',
        limit: '500',
      });
      return rows.map(conversationFromRow);
    },
    async getById(id) {
      const rows = await request<SupabaseRow[]>('gac_memory_conversations', {
        select: '*',
        id: `eq.${id}`,
        limit: '1',
      });
      return rows[0] ? conversationFromRow(rows[0]) : null;
    },
    async create(record) {
      const rows = await request<SupabaseRow[]>('gac_memory_conversations', {
        select: '*',
      }, { method: 'POST', body: conversationToRow(record), prefer: 'return=representation' });
      return rows[0] ? conversationFromRow(rows[0]) : record;
    },
    async update(id, patch) {
      const current = await conversations.getById(id);
      if (!current) return null;
      const merged = { ...current, ...patch, id: current.id, updatedAt: new Date().toISOString() };
      const rows = await request<SupabaseRow[]>('gac_memory_conversations', {
        id: `eq.${id}`,
        select: '*',
      }, { method: 'PATCH', body: conversationToRow(merged), prefer: 'return=representation' });
      return rows[0] ? conversationFromRow(rows[0]) : null;
    },
    async delete(id) {
      const rows = await request<SupabaseRow[]>('gac_memory_conversations', {
        id: `eq.${id}`,
        select: 'id',
      }, { method: 'DELETE', prefer: 'return=representation' });
      return rows.length > 0;
    },
  };

  const messages: MessagesRepository = {
    async listByConversation(conversationId) {
      const rows = await request<SupabaseRow[]>('gac_memory_messages', {
        select: '*',
        conversation_id: `eq.${conversationId}`,
        order: 'created_at.asc',
        limit: '5000',
      });
      return rows.map(messageFromRow);
    },
    async create(record) {
      const conversation = await conversations.getById(record.conversationId);
      if (!conversation) throw new Error('No existe la conversación asociada al mensaje.');
      const row = {
        id: record.id,
        conversation_id: record.conversationId,
        user_id: conversation.userId,
        role: record.role,
        content: record.content,
        channel: 'web',
        project_key: 'gusty-ai-control',
        metadata: {
          providerId: record.providerId ?? null,
          model: record.model ?? null,
          tokenEstimate: record.tokenEstimate ?? null,
        },
        created_at: record.createdAt,
      };
      const rows = await request<SupabaseRow[]>('gac_memory_messages', {
        select: '*',
      }, { method: 'POST', body: row, prefer: 'return=representation' });
      return rows[0] ? messageFromRow(rows[0]) : record;
    },
    async clearByConversation(conversationId) {
      await request<SupabaseRow[]>('gac_memory_messages', {
        conversation_id: `eq.${conversationId}`,
        select: 'id',
      }, { method: 'DELETE', prefer: 'return=representation' });
    },
  };

  return {
    ...fallback,
    adapterName: 'supabase',
    connected: true,
    conversations,
    messages,
  };
}
