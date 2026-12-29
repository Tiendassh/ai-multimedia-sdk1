# GUSTY AI CONTROL — memoria central v1

La primera fase agrega almacenamiento persistente para el historial del chat y una API central para contexto, hilos, notas revisables, episodios y eventos de agentes.

## Arquitectura y seguridad

- PostgreSQL/Supabase es la fuente persistente; la clave privilegiada se usa exclusivamente en el backend.
- Las tablas `gac_memory_*` tienen RLS habilitado y no conceden acceso a `anon` ni `authenticated`; el backend usa el rol privilegiado.
- Las conversaciones se separan por `user_id`, `project_key` y `channel`.
- Las notas nuevas se crean sin confirmar. Solo una acción explícita de revisión las marca como confirmadas.
- Los eventos de agentes distinguen `proposed`, `authorized`, `running`, `succeeded`, `failed` y `unverified`; una respuesta no se considera ejecución verificada por defecto.
- Esta fase no importa automáticamente conversaciones externas de ChatGPT ni modifica la VPS. Se habilitan endpoints para que integraciones autorizadas puedan aportar eventos y contexto.

## Variables privadas del servidor

En Render, configurar:
- `SUPABASE_URL`: URL del proyecto `gusty-ai-control`.
- `SUPABASE_SERVICE_ROLE_KEY`: clave secreta server-side del proyecto (nunca `VITE_*`, nunca en el navegador).
- `PERSISTENCE_ADAPTER=supabase`.

Sin ambas credenciales, la app conserva el modo memoria y `GET /api/memory/status` indica que la memoria central no está conectada. No se debe presentar esa situación como persistencia activa.

## API autenticada

- `GET /api/memory/status`
- `POST /api/memory/import` (importa una conversación externa y hasta 500 mensajes)
- `GET /api/memory/context?project_key=gusty-ai-control&q=...`
- `GET|POST /api/memory/threads`
- `PATCH /api/memory/threads/:id`
- `GET|POST /api/memory/notes`
- `PATCH /api/memory/notes/:id`
- `POST /api/memory/episodes`
- `GET|POST /api/memory/agent-events`

Las rutas requieren sesión Bearer. Las consultas de contexto devuelven hilos activos, notas confirmadas, conversaciones recientes y coincidencias de mensajes dentro del usuario y proyecto solicitados.

## Alcance de esta versión

La persistencia Supabase se aplica a conversaciones y mensajes del Chat Playground. Prompts y trabajos multimedia continúan en memoria durante esta primera fase. El endpoint de importación ya está disponible para historiales exportados; falta construir la interfaz de importación/revisión, el resumen automático y los conectores de Telegram/SillyTavern.
