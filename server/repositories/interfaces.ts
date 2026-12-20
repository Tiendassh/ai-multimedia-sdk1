export interface UserRecord {
  id: string;
  displayName: string;
  role: 'admin' | 'tester';
  createdAt: string;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  title: string;
  providerId: string;
  model: string;
  personaName: string;
  systemPrompt: string;
  contextNotes: string;
  temperature: number;
  maxTokens: number;
  createdAt: string;
  updatedAt: string;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  providerId?: string;
  model?: string;
  tokenEstimate?: number;
  createdAt: string;
}

export interface PromptTemplateRecord {
  id: string;
  name: string;
  category: string;
  description: string;
  systemPrompt: string;
  userTemplate: string;
  variables: string[];
  personaName: string;
  createdAt: string;
  updatedAt: string;
}

export type MediaType = 'image' | 'video' | 'audio';
export type MediaJobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface MediaJobRecord {
  id: string;
  userId: string;
  type: MediaType;
  providerId: string;
  providerName: string;
  isMock: boolean;
  status: MediaJobStatus;
  progress: number;
  adultModeRequested: boolean;
  requestPayload: Record<string, unknown>;
  result?: {
    mimeType: string;
    artifactUrl?: string;
    summary: string;
    metadata: Record<string, unknown>;
  };
  error?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface UsersRepository {
  getById(id: string): Promise<UserRecord | null>;
  upsert(user: UserRecord): Promise<UserRecord>;
}

export interface ConversationsRepository {
  listByUser(userId: string): Promise<ConversationRecord[]>;
  getById(id: string): Promise<ConversationRecord | null>;
  create(record: ConversationRecord): Promise<ConversationRecord>;
  update(id: string, patch: Partial<ConversationRecord>): Promise<ConversationRecord | null>;
  delete(id: string): Promise<boolean>;
}

export interface MessagesRepository {
  listByConversation(conversationId: string): Promise<MessageRecord[]>;
  create(record: MessageRecord): Promise<MessageRecord>;
  clearByConversation(conversationId: string): Promise<void>;
}

export interface PromptsRepository {
  list(): Promise<PromptTemplateRecord[]>;
  getById(id: string): Promise<PromptTemplateRecord | null>;
  create(record: PromptTemplateRecord): Promise<PromptTemplateRecord>;
  update(id: string, patch: Partial<PromptTemplateRecord>): Promise<PromptTemplateRecord | null>;
  delete(id: string): Promise<boolean>;
}

export interface MediaJobsRepository {
  list(limit?: number): Promise<MediaJobRecord[]>;
  getById(id: string): Promise<MediaJobRecord | null>;
  create(record: MediaJobRecord): Promise<MediaJobRecord>;
  update(id: string, patch: Partial<MediaJobRecord>): Promise<MediaJobRecord | null>;
}

export interface PersistenceRepositories {
  adapterName: 'memory' | 'supabase';
  connected: boolean;
  users: UsersRepository;
  conversations: ConversationsRepository;
  messages: MessagesRepository;
  prompts: PromptsRepository;
  mediaJobs: MediaJobsRepository;
}
