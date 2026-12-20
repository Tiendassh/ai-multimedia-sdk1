# Guía para futura integración con Supabase

En esta primera versión **NO** hay conexión activa con Supabase. La aplicación utiliza el adaptador en memoria (`server/repositories/memory.ts`).

## Contratos ya preparados

En `server/repositories/interfaces.ts` están definidos los 5 repositorios desacoplados:

- `UsersRepository`
- `ConversationsRepository`
- `MessagesRepository`
- `PromptsRepository`
- `MediaJobsRepository`

También existe `server/repositories/supabase.stub.ts` como punto de extensión.

## Pasos para migrar en una fase posterior

1. Crear las tablas en Supabase (`users`, `conversations`, `messages`, `prompts`, `media_jobs`) con índices por `user_id` y `created_at`.
2. **Habilitar RLS (Row Level Security)** en todas las tablas y definir políticas explícitas por `auth.uid()`.
3. Mantener `SUPABASE_SERVICE_ROLE_KEY` **solo en el servidor** (Render Environment Variables). Nunca exponerla en variables `VITE_*` ni en el frontend.
4. Implementar `createSupabaseRepositories()` respetando las mismas interfaces de `interfaces.ts`.
5. Cambiar `PERSISTENCE_ADAPTER=supabase` en las variables del servidor y verificar en `GET /api/health`.
6. Agregar una tabla de auditoría para eventos de consentimiento 18+ y seguridad antes de abrir pruebas con usuarios externos.
