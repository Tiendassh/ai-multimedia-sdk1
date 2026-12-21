# GUSTY AI CONTROL — primera versión móvil de voz

Esta PWA se sirve desde `/gusty-ai-control/` en el mismo origen que AI Multimedia SDK.

## Incluye
- Interfaz móvil futurista y adaptable.
- Instalación como PWA en Android cuando el navegador ofrece esa opción.
- Entrada de voz mediante Web Speech API (`es-AR`) y entrada de texto alternativa.
- Respuesta hablada con Speech Synthesis del navegador, priorizando voces `es-AR`.
- Autenticación usando los endpoints existentes de la consola.
- Chat por streaming con `/api/chat/completions`.
- Solo lista proveedores reales configurados; no usa el proveedor MOCK.
- Token de sesión mantenido en memoria, no en localStorage ni en el almacenamiento de la PWA.

## Despliegue
El proyecto ya usa Vite y Express con `public/` como directorio estático estándar. Ejecutar el build existente (`npm run build`) copia esta carpeta a `dist/gusty-ai-control/`. El servidor de producción sirve `dist/` como estático.

Abrir:
`https://TU-DOMINIO/gusty-ai-control/`

## Requisitos y límites de voz
- El reconocimiento de voz depende de la compatibilidad del navegador y requiere HTTPS (salvo localhost) y permiso de micrófono. En Android, probar primero con Chrome.
- La voz de salida usa las voces instaladas/proporcionadas por el navegador y el sistema operativo. No equivale todavía a Piper ni a una voz clonada.
- Si el reconocimiento no está disponible, se puede escribir en el cuadro de chat.
- La conversación requiere un proveedor de IA real configurado y autenticación válida.
- Esta primera entrega no tiene acceso a ejecución de comandos, a la VPS ni al agente Telegram. No presenta acciones simuladas como reales. La integración de agentes y la voz Piper se harán en una fase posterior con autenticación y permisos propios.

## Prueba
1. Desplegar la rama/commit en el hosting conectado al repositorio.
2. Abrir `/gusty-ai-control/` por HTTPS.
3. Iniciar sesión con la contraseña de la consola.
4. Seleccionar un proveedor real configurado.
5. Dar permiso al micrófono y probar una consulta breve.
6. Instalar desde el menú del navegador si aparece la opción.
