import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_URL: z.string().default('http://localhost:3000'),
  CORS_ORIGINS: z.string().default(''),
  CONSOLE_ADMIN_PASSWORD: z.string().default(''),
  SESSION_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(10).default(180),
  PERSISTENCE_ADAPTER: z.enum(['memory', 'supabase']).default('memory'),

  OPENAI_COMPAT_BASE_URL: z.string().default(''),
  OPENAI_COMPAT_API_KEY: z.string().default(''),
  OPENAI_COMPAT_DEFAULT_MODEL: z.string().default('gpt-4o-mini'),

  OPENROUTER_BASE_URL: z.string().default('https://openrouter.ai/api/v1'),
  OPENROUTER_API_KEY: z.string().default(''),
  OPENROUTER_DEFAULT_MODEL: z.string().default('openai/gpt-4o-mini'),

  OLLAMA_BASE_URL: z.string().default(''),
  OLLAMA_API_KEY: z.string().default(''),
  OLLAMA_DEFAULT_MODEL: z.string().default('llama3.2'),

  CUSTOM_CHAT_BASE_URL: z.string().default(''),
  CUSTOM_CHAT_API_KEY: z.string().default(''),
  CUSTOM_CHAT_DEFAULT_MODEL: z.string().default(''),

  IMAGE_GPU_BASE_URL: z.string().default(''),
  IMAGE_GPU_ENDPOINT: z.string().default('/generate/image'),
  IMAGE_GPU_API_KEY: z.string().default(''),
  IMAGE_GPU_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),

  VIDEO_GPU_BASE_URL: z.string().default(''),
  VIDEO_GPU_ENDPOINT: z.string().default('/generate/video'),
  VIDEO_GPU_API_KEY: z.string().default(''),
  VIDEO_GPU_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600000).default(120000),

  AUDIO_GPU_BASE_URL: z.string().default(''),
  AUDIO_GPU_ENDPOINT: z.string().default('/generate/audio'),
  AUDIO_GPU_API_KEY: z.string().default(''),
  AUDIO_GPU_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),

  SUPABASE_URL: z.string().default(''),
  SUPABASE_ANON_KEY: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Error en variables de entorno:', parsed.error.issues);
  throw new Error('Configuración de entorno inválida.');
}

export const config = parsed.data;

export const ALLOWED_CORS_ORIGINS: string[] = config.CORS_ORIGINS.split(',')
  .map((item) => item.trim())
  .filter(Boolean);

export function getPublicEnvSummary() {
  return {
    nodeEnv: config.NODE_ENV,
    persistenceAdapter: config.PERSISTENCE_ADAPTER === 'supabase' && config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY ? 'supabase' : config.PERSISTENCE_ADAPTER === 'supabase' ? 'memory (fallback: faltan credenciales Supabase server-side)' : 'memory',
    supabaseConfigured: Boolean(config.SUPABASE_URL && config.SUPABASE_SERVICE_ROLE_KEY),
    consoleAuthEnvConfigured: config.CONSOLE_ADMIN_PASSWORD.trim().length > 0,
    rateLimitWindowMs: config.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: config.RATE_LIMIT_MAX_REQUESTS,
    sessionTtlMinutes: config.SESSION_TTL_MINUTES,
    chatProvidersEnv: {
      openaiCompatible: Boolean(config.OPENAI_COMPAT_BASE_URL && config.OPENAI_COMPAT_API_KEY),
      openrouter: Boolean(config.OPENROUTER_API_KEY),
      ollama: Boolean(config.OLLAMA_BASE_URL),
      custom: Boolean(config.CUSTOM_CHAT_BASE_URL),
    },
    mediaProvidersEnv: {
      imageGpu: Boolean(config.IMAGE_GPU_BASE_URL),
      videoGpu: Boolean(config.VIDEO_GPU_BASE_URL),
      audioGpu: Boolean(config.AUDIO_GPU_BASE_URL),
    },
  };
}
