# Telegram bot — comandos de captura para La Clave Argentina

Estado: especificación funcional. No implica que el bot remoto ya haya sido actualizado ni desplegado.

## Objetivo

Usar el bot privado de proyecto como bandeja de entrada para que el responsable envíe desde el móvil referencias, vídeos, audios, imágenes, enlaces e ideas. El bot debe conservar el material y asociarlo a una ficha de trabajo; no debe publicar nada en la plataforma ni modificar servicios existentes automáticamente.

## Comandos

- `/start` — bienvenida y menú principal.
- `/ayuda` — lista de comandos y cómo enviar material.
- `/referencia` — iniciar una referencia; el siguiente mensaje multimedia o enlace se registra como referencia.
- `/personaje` — crear una ficha de personaje; solicitar nombre provisional y descripción. Permitir adjuntar imagen, vídeo o audio como referencia.
- `/voz` — registrar una referencia vocal: acento, edad adulta aproximada, energía, ritmo, timbre, humor, sarcasmo y límites. Guardar el texto descriptivo; no clonar voces ni asumir derechos sobre una grabación.
- `/experiencia` — registrar una experiencia de uso o una app de inspiración; aceptar vídeo, captura, audio o enlace.
- `/idea` — guardar una idea o función en texto.
- `/video` — marcar el siguiente vídeo como demostración de experiencia en vivo.
- `/audio` — marcar el siguiente audio como muestra de voz o conversación.
- `/estado` — mostrar el estado de recepción y las últimas referencias registradas.
- `/pendientes` — listar elementos que requieren clasificación o revisión humana.

## Flujo de recepción

1. El usuario ejecuta un comando o envía directamente un archivo.
2. El bot pregunta solo los metadatos que falten: categoría, título opcional y nota breve.
3. El bot confirma recepción con un identificador corto y categoría.
4. El archivo original se conserva sin recomprimir cuando la API de Telegram lo permita; guardar `file_id`, `file_unique_id`, MIME, tamaño, fecha, remitente autorizado y metadatos.
5. Guardar los registros en Supabase y los binarios en almacenamiento privado compatible con S3; no almacenar vídeos grandes como filas/base64 en Postgres.
6. Estados: `received`, `needs_review`, `reviewed`, `rejected`. Por defecto, todo material nuevo queda `needs_review`.
7. Responder con el identificador y estado. Si falla la persistencia, informar del error y no afirmar que quedó guardado.

## Seguridad y privacidad

- Lista de usuarios autorizados por Telegram user ID; denegar por defecto a otros.
- No solicitar ni mostrar tokens, contraseñas, claves de API ni secretos.
- No enviar archivos ni referencias a canales públicos automáticamente.
- No publicar perfiles, voces, imágenes ni vídeos sin revisión humana y comprobación de edad adulta, consentimiento y derechos de uso.
- Material íntimo o sexual: solo personas adultas, consentimiento verificable y derechos claros; rechazar contenido de menores o cualquier sexualización no consentida.
- Guardar secretos solo en variables de entorno del servidor.
- El bot de captura debe ejecutarse como servicio separado. No modificar, reiniciar ni reutilizar el servicio existente `agente-telegram.service` (puente OpenCode) sin inspección y autorización explícita.
- Evitar registrar el contenido sensible de mensajes en logs; registrar IDs y eventos mínimos.

## Integraciones previstas

- Supabase: tabla `project_inbox` con `id`, `telegram_user_id`, `telegram_message_id`, `category`, `title`, `note`, `telegram_file_id`, `telegram_file_unique_id`, `mime_type`, `file_size`, `storage_key`, `status`, `created_at`, `reviewed_at`.
- Object storage privado para binarios, con URLs firmadas de corta duración al revisarlos.
- Adaptadores futuros para ElevenLabs (voice agent / llamadas) y motores multimedia. No llamar a ElevenLabs ni generar contenido automáticamente al recibir una referencia.
- Los IDs de voz, agente y proveedor se guardan como metadatos no secretos. Las API keys nunca se guardan en filas ni se muestran al usuario.

## Criterios de aceptación

- Un usuario no autorizado no puede enviar ni consultar material.
- Un vídeo, audio, imagen, documento o enlace enviado se registra y devuelve un ID.
- El bot distingue referencias visuales, muestras de voz, demostraciones en vivo e ideas.
- Si Supabase o el almacenamiento fallan, el bot informa el fallo y no confirma persistencia.
- Reiniciar el bot no borra el historial.
- El servicio OpenCode existente permanece intacto.