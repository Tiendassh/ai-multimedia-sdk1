# Auditoría de datos y seguridad — GUSTY AI CONTROL

Fecha: 2026-12-26
Proyecto: Supabase gusty-ai-control
Ref: ztjwlasljwlkgqtkfkpi
Estado del proyecto: ACTIVE_HEALTHY
Región: sa-east-1
Alcance: inspección de solo lectura. No se ejecutaron cambios SQL ni se modificaron datos.

## Objetos existentes

Se verificaron las tablas públicas siguientes:

- gac_agents: registro de agentes, tipo de ejecutor, capacidades, estado y último contacto.
- gac_tasks: cola de instrucciones, agente asignado, estado, prioridad, intentos, lease, resultado y campos de aprobación.
- gac_task_events: historial de eventos asociado a una tarea.
- gac_chat_rooms, gac_chat_members, gac_chat_messages, gac_chat_profiles, gac_chat_forums y gac_chat_presence: estructura de chat con políticas RLS.

Las tablas inspeccionadas reportaron cero filas en el resumen de tablas durante esta auditoría.

Migraciones registradas en la base:
- 20261221212835 — create_gusty_agent_task_control
- 20261223034434 — gac_chat_cloud
- 20261223034445 — gac_chat_rls_helpers
- 20261223034505 — gac_chat_private_security_helpers
- 20261223034716 — gac_chat_eight_character_codes

## Hallazgos de seguridad

- RLS está habilitado en gac_agents, gac_tasks y gac_task_events.
- No existen políticas RLS para esas tres tablas. El asesor de seguridad las identifica como RLS Enabled No Policy (nivel INFO).
- Las tablas de chat tienen políticas para el rol authenticated que limitan operaciones por usuario o membresía de sala.
- Existen funciones helper en el esquema private declaradas SECURITY DEFINER para las operaciones de chat. Revisar su definición, propietario, search_path y grants antes de reutilizarlas o ampliarlas.
- No se debe añadir una política amplia para authenticated ni habilitar anon en las tablas de agentes/tareas/eventos. El diseño previsto es acceso backend autenticado con privilegio mínimo, mientras el navegador usa únicamente APIs de GUSTY AI CONTROL.

## Hallazgos de rendimiento

El asesor informa cuatro claves foráneas de chat sin índice de cobertura y varios índices sin uso observado. No se eliminan ni modifican índices: la ausencia de uso en un sistema recién creado no demuestra que sean innecesarios.

## Configuración Render observada

Servicio ai-multimedia-sdk1:
- Rama configurada: main.
- Auto deploy por commit: activo.
- Pull request previews: automático.
- Build: bun install --frozen-lockfile && bun run build.
- Start: npm start.
- URL: https://ai-multimedia-sdk1.onrender.com

Se verificaron los nombres de variables configuradas, sin leer ni exponer valores:
- CONSOLE_ADMIN_PASSWORD
- SUPABASE_ANON_KEY
- SUPABASE_URL
- TTS_BASE_URL
- TTS_PROVIDER
- TTS_SPEECH_PATH

No se observó una clave Supabase privilegiada server-side ni configuración VAPID en la lista de variables del servicio. Para implementar persistencia privada y Web Push será necesario configurar credenciales backend en un paso separado, sin exponerlas al cliente.

## Recomendaciones previas a integración

1. Recuperar y revisar los archivos SQL originales de las cinco migraciones antes de consumir gac_tasks/gac_task_events desde el agente.
2. Inspeccionar definición, grants y search_path de las funciones SECURITY DEFINER de chat.
3. Diseñar tablas nuevas para actividad general y suscripciones push sin sobrescribir las tablas gac_* existentes.
4. Usar una Supabase secret key solo en backend; nunca reutilizar SUPABASE_ANON_KEY como si fuera una credencial privilegiada.
5. Añadir políticas cerradas por defecto y verificar los asesores de seguridad después de cualquier migración.
6. Probar en staging la creación, lectura, revocación y entrega de notificaciones antes de habilitar el canal en producción.

## Estado

Auditoría de lectura completada. No se cambiaron políticas, tablas, funciones, datos ni variables de entorno.
