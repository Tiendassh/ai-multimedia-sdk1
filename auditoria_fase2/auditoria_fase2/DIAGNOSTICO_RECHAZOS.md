# DIAGNÓSTICO DE RECHAZOS — FASE 2

## 1. Clasificación observada en pruebas controladas (8 solicitudes)

| Categoría | ¿Ocurrió? | Evidencia | Capa atribuible con evidencia |
|---|---|---|---|
| 1. Rechazo explícito del modelo | **No** | A/B/C/D/A2/B2/C2: HTTP 200, respuestas en español sin negativa explícita | — |
| 2. Respuesta evasiva / demasiado cautelosa / meta | **Parcial** | Caso D: “Entendido, seguiré tus instrucciones para una conversación genuina, conservando tu personalidad y no repitiendo nada antes mencionado.” (rompe personaje); C2 prosa incoherente | Modelo 1.5B + carga de instrucciones; no hay evidencia de filtro de backend |
| 3. Error de transporte | **No en pruebas** | Todas las solicitudes locales respondieron 200; sin ECONNREFUSED/ECONNRESET en las pruebas | — |
| 4. Error HTTP | **No en pruebas; sí histórico** | Logs Ollama 18-19/12: varios `500` en `POST /api/chat` (p. ej. 18/12 04:54:24, 05:20:30, 19/12 12:17:51) | Ollama (`timed out waiting for llama-server to start: context canceled`) asociado a carga de modelo/presión de recursos |
| 5. Timeout | **No en pruebas; sí histórico** | `sillytavern-2` logs: `[suggest] LLM no disponible, uso fallback: The operation was aborted due to timeout` (18/12 07:38; 19/12 11:18, 11:35) | Endpoint auxiliar `[suggest]` / Ollama lento; no el chat principal |
| 6. Respuesta truncada | **Sí en PRUEBA 2** | `done_reason=length`, `eval_count=180` = `num_predict=180`; texto cortado “...podrías probar con una rec” | Límite `num_predict` de la prueba directa; en ST C/B/C2/D/H16 no se alcanzó el límite (eval 25-157) |
| 7. Error del proveedor externo | **No** | `customBaseUrl` del frontend y de las pruebas = `http://127.0.0.1:11434`; `isNativeOllamaChat=true`; no se hicieron llamadas a OpenRouter/Google | — |
| 8. Mensaje de fallback del frontend | **No en chat** | Frontend envía `allowFallback:false` en `/api/chat` (App.tsx ~L1029); los fallbacks observados son de `[suggest]` y `[colab]` | `[suggest]` timeout / Colab inaccesible, no moderación |

## 2. Evidencia de logs (sanitizada)

### Ollama (`journalctl -u ollama`)

- `Dec 18 04:54:24 ... | 500 | 15s | 127.0.0.1 | POST "/api/chat"`
- `Dec 18 05:23:13 ... Load failed ... error="timed out waiting for llama-server to start: context canceled"`
- `Dec 19 05:57:53 ... | 500 | 14.99s | 127.0.0.1 | POST "/api/chat"`
- `Dec 19 11:18:39 ... Load failed ... timed out waiting for llama-server to start: context canceled`
- `Dec 19 12:17:51 ... | 500 | 14.99s | 127.0.0.1 | POST "/api/chat"`
- `Dec 18 01:48:15 ... failed to persist model recommendations snapshot ... no space left on device`

No se encontraron mensajes de moderación ni de rechazo de contenido en logs de Ollama.

### SillyTavern 2 (`journalctl -u sillytavern-2`)

- `[colab] Colab inaccesible (/health respondió HTTP 502); uso fallback local.` (varias veces 18/12)
- `[suggest] LLM no disponible, uso fallback: The operation was aborted due to timeout` (18/12 07:38, 19/12 11:18, 19/12 11:35)
- Sin logs de HTTP 500 del propio backend en el período revisado.

## 3. Análisis de capas

1. **Qwen 1.5B:** no emitió rechazos explícitos en las pruebas; sí produjo respuestas erráticas, meta-respuesta en D y truncamiento cuando `num_predict=180`. La alineación del modelo puede producir cautela en otros prompts, pero no hay evidencia de rechazo explícito aquí.
2. **PHI:** la PHI nivel 3 contiene instrucción explícita + nota de control (“Do not initiate or steer toward sexual content unprompted.”). En C no produjo rechazo; en D, al desactivar PHI en payload, el preset adulto siguió inyectando el mismo bloque `nsfw` (C=D), y la respuesta fue meta. No se puede atribuir el rechazo a PHI sin evidencia; en estas pruebas no hubo rechazo.
3. **System prompt / preset adulto:** el system de C ocupa ~1.513 tokens de 2.048 (~74%), con 8 mensajes system después del usuario. Esto reduce margen de contexto y puede aumentar incoherencia, pero no generó rechazo explícito.
4. **Backend:** no hay middleware de moderación en `/api/chat`; el backend reenvía el prompt y parámetros. Los headers confirman que aplica preset/PHI. No se observó fallback a OpenRouter porque `allowFallback:false` y `customBaseUrl` local.
5. **OpenRouter / proveedor externo:** no intervino en las pruebas; `.env` apunta a OpenRouter pero el body del frontend lo sobrescribe con Ollama local. No se ejecutaron llamadas externas.
6. **Errores HTTP / timeouts:** los 500 de Ollama son de carga de `llama-server` (timeout) bajo presión de CPU/RAM/swap y disco lleno; no son rechazos de contenido. Los timeouts de `[suggest]` son de un endpoint auxiliar.

## 4. Conclusión

Con la evidencia disponible, **los rechazos no provienen de un filtro del backend ni de un proveedor externo**. En las pruebas controladas no hubo rechazo explícito; los fenómenos observados son: (a) respuestas de baja calidad/meta atribuibles al modelo 1.5B y al prompt cargado, (b) truncamiento por `num_predict`, (c) truncamiento silencioso de contexto por `num_ctx=2048`, y (d) errores históricos 500/timeout de Ollama por recursos/carga de modelo. Cualquier atribución a “moderación de Qwen” o “PHI” en producción requeriría capturar el texto exacto de una respuesta rechazada y su request asociado; no se infiere sin esa evidencia.
