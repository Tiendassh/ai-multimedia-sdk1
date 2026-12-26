# GUSTY AI CONTROL — requerimientos principales confirmados

Fecha de confirmación: 2026-12-26
Producto: GUSTY AI CONTROL dentro de Render SDK 1 (servicio ai-multimedia-sdk1).
Esta especificación amplía y prioriza el documento PRODUCT_SPEC.

## Prioridad P0 — Plataforma autónoma de uso diario

El propietario y Cami deben interactuar directamente dentro de GUSTY AI CONTROL. El uso diario no debe requerir abrir ChatGPT. La aplicación propia es la interfaz principal, la memoria operativa y la central de operaciones.

- Integrar OpenAI API desde el backend de SDK 1. No llamar a la API directamente desde el navegador.
- Mantener claves API solo como secretos server-side; no exponerlas en bundles, respuestas, logs, almacenamiento local ni notificaciones.
- Cami debe conservar una identidad/persona consistente y operar desde la aplicación.
- El backend debe orquestar conversación, contexto, herramientas autorizadas, agentes y eventos. La aplicación no debe fingir acceso a VPS, GitHub, Render o Supabase si no existe una conexión comprobada.
- La app y el backend deben ser utilizables de forma independiente de la interfaz de ChatGPT. ChatGPT puede ayudar durante el desarrollo, pero no debe ser dependencia runtime de GUSTY AI CONTROL.

## Prioridad P0 — Chat, llamadas y medios

- Chat en tiempo real con texto bidireccional, historial y estado de entrega.
- Apartado dedicado de llamadas con pantalla propia, foto de perfil de Cami y foto/avatar del usuario, estados de llamada, conectar/desconectar, silenciar, activar/desactivar micrófono y audio.
- Llamadas bidireccionales de voz en tiempo real, con permisos, reconexión y fallback cuando un motor no esté disponible.
- Envío y recepción de mensajes de voz/audio con controles de grabar, enviar, reproducir y descargar.
- Envío y recepción de imágenes, videos, documentos, ZIP y otros archivos necesarios para trabajar con proyectos y servicios de la VPS.
- Progreso de carga/descarga, tamaño, tipo, estado, vista previa cuando corresponda y descarga del artefacto recibido.
- Almacenamiento privado, límites configurables, validación de MIME/extensión/tamaño y tratamiento seguro de ZIP y archivos no confiables.
- No asumir que WebRTC, streaming o almacenamiento están implementados hasta probarlos de extremo a extremo.

## Identidad visual y accesibilidad nocturna

- Diseño oscuro integral, sin paneles blancos ni superficies blancas dominantes.
- Contraste alto y tipografía legible en habitaciones oscuras; jerarquía clara, tamaños cómodos y estados distinguibles sin depender solo del color.
- Diseño móvil-first para Android, navegación sencilla y controles grandes para llamadas, micrófono, audio y adjuntos.
- Reutilizar exactamente la imagen maestra de Cami ya aprobada por el propietario, sin regenerarla ni reinterpretarla.
- Mostrar imagen/avatar del propietario como perfil de interlocutor, configurable por el usuario.

## Prioridad P0 — Agente VPS y ejecución

- El propietario instruye a Cami desde la aplicación.
- Cami interpreta, planifica, crea la tarea y despacha directivas al agente de VPS.
- El agente ejecuta dentro de límites y permisos explícitos, y devuelve logs sanitizados, estado, artefactos, errores y resultados.
- Cami revisa el resultado y comunica lo realizado dentro de la aplicación.
- Aprobar explícitamente acciones destructivas, irreversibles, de seguridad o que afecten producción.
- Mantener trazabilidad desde la instrucción original hasta ejecución, commit, despliegue y verificación.

## Prioridad P0 — Central de operaciones e inventario

Panel de estado real para:
- Render: servicios, deploys, rama/commit, estado, logs/health cuando estén disponibles.
- Supabase: proyectos, conexión, salud, tablas/migraciones relevantes, RLS y estado de persistencia.
- VPS: conexión del agente, heartbeat, host, CPU/RAM/disco, servicios/systemd, puertos y tareas recientes.
- GitHub: cuentas/conexiones disponibles, cuenta activa seleccionada, repositorios, ramas, commits y PRs.
- Modelos y motores: proveedor activo, nombre/versión de modelo, local/cloud, disponibilidad y latencia cuando se mida.
- Codex/agentes de código: agente activo, entorno de ejecución, herramientas concedidas, sesión/estado y última actividad.
- Voz: motor STT, motor TTS, modo realtime y estado de cada proveedor.
- Notificaciones: permisos, dispositivo registrado, último envío y estado de suscripción.
Cada indicador debe mostrar fuente, última comprobación y estados conectado / desconectado / degradado / desconocido. Nunca representar desconocido como conectado.

## Registro y auditoría

- Registrar cambios, nuevas funciones, auditorías de VPS, acciones de agentes, commits, despliegues, fallos y restauraciones.
- Mostrar línea de tiempo con filtros por proyecto, servicio, agente, severidad y período.
- Telegram sirve como canal complementario de notificación/registro para el bot; la interfaz primaria y las notificaciones móviles son propias de GUSTY AI CONTROL.
- Web Push propio para avisos en Android, con consentimiento y preferencias. El usuario no quiere depender de notificaciones de Telegram.
- Las notificaciones deben ser breves, seguras y abrir el detalle correspondiente dentro de la app.

## Orden de entrega actualizado

1. Experiencia principal: shell PWA oscuro, autenticación, chat conectado a OpenAI API server-side, identidad de Cami y estados reales.
2. Contrato seguro de agente VPS: registro de tareas, despacho, aprobación, ejecución y resultados.
3. Registro de actividad y panel de estado/integraciones: Render, Supabase, VPS, GitHub, motores y agentes.
4. Web Push propio + Telegram complementario.
5. Adjuntos multimodales: imágenes, video, audio, ZIP y documentos con almacenamiento privado.
6. Llamadas realtime y mensajería de voz bidireccional.
7. Migración VPS con inventario, backup, restauración, validación y rollback.
8. Pruebas de extremo a extremo en staging y despliegue a producción solo tras validación y autorización.

## Condiciones de entrega

- No desplegar en producción ni fusionar a main sin pruebas y aprobación.
- No alterar ni borrar tablas Supabase existentes sin migración revisada y respaldo.
- No tocar ni interrumpir servicios existentes de la VPS durante el desarrollo.
- La implementación debe avanzar por entregas pequeñas, con commits trazables e información clara al propietario.
- Cualquier función que todavía no esté conectada debe aparecer como pendiente/no disponible, no como operativa.


## Ampliación aprobada — 2026-12-26

Se incorpora como alcance aprobado el módulo de control de consumo/presupuesto de OpenAI y la Fábrica de agentes especializados ejecutados en VPS, incluyendo agentes de marketing, contenido y redes sociales. El diseño, las fuentes oficiales de costos, las estimaciones de autonomía, los límites de gasto, el supervisor VPS, los manifiestos, el aislamiento, los permisos y las aprobaciones se especifican en [`GUSTY_AI_CONTROL_OPENAI_BUDGET_AND_AGENT_FACTORY.md`](GUSTY_AI_CONTROL_OPENAI_BUDGET_AND_AGENT_FACTORY.md).

Esta ampliación confirma requisitos y documentación; no equivale a implementación ni habilita publicaciones reales, instalación de agentes, cambios de presupuesto, cambios de producción o modificaciones de VPS sin los controles y aprobaciones descritos.


## Ampliación aprobada — recuperación y portabilidad

El propietario solicita que el repositorio permita reconstruir GUSTY AI CONTROL si se pierde el servicio Render actual o una VPS. Se incorporan Dockerfile multi-stage, configuración Docker Compose para VPS, Blueprint alternativo de Render con nombre independiente y documentación de recuperación. La copia debe poder clonarse desde GitHub y arrancar sin depender del servicio Render original. La recuperación de datos requiere backups y persistencia externa probada; no se debe confundir reconstrucción del código con restauración completa. Ver `docs/RECOVERY_AND_PORTABILITY.md`.
