# GUSTY AI CONTROL — Etapa Ollama + voz en tiempo real

## Decisiones confirmadas

- Proveedor de conversación inicial: **Ollama**.
- Prioridad de interacción: **voz en tiempo real**.
- Repositorio y servicio: se conserva `Tiendassh/ai-multimedia-sdk1` y el servicio Render existente.
- No se agrega dependencia obligatoria de OpenAI API ni se envían claves al navegador.
- Los cambios de esta etapa se trabajan en una rama separada; no se publican en `main` hasta completar las verificaciones.

## Lo que el código ya puede hacer

| Capacidad | Estado comprobado en el repositorio |
| --- | --- |
| Adaptador Ollama | Implementado en `server/providers/chat/ollama.ts`. |
| Chat Ollama | Implementado contra `/api/chat`. |
| Respuesta de texto progresiva | Implementada con streaming NDJSON de Ollama y SSE hacia el navegador. |
| Selección de proveedor preferido | Esta rama incorpora `DEFAULT_CHAT_PROVIDER=ollama` y lo prioriza en la consola cuando está configurado. |
| Dictado de voz | Usa `SpeechRecognition` / `webkitSpeechRecognition` del navegador; no está garantizado en todos los navegadores Android. |
| Lectura de respuestas | Usa `SpeechSynthesis` del dispositivo; no es audio generado ni transmitido por Piper. |
| Conversación de voz continua | No implementada. El reconocimiento actual es por turnos (`continuous = false`). |
| Audio bidireccional WebRTC | No implementado. |
| STT propio en servidor | No implementado ni verificado en esta aplicación. |
| TTS incremental de servidor | No implementado en el canal de chat. Los trabajos multimedia de audio son otra API y no son un canal de voz en vivo. |

**Conclusión:** Ollama ya puede ser el motor de texto y entregar fragmentos progresivos. La aplicación todavía no ofrece una llamada de voz en tiempo real. No se debe mostrar un estado «Realtime conectado» hasta que el canal de audio completo pase las pruebas.

## Arquitectura objetivo sin proveedor de IA pago

1. **Consola web:** captura el micrófono con permiso explícito y presenta estados de escucha, procesamiento, habla e interrupción.
2. **Puente de voz en la VPS:** recibe audio por una conexión cifrada y autenticada; aplica detección de actividad de voz (VAD) y reconocimiento de voz (STT).
3. **Ollama:** recibe la transcripción y devuelve texto progresivo mediante el adaptador existente.
4. **TTS de baja latencia:** convierte la respuesta en fragmentos de audio reproducibles en orden. Piper es un candidato a validar, no una capacidad que esta rama dé por conectada.
5. **Interrupción / barge-in:** si el usuario vuelve a hablar, detener el audio saliente, cancelar la generación actual y abrir un nuevo turno.
6. **Render como coordinador:** emite credenciales efímeras de sesión y valida usuario, origen, expiración y límites. No guarda secretos de voz en el navegador.

La primera implementación debe reutilizar el proveedor Ollama existente. No se debe usar OpenAI Realtime como sustituto del motor de conversación, porque cambiaría la decisión de proveedor que confirmó el usuario.

## Conectividad y seguridad obligatorias

- Render necesita alcanzar Ollama mediante una ruta privada o un túnel HTTPS autenticado. La URL de Ollama se configura solo en el backend con `OLLAMA_BASE_URL`.
- No exponer directamente los puertos de Ollama, STT o TTS a Internet.
- No aceptar URLs de destino, modelos, comandos ni rutas de sistema enviados libremente por el navegador.
- El puente de voz debe validar sesiones de corta duración, usuario autenticado, origen permitido, tamaño/duración del audio, concurrencia y rate limit.
- Cancelar STT, generación Ollama y TTS al colgar o interrumpir.
- No registrar audio crudo ni credenciales en logs por defecto.
- Mantener la sesión y el historial bajo controles de autenticación existentes.

## Bloqueos que deben resolverse antes del modo llamada

1. Verificar desde Render la conectividad real y autenticada hacia Ollama en la VPS; la presencia de `OLLAMA_BASE_URL` solo prueba configuración, no disponibilidad.
2. Auditar en la VPS los servicios reales de STT y TTS, sus endpoints, formatos, latencia, uso de RAM/CPU y autenticación.
3. Elegir e instalar/validar STT en español. El inventario de la VPS por sí solo no demuestra que exista un endpoint STT operativo.
4. Confirmar que el TTS elegido puede producir audio en fragmentos suficientemente cortos para una conversación natural.
5. Elegir transporte de audio (WebRTC o WebSocket con audio segmentado) después de medir latencia y compatibilidad en Android/Brave.
6. Definir una ruta privada Render ↔ VPS y probar reconexión, expiración y revocación.

La VPS conocida tiene recursos limitados y no dispone de GPU dedicada; por eso no se debe prometer baja latencia de STT hasta medir un modelo concreto con audio real.

## Plan de implementación

### Etapa A — Preferencia Ollama (incluida en esta rama)
- Añadir `DEFAULT_CHAT_PROVIDER`, con valor inicial `ollama`.
- Exponer el proveedor preferido en la respuesta autenticada de `/api/chat/providers`.
- Seleccionar Ollama primero en la consola si está configurado; si no lo está, mantener fallback al primer proveedor real disponible.
- Añadir cobertura de API para el nuevo contrato.
- No cambiar el modelo por defecto del usuario: `OLLAMA_DEFAULT_MODEL` sigue siendo configurable en Render.

### Etapa B — Auditoría y prueba de voz
- Probar desde Render el endpoint Ollama sin exponer la API al navegador.
- Auditar STT/TTS de la VPS y medir latencia por etapa.
- Crear contrato versionado de sesión de voz, límites de audio y eventos.
- No habilitar el botón de llamada hasta que haya un camino de audio real extremo a extremo.

### Etapa C — Llamada en tiempo real
- Crear gateway de voz autenticado y conexión cifrada.
- Implementar captura, VAD, STT, streaming Ollama, TTS por fragmentos y cancelación.
- Agregar UI de llamada con indicador de audio real, transcripción, silencio y colgar.
- Mantener dictado/lectura actuales como fallback claramente etiquetado.

## Criterios de aceptación antes de publicar

- [ ] `npm run lint` sin errores.
- [ ] `npm test` completo aprobado.
- [ ] `npm run build` aprobado.
- [ ] La API anuncia `defaultProviderId` y solo expone metadatos, nunca secretos.
- [ ] Con Ollama y otro proveedor configurados, la consola selecciona Ollama por defecto.
- [ ] Si Ollama no está configurado, la consola no queda bloqueada y permite el fallback.
- [ ] Prueba real de chat streaming contra el Ollama de la VPS.
- [ ] Prueba de micrófono y salida de audio en Android/Brave, con permisos denegados y reconexión.
- [ ] Prueba de interrupción: hablar durante la respuesta cancela generación y audio anterior.
- [ ] Prueba de carga/latencia y límites de concurrencia.
- [ ] Verificación de que no se expusieron puertos ni secretos.
- [ ] Revisión del diff y aprobación antes de integrar en `main`.

## Variables de entorno de esta etapa

```env
DEFAULT_CHAT_PROVIDER=ollama
OLLAMA_BASE_URL=https://<ruta-privada-o-tunel-autenticado>
OLLAMA_DEFAULT_MODEL=<modelo-instalado-en-la-vps>
```

No copiar literalmente los valores entre corchetes. La URL debe ser la ruta segura real y el modelo debe coincidir con uno instalado. No introducir credenciales en el frontend.
