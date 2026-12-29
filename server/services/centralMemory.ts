import crypto from 'node:crypto';

export interface CentralMemoryInput {
  userId: string;
  projectKey?: string;
  [key: string]: unknown;
}

export function createCentralMemoryService(options: { url: string; serviceRoleKey: string }) {
  const baseUrl = options.url.replace(/\/+$/, '');
  const key = options.serviceRoleKey;

  async function request<T>(table: string, query: Record<string, string>, init: {
    method?: string; body?: unknown; prefer?: string;
  } = {}): Promise<T> {
    const url = new URL(`${baseUrl}/rest/v1/${table}`);
    for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
    const headers = new Headers({
      apikey: key,
      Authorization: `Bearer ${key}`,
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
      throw new Error(`Central memory ${table}: HTTP ${response.status} ${raw.slice(0, 400)}`);
    }
    return (raw ? JSON.parse(raw) : []) as T;
  }

  return {
    async importConversation(input: CentralMemoryInput) {
      const now = new Date().toISOString();
      const conversationId = `import-${crypto.randomUUID()}`;
      const messages = Array.isArray(input.messages)
        ? input.messages as Array<{ role: 'system' | 'user' | 'assistant' | 'agent' | 'tool'; content: string; createdAt?: string; metadata?: Record<string, unknown> }>
        : [];
      const conversationRows = await request<Record<string, unknown>[]>('gac_memory_conversations', { select: '*' }, {
        method: 'POST',
        body: {
          id: conversationId,
          user_id: input.userId,
          channel: input.channel ?? 'import',
          project_key: input.projectKey ?? 'general',
          title: input.title ?? 'Conversación importada',
          metadata: input.metadata ?? {},
          created_at: now,
          updated_at: now,
        },
        prefer: 'return=representation',
      });
      if (messages.length > 0) {
        await request<Record<string, unknown>[]>('gac_memory_messages', { select: 'id' }, {
          method: 'POST',
          body: messages.map((message) => ({
            conversation_id: conversationId,
            user_id: input.userId,
            role: message.role,
            content: message.content,
            channel: input.channel ?? 'import',
            project_key: input.projectKey ?? 'general',
            metadata: message.metadata ?? {},
            created_at: message.createdAt ?? now,
          })),
          prefer: 'return=representation',
        });
      }
      return { conversation: conversationRows[0] ?? { id: conversationId }, importedMessages: messages.length };
    },

    async context(userId: string, projectKey: string, query = '') {
      const [threads, notes, conversations, matchingMessages] = await Promise.all([
        request<Record<string, unknown>[]>('gac_memory_threads', {
          select: 'id,title,kind,status,summary,project_key,last_touched_at',
          user_id: `eq.${userId}`,
          project_key: `eq.${projectKey}`,
          status: 'neq.closed',
          order: 'last_touched_at.desc',
          limit: '8',
        }),
        request<Record<string, unknown>[]>('gac_memory_notes', {
          select: 'id,note_kind,content,confirmed,project_key,thread_id,updated_at',
          user_id: `eq.${userId}`,
          project_key: `eq.${projectKey}`,
          status: 'eq.active',
          confirmed: 'eq.true',
          order: 'updated_at.desc',
          limit: '30',
        }),
        request<Record<string, unknown>[]>('gac_memory_conversations', {
          select: 'id,title,channel,project_key,updated_at',
          user_id: `eq.${userId}`,
          project_key: `eq.${projectKey}`,
          archived_at: 'is.null',
          order: 'updated_at.desc',
          limit: '8',
        }),
        query.trim().length >= 2
          ? request<Record<string, unknown>[]>('gac_memory_messages', {
              select: 'id,conversation_id,role,content,channel,project_key,created_at',
              user_id: `eq.${userId}`,
              project_key: `eq.${projectKey}`,
              content: `ilike.*${query.trim().replace(/[,*()]/g, ' ')}*`,
              order: 'created_at.desc',
              limit: '10',
            })
          : Promise.resolve([]),
      ]);
      return {
        userId,
        projectKey,
        generatedAt: new Date().toISOString(),
        threads,
        confirmedNotes: notes,
        recentConversations: conversations,
        matchingMessages,
      };
    },

    async listThreads(userId: string, projectKey?: string) {
      const query: Record<string, string> = {
        select: '*', user_id: `eq.${userId}`, order: 'last_touched_at.desc', limit: '200',
      };
      if (projectKey) query.project_key = `eq.${projectKey}`;
      return request<Record<string, unknown>[]>('gac_memory_threads', query);
    },
    async createThread(input: CentralMemoryInput) {
      const row = {
        user_id: input.userId,
        project_key: input.projectKey ?? 'general',
        title: input.title,
        kind: input.kind ?? 'conversation',
        status: 'active',
        summary: input.summary ?? '',
        metadata: input.metadata ?? {},
      };
      const rows = await request<Record<string, unknown>[]>('gac_memory_threads', { select: '*' }, {
        method: 'POST', body: row, prefer: 'return=representation',
      });
      return rows[0];
    },
    async updateThread(id: string, userId: string, patch: Record<string, unknown>) {
      const allowed = ['title', 'kind', 'status', 'summary', 'metadata'];
      const safePatch = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
      const rows = await request<Record<string, unknown>[]>('gac_memory_threads', {
        id: `eq.${id}`, user_id: `eq.${userId}`, select: '*',
      }, { method: 'PATCH', body: { ...safePatch, updated_at: new Date().toISOString(), last_touched_at: new Date().toISOString() }, prefer: 'return=representation' });
      return rows[0] ?? null;
    },
    async listNotes(userId: string, projectKey?: string) {
      const query: Record<string, string> = {
        select: '*', user_id: `eq.${userId}`, status: 'eq.active',
        order: 'updated_at.desc', limit: '300',
      };
      if (projectKey) query.project_key = `eq.${projectKey}`;
      return request<Record<string, unknown>[]>('gac_memory_notes', query);
    },
    async createNote(input: CentralMemoryInput) {
      const row = {
        thread_id: input.threadId ?? null,
        user_id: input.userId,
        project_key: input.projectKey ?? 'general',
        note_kind: input.noteKind,
        content: input.content,
        confirmed: input.confirmed === true,
        evidence: input.evidence ?? {},
      };
      const rows = await request<Record<string, unknown>[]>('gac_memory_notes', { select: '*' }, {
        method: 'POST', body: row, prefer: 'return=representation',
      });
      return rows[0];
    },
    async updateNote(id: string, userId: string, patch: Record<string, unknown>) {
      const allowed = ['confirmed', 'status', 'content', 'evidence'];
      const safePatch = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
      const rows = await request<Record<string, unknown>[]>('gac_memory_notes', {
        id: `eq.${id}`, user_id: `eq.${userId}`, select: '*',
      }, { method: 'PATCH', body: { ...safePatch, updated_at: new Date().toISOString() }, prefer: 'return=representation' });
      return rows[0] ?? null;
    },
    async createEpisode(input: CentralMemoryInput) {
      const row = {
        user_id: input.userId,
        conversation_id: input.conversationId ?? null,
        summary: input.summary,
        topics: input.topics ?? [],
        open_loops: input.openLoops ?? [],
        mood: input.mood ?? null,
      };
      const rows = await request<Record<string, unknown>[]>('gac_memory_episodes', { select: '*' }, {
        method: 'POST', body: row, prefer: 'return=representation',
      });
      return rows[0];
    },
    async listAgentEvents(userId: string, projectKey?: string) {
      const query: Record<string, string> = {
        select: '*', user_id: `eq.${userId}`, order: 'created_at.desc', limit: '200',
      };
      if (projectKey) query.project_key = `eq.${projectKey}`;
      return request<Record<string, unknown>[]>('gac_memory_agent_events', query);
    },
    async createAgentEvent(input: CentralMemoryInput) {
      const row = {
        user_id: input.userId,
        project_key: input.projectKey ?? 'general',
        task_id: input.taskId ?? null,
        agent_key: input.agentKey,
        event_type: input.eventType,
        instruction: input.instruction ?? null,
        response: input.response ?? null,
        execution_status: input.executionStatus ?? 'unverified',
        artifacts: input.artifacts ?? [],
        verification: input.verification ?? {},
      };
      const rows = await request<Record<string, unknown>[]>('gac_memory_agent_events', { select: '*' }, {
        method: 'POST', body: row, prefer: 'return=representation',
      });
      return rows[0];
    },
  };
}
