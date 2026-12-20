import type { PersistenceRepositories } from './interfaces.ts';

/**
 * Adaptador preparado para integración futura con Supabase.
 *
 * IMPORTANTE:
 * - No solicita credenciales ni abre conexiones en esta versión.
 * - Cuando se active en una fase posterior, deberá inyectarse el cliente
 *   server-side de Supabase (service role solo en backend) respetando RLS.
 */
export function createSupabaseRepositoriesStub(): PersistenceRepositories {
  const notConfigured = (repo: string, method: string): never => {
    throw new Error(
      `Supabase adapter no conectado todavía (${repo}.${method}). Definí PERSISTENCE_ADAPTER=memory en esta versión.`
    );
  };

  return {
    adapterName: 'supabase',
    connected: false,
    users: {
      getById: async () => notConfigured('users', 'getById'),
      upsert: async () => notConfigured('users', 'upsert'),
    },
    conversations: {
      listByUser: async () => notConfigured('conversations', 'listByUser'),
      getById: async () => notConfigured('conversations', 'getById'),
      create: async () => notConfigured('conversations', 'create'),
      update: async () => notConfigured('conversations', 'update'),
      delete: async () => notConfigured('conversations', 'delete'),
    },
    messages: {
      listByConversation: async () => notConfigured('messages', 'listByConversation'),
      create: async () => notConfigured('messages', 'create'),
      clearByConversation: async () => notConfigured('messages', 'clearByConversation'),
    },
    prompts: {
      list: async () => notConfigured('prompts', 'list'),
      getById: async () => notConfigured('prompts', 'getById'),
      create: async () => notConfigured('prompts', 'create'),
      update: async () => notConfigured('prompts', 'update'),
      delete: async () => notConfigured('prompts', 'delete'),
    },
    mediaJobs: {
      list: async () => notConfigured('mediaJobs', 'list'),
      getById: async () => notConfigured('mediaJobs', 'getById'),
      create: async () => notConfigured('mediaJobs', 'create'),
      update: async () => notConfigured('mediaJobs', 'update'),
    },
  };
}
