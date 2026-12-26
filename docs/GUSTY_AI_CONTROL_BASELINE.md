# GUSTY AI CONTROL — baseline técnico y plan de ejecución

Fecha de auditoría: 2026-12-26

## Identificación y despliegue

- Este repositorio y el servicio Render `ai-multimedia-sdk1` corresponden a GUSTY AI CONTROL (SDK 1).
- Servicio Render: Web Service, región Oregon, plan Free, rama `main`, despliegue automático por commit.
- Repositorio: `Tiendassh/ai-multimedia-sdk1`.
- La rama de auditoría parte del commit desplegado actualmente en `main`; no modifica producción.
- Supabase vinculado al proyecto `gusty-ai-control`.

## Hallazgos verificados en el código

1. La interfaz móvil estática vive en `public/gusty-ai-control/` y se sirve bajo `/gusty-ai-control/`.
2. La PWA actual incluye manifiesto y service worker para caché; no implementa Web Push ni suscripciones push.
3. La voz actual utiliza Web Speech API del navegador para reconocimiento y Speech Synthesis para respuesta. No equivale todavía a Piper/TTS del servidor.
4. El chat móvil utiliza la API del SDK y filtra proveedores MOCK.
5. La persistencia actual es en memoria. `server/repositories/supabase.stub.ts` es un stub no conectado; `server/app.ts` hace fallback a memoria incluso si se selecciona el adaptador Supabase.
6. El resumen de configuración del backend informa explícitamente que Supabase no está configurado para persistencia.
7. El README todavía describe el proyecto como plataforma independiente de pruebas y documenta Supabase como integración futura. La documentación debe actualizarse una vez que las integraciones reales estén implementadas y verificadas.

## Orden de ejecución

### Fase 1 — estabilización y seguridad
- Revisar scripts, build, tests, health check y configuración Render.
- Verificar rutas de autenticación, manejo de sesiones, CORS y límites.
- Confirmar que no haya secretos en el repositorio ni en artefactos publicados.
- Mantener el despliegue actual intacto mientras se valida en una rama separada.

### Fase 2 — persistencia real
- Diseñar e implementar repositorios Supabase server-side para el proyecto `gusty-ai-control`.
- Usar claves privilegiadas exclusivamente en backend; nunca exponer service-role/secret keys al navegador.
- Definir y verificar RLS, políticas de acceso y migraciones antes de habilitar persistencia en producción.
- No migrar datos ni cambiar el adaptador de producción sin pruebas y respaldo.

### Fase 3 — voz y experiencia móvil
- Integrar TTS backend existente mediante configuración server-side, manteniendo fallback de navegador.
- Evaluar STT y flujo realtime sin bloquear el chat de texto.
- Añadir Web Push real solo con suscripción explícita del dispositivo, VAPID y backend de envío autenticado.
- Mantener el service worker sin borrar cachés ajenos a esta PWA.

### Fase 4 — agentes y operaciones
- Diseñar integración autenticada con VPS y agente Telegram/OpenCode.
- Separar acciones de lectura, acciones reversibles y acciones destructivas.
- Registrar estados y resultados verificables; nunca mostrar como ejecutada una acción que no haya sido confirmada por la herramienta.

## Reglas de despliegue

- Trabajar en ramas de feature y revisar diffs antes de integrar.
- Ejecutar build, tests y comprobaciones de seguridad antes de solicitar despliegue.
- No modificar ni borrar datos de Supabase, secretos, servicios VPS o producción sin respaldo y validación.
- Los cambios de producción y las operaciones destructivas requieren una decisión explícita del propietario.
