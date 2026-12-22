# GUSTY AI CONTROL — etapa Ollama + voz en tiempo real

Estado de este documento: preparación técnica en rama de trabajo. No habilita ni publica una llamada de voz.

## Decisiones confirmadas
- Motor conversacional inicial: Ollama.
- Prioridad de interacción: voz en tiempo real.
- La aplicación continúa dentro de este repositorio y del servicio Render existente.
- El modelo se selecciona mediante `OLLAMA_DEFAULT_MODEL`; no se fija un nombre de modelo hasta verificar qué etiqueta está disponible en el servidor Ollama.

## Capacidades verificadas en el código
- El registro ya incluye un proveedor `ollama` que usa `POST /api/chat`.
- El adaptador soporta streaming NDJSON y cancelación mediante `AbortSignal`.
- La ruta de chat ya puede enviar deltas SSE al navegador.
- La interfaz web actual usa `SpeechRecognition` (cuando el navegador lo ofrece) para dictado de un turno y `speechSynthesis` para leer la respuesta una vez recibida.
- La interfaz no mantiene una sesión de audio abierta, no transmite audio al backend y no tiene canal WebRTC/WebSocket de voz.
- No hay un endpoint de sesión de voz ni un flujo de audio entrante/saliente en el servidor actual.

## Cambios de preparación en esta rama
1. Si Ollama está configurado, la interfaz lo selecciona primero; no desplaza a otros proveedores si Ollama no está disponible.
2. El adaptador acepta `OLLAMA_API_KEY` como Bearer token hacia un proxy autenticado delante de Ollama.
3. El streaming procesa también el último objeto NDJSON cuando el servidor cierra la conexión sin un salto de línea final.
4. Se agrega una prueba automatizada para el Bearer token y el último fragmento NDJSON.
5. Render y `.env.example` declaran las variables de configuración, sin incluir secretos.

## Arquitectura objetivo de voz con Ollama
Ollama permanece como cerebro de texto. La voz requiere servicios separados:
1. Navegador móvil: captura de micrófono y reproducción de audio; estados visuales de escucha, pensamiento y habla.
2. Transporte de sesión autenticado y bidireccional (WebSocket o WebRTC con señalización propia). Debe soportar reconexión, cierre, cancelación y *barge-in* (interrumpir a Cami mientras habla).
3. STT de streaming para convertir voz entrante en texto parcial/final. El motor y su disponibilidad real aún deben auditarse; no se presume que esté instalado.
4. Ollama: recibe turnos/transcripciones y emite tokens en streaming.
5. TTS de streaming: sintetiza fragmentos de respuesta en español argentino y permite cortar el audio al interrumpir.
6. Orquestador de sesión: sincroniza turnos, buffers, límites de tamaño/tiempo, errores y telemetría sin guardar audio por defecto.

No se debe llamar a esto “OpenAI Realtime”: esa API no es compatible con Ollama. La opción seleccionada es una tubería de voz propia con Ollama + STT + TTS.

## Conectividad y seguridad obligatorias
- Render no puede alcanzar `127.0.0.1:11434` de la VPS: localhost en Render apunta al contenedor de Render.
- `OLLAMA_BASE_URL` debe ser una URL HTTPS pública o una ruta privada/túnel estable accesible desde Render.
- No publicar el puerto 11434 directamente en Internet.
- El proxy inverso debe validar `Authorization: Bearer <OLLAMA_API_KEY>`; Ollama no aplica ni verifica por sí mismo esta clave. El proxy debe aplicar TLS, límites de petición, allowlist cuando sea viable y logs sin secretos.
- Guardar `OLLAMA_API_KEY` solo como secreto en Render y nunca enviarlo al navegador ni incluirlo en respuestas públicas.
- El endpoint de voz futuro debe requerir sesión autenticada, límites de duración/tamaño y cierre inmediato al cerrar sesión.
- No persistir audio/transcripciones por defecto; definir retención y consentimiento antes de habilitar almacenamiento.

## Verificaciones necesarias antes de habilitar o publicar voz
- Confirmar desde Render conectividad TLS al proxy y autenticación correcta; rechazar solicitudes sin token o con token inválido.
- Consultar `/api/tags` por un canal administrativo seguro para verificar el nombre exacto del modelo instalado.
- Probar chat normal, streaming, cancelación, error de modelo inexistente y desconexión.
- Auditar el contrato real del puente de voz existente en la VPS y la disponibilidad/versión de Piper; confirmar un motor STT de streaming.
- Medir latencia de STT, primer token de Ollama y primer fragmento TTS en red móvil.
- Probar español rioplatense, ruido, silencios, pérdida de red, reconexión y *barge-in*.
- Verificar que el audio no se envía a proveedores externos inesperados.
- Ejecutar CI: lint, pruebas y build. No integrar a `main` si cualquiera falla.

## Criterio de aceptación de “Realtime”
La función solo puede anunciarse como llamada en tiempo real cuando el usuario pueda hablar sin pulsar el micrófono por cada turno, recibir voz progresiva mientras Cami genera la respuesta, interrumpirla hablando, ver el estado real de la sesión y finalizarla; todo ello con autenticación y pruebas de extremo a extremo.

## Configuración posterior (no activar hasta tener proxy)
- `OLLAMA_BASE_URL=https://<host-seguro>/ollama` (ejemplo ilustrativo; no usar hasta desplegar el proxy).
- `OLLAMA_API_KEY=<secreto compartido con el proxy>`.
- `OLLAMA_DEFAULT_MODEL=<etiqueta exacta confirmada en /api/tags>`.

No se publica ninguna URL ni clave ficticia en este documento.
