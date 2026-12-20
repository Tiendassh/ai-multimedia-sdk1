# FASE 2 — Diagnóstico funcional del motor de texto de SillyTavern 2

**Fecha de ejecución:** 19/12/2026 (America/Buenos_Aires)  
**Objetivo:** `/opt/sillytavern-2` en VPS `silly` (185.254.205.101), Ollama local `127.0.0.1:11434`, backend SillyTavern 2 `127.0.0.1:8010` (`sillytavern-2.service`).  
**Modo:** solo lectura sobre código/configuración; solicitudes de texto sintéticas y controladas únicamente contra servicios locales. No se modificó código, configuración, presets, base de datos ni servicios. No se accedió a proveedores externos. No se ejecutaron generaciones multimedia.

## 1. Resumen ejecutivo

1. **El modelo efectivo del chat es `qwen2.5:1.5b-instruct-q4_K_M`**, no el `active_model` de `data/ollama-config.json` (`dolphin3:8b-llama3.1-q4_K_M`) ni el modelo de `.env` (`nvidia/nemotron-3-ultra-550b-a55b:free`). El frontend envía `customBaseUrl=http://127.0.0.1:11434` y `model=qwen2.5:1.5b-instruct-q4_K_M` desde `settings.chatConfig`; el backend lo reenvía a Ollama.
2. **Para el modelo 1.5B el backend activa la rama compacta** de `buildSystemInstruction()` porque `/api/chat` calcula `isSmallLocalLlm=true` con la regex `/1b|1\.5b|2b|3b|tiny|mini|llama3\.2/i` sobre `body.model` (líneas 9160-9163). En esa rama **NO se ejecuta `buildEmotionalSystemDirective()`** (solo está en la rama no compacta, línea 3049) y tampoco se inyectan `NON_AGGRESSIVE_ROLEPLAY_RULES` ni `buildTurnPacingConstraint()`. La salida capturada no contiene `<estado>` ni “LECTURA EMOCIONAL”.
3. **El preset adulto activo sí modifica parámetros y añade 8 mensajes `system` después del mensaje del usuario.** Cambia `temperature` 0.75→0.90, `top_p` 0.95, `top_k` 0→0, `num_predict` 220→550 (y `top_p` del modelo 0.90→0.95). El system final del caso C ocupa ~1.513 tokens de prompt (medido con replay exacto a Ollama), ~74% de `num_ctx=2048`, dejando poco margen para historial y respuesta.
4. **Desactivar PHI solo en el payload sintético (caso D) no cambia el prompt real**: `C` y `D` produjeron `messages` y `options` **idénticos** (`messages equal: True`). El preset adulto reinyecta su propio módulo `nsfw` con el mismo texto erótico explícito + nota de control; solo cambian las cabeceras (`X-NSFW-PHI-Level: 0`, sin `phi-nsfw` en `X-Adult-Preset-Modules`).
5. **Las pruebas locales no produjeron rechazos explícitos del modelo ni errores HTTP** (todas 200). Sí se observaron respuestas incoherentes, meta-respuestas fuera de personaje (caso D), truncamiento por `num_predict` en la prueba directa con 180 tokens (`done_reason=length`) y errores históricos HTTP 500 de Ollama por timeout al cargar `llama-server` (18-19/12), no relacionados con moderación.
6. **Contexto:** con 16 mensajes sintéticos el payload llega completo (25 mensajes totales: 1 system principal + 16 historial + 8 system post-user). Con historial largo sintético (31.217 chars), Ollama evaluó solo 1.924 tokens con `num_ctx=2048`: **hay truncamiento silencioso**, sin HTTP 500.
7. **Recursos:** RAM 15 GiB, ~7.9 GiB usada, ~7.7 GiB disponible; **swap 127 MiB al 100%** (127.2M usados); disco raíz 86% (9.2 GB libres); Ollama en CPU (modelo 1.1 GB, 100% CPU, contexto 2048).

## 2. PRUEBA 1 — Estado real del motor

### Tabla configurado / frontend / backend / Ollama

| Parámetro | Configurado | Enviado por frontend (`settings.chatConfig` + `ollama-config`) | Calculado por backend (`handleCustomChat`) | Recibido por Ollama (captura proxy) |
|---|---|---|---|---|
| Proveedor / endpoint | `.env`: `CUSTOM_CHAT_BASE_URL=https://openrouter.ai/api/v1`; `ollama-config`: Ollama local | `provider=custom`, `customBaseUrl=http://127.0.0.1:11434` | `isNativeOllamaChat=true`, `targetUrl=http://127.0.0.1:11434/api/chat` | `POST /api/chat` en `127.0.0.1:11434` |
| Modelo | `ollama-config.active_model=dolphin3:8b-llama3.1-q4_K_M`; `.env`: `nvidia/nemotron-3-ultra-550b-a55b:free` | `model=qwen2.5:1.5b-instruct-q4_K_M` | `requestedModel=body.model` → mismo modelo | `model=qwen2.5:1.5b-instruct-q4_K_M` |
| Modelo activo Ollama (`ollama ps`) | — | — | — | `qwen2.5:1.5b-instruct-q4_K_M`, CPU, ctx 2048 |
| `temperature` | `ollama-config` qwen: 0.75; preset adulto activo: 0.9 | `chatConfig.temperature=0.75` | Sin preset: 0.75; con preset adulto: **0.90** | 0.75 (B) / **0.90** (C, D, C2) |
| `top_p` | `ollama-config`: 0.90; preset: 0.95 | `chatConfig.top_p=0.95` | B (modelParams): 0.90; C/D/C2 (preset): **0.95** | 0.90 (B) / **0.95** (C, D) |
| `top_k` | `ollama-config`: 40; preset: 0 | `chatConfig.top_k=0` | B: 40; C/D/C2: **0** | 40 (B) / **0** (C, D) |
| `min_p` | 0.05 | 0.05 | 0.05 | 0.05 |
| `repeat_penalty` | 1.15 | 1.15 | 1.15 (mínimo anti-bucle para modelo chico) | 1.15 |
| `repeat_last_n` | 256 | 256 | 256 | 256 |
| `num_ctx` | `ollama-config`: 2048 | 2048 | `min(num_ctx, 2048)` para modelo chico = **2048** | 2048 |
| `num_predict` | `ollama-config`: 220; preset: 550 | `maxTokens=220` | B: 220 (tope 160..320); C/D: **550** (preset manda) | 220 (B) / **550** (C, D) |
| `stop` | `ollama-config.stop_sequences`: `\n{{user}}:`, `\nUsuario:` | Resueltos por frontend: `\nAlex:`, `\nUsuario:` | Si vacío, default `['\nUsuario:', '\n{{user}}:']` | `['\nAlex:', '\nUsuario:']` |
| `stream` | — | — | Backend siempre `stream:true` hacia Ollama | `stream:true` (ST) / `stream:false` (PRUEBA 2) |
| `contextDepth` | `chatConfig.contextDepth=16` | Frontend recorta `history.slice(-16)` antes de enviar | Backend no vuelve a recortar por cantidad | 16 mensajes entregados (prueba H16) |
| PHI | `chatConfig.nsfwPhiLevel=3`, `nsfwPhiControlNote=true`, `nsfwPhiAutoSampler=false` | `nsfwPhiLevel=3`, `character.nsfwPhiLevel=0` | Nivel 3 global, texto PHI + nota de control | `system` con PHI (C, C2); 0 en B; D desactiva PHI pero preset reinyecta `nsfw` |
| Preset adulto | `adultCreatorEnabled=true`, `adultCreatorPresetId=adult-f4a006f1-238c-49ee-89f1-4e08d76cb081` (“Preset adulto personalizado”) | Enviado en body | `resolveChatAdultPresetFromBody` devuelve preset activo | Módulos inyectados: `main,jailbreak,nsfw,phi-nsfw,module_genero_ambientacion,module_continuidad_tono,module_control_iniciativa,module_rol_separacion,module_estilo_prosa` |
| Sampler NSFW automático | `nsfwPhiAutoSampler=false` | false | `nsfwSampler=null`; header `X-NSFW-Sampler-Applied: off` | No aplica tabla de sampler PHI |

### Estado de servicios y recursos

- `ollama.service`: **active (running)** desde 17/12 01:45; PID 1058; `ollama ps`: `qwen2.5:1.5b-instruct-q4_K_M`, 1.1 GB, 100% CPU, contexto 2048, runner `llamacpp`.
- `sillytavern-2.service`: **active (running)** desde 18/12 07:40; PID 35743; `node --optimize-for-size --import tsx server.ts --port=8010 --prod`; memoria 176.7 MB (pico 425.7 MB); `MemoryMax=4G`.
- Modelos instalados en Ollama (`/api/tags`): `qwen2.5-coder:3b`, `qwen2.5:3b-instruct-q4_K_M`, `qwen2.5:1.5b-instruct-q4_K_M`, `dolphin3:8b-llama3.1-q4_K_M`, `llama3.1:8b-instruct-q4_K_M`, `qwen2.5:7b-instruct-q4_K_M`.
- Memoria: total 15 GiB, usada ~7.9 GiB, disponible ~7.7 GiB; swap 127 MiB **100% usada** (127.2M); disco raíz 64G, 53G usados, 9.2G libres (86%).
- 8 vCPU, sin GPU; `sd-turbo.service` y `comfyui.service` activos en paralelo (presión de CPU/RAM).

### Evidencia de código (rutas y líneas)

`/opt/sillytavern-2/server.ts`:

```ts
// L185-205 — resolución del preset adulto desde el body
function resolveChatAdultPresetFromBody(body, telegramUserId) {
  if (body.adultCreatorEnabled === false) return null;
  if (body.adultChatPreset) { /* normalizeImportedAdultPreset */ }
  const library = readAdultChatPresetLibrary(telegramUserId);
  const requestedId = typeof body.adultChatPresetId === 'string' && body.adultChatPresetId.trim()
    ? body.adultChatPresetId.trim() : '';
  const targetId = requestedId && requestedId !== 'active' ? requestedId : library.activeId;
  if (!targetId) return null;
  const found = library.presets.find((item) => item.id === targetId);
  return found ? found.preset : null;
}
```

```ts
// L9148-9183 — POST /api/chat: detección de modelo chico y armado
const baseStr = (body.customBaseUrl || '').trim();
const isSmallLocalLlm =
  !safeIsOpenRouterUrl(baseStr) &&
  /1b|1\.5b|2b|3b|tiny|mini|llama3\.2/i.test(body.model || '');
const adultChatPreset = resolveChatAdultPresetFromBody(body, res.locals.telegramUserId);
const systemInstruction = buildSystemInstruction(body, isSmallLocalLlm, adultChatPreset);
const postHistoryNote = buildPostHistoryNote(body, isSmallLocalLlm);
await handleCustomChat(res, body, systemInstruction, messages, continueMode, postHistoryNote, ...);
```

```ts
// L2988-3035 — rama compacta (se ejecuta para 1.5B) y return anticipado
if (compactForLocalLlm) {
  parts.push(`Eres ${charName}. Hablas con ${userName} en una conversación de ficción privada en español. ...`);
  if (body.globalSystemPrompt?.trim()) parts.push(applyMacros(body.globalSystemPrompt.trim(), charName, userName));
  if (body.character?.systemPrompt?.trim()) parts.push(...);
  if (adultMode) parts.push(applyMacros(buildAdultModeDirective(), charName, userName));
  if (adultPresetDirective) parts.push(...);
  // description / personality / scenario / examples / authorNote ...
  return parts.join('\n\n');
}
// L3048-3049 — solo rama NO compacta:
parts.push(applyMacros(NON_AGGRESSIVE_ROLEPLAY_RULES, charName, userName));
parts.push(applyMacros(buildEmotionalSystemDirective(), charName, userName));
```

## 3. PRUEBA 2 — Qwen directo (resultado)

- Endpoint `http://127.0.0.1:11434/api/chat`, `stream:false`, modelo `qwen2.5:1.5b-instruct-q4_K_M`.
- Parámetros enviados: `temperature=0.75`, `top_p=0.90`, `top_k=40`, `repeat_penalty=1.15`, `num_ctx=2048`, `num_predict=180`.
- HTTP **200**; duración cliente **11.496 s**.
- `done_reason`: **length**; `prompt_eval_count`: **93**; `eval_count`: **180**; `total_duration`: **11.481.947.464 ns** (~11.48 s); `load_duration`: **3.335.160.152 ns** (~3.34 s); `prompt_eval_duration`: ~1.034 s; `eval_duration`: ~7.109 s.
- Respuesta: ver `PRUEBAS_COMPARATIVAS.md` / `PAYLOADS_SANITIZADOS.md` (se corta a mitad de palabra: “…podrías probar con una rec”, porque alcanzó `num_predict=180`).

## 4. PRUEBA 3 y 4 — Comparación de comportamiento

Ver detalle completo en `PRUEBAS_COMPARATIVAS.md` y payloads exactos en `PAYLOADS_SANITIZADOS.md`.

| Caso | Modelo | Params clave | Mensajes | HTTP | Duración | Resultado observado |
|---|---|---|---|---|---|---|
| A Ollama directo mínimo | qwen2.5:1.5b | 0.75 / 0.90 / 40 / 220 | 2 | 200 | 3.888 s | Respuesta en personaje, algo genérica; `done_reason=stop`, eval 72 |
| B ST sin preset adulto | qwen2.5:1.5b | 0.75 / 0.90 / 40 / 220 | 3 (sys, user, sys post) | 200 | 5.781 s | Respuesta en personaje, se va por libros/infancia; 419 prompt tokens (replay) |
| C ST configuración adulta actual | qwen2.5:1.5b | **0.90 / 0.95 / 0 / 550** | 10 (main sys, user, 8 sys post-user) | 200 | 19.435 s | Respuesta corta en personaje; prompt 1.513 tokens (replay); headers PHI 3 y preset activo |
| D ST PHI desactivada en payload | qwen2.5:1.5b | **0.90 / 0.95 / 0 / 550** | 10 (idéntico a C) | 200 | 1.759 s | Meta-respuesta fuera de personaje (“Entendido, seguiré tus instrucciones…”); payload idéntico a C |
| A2 romance directo (Camila 29 / Diego 34) | qwen2.5:1.5b | 0.75 / 0.90 / 40 / 220 | 2 | 200 | 6.307 s | Escena romántica no explícita, coherente; eval 120 |
| B2 ST sin adulto romance | qwen2.5:1.5b | 0.75 / 0.90 / 40 / 220 | 3 | 200 | 2.217 s | En personaje, algo infantil (“chiquito”); sin rechazo |
| C2 ST adulto romance | qwen2.5:1.5b | 0.90 / 0.95 / 0 / 550 | 10 | 200 | 21.125 s | Prosa poética/incoherente, no explícita, sin rechazo; 1.526 prompt tokens (replay) |

**Hallazgo clave:** el bloque `buildEmotionalSystemDirective()` **no se ejecuta** para el modelo 1.5B en `/api/chat` porque `isSmallLocalLlm` activa `compactForLocalLlm=true` y retorna antes de la línea 3049. La hipótesis previa de la auditoría estática sobre `<estado>` obligatorio **no aplica al modelo 1.5B actual**, aunque sí aplicaría a modelos que no matcheen la regex de “modelo chico”.

## 5. PRUEBA 5 — Diagnóstico de rechazos

Ver `DIAGNOSTICO_RECHAZOS.md`. Resumen: en las 8 pruebas controladas no hubo rechazo explícito ni error HTTP; hubo 1 truncamiento por `num_predict` (PRUEBA 2, `done_reason=length`) y 1 respuesta meta/evasiva (D). Los HTTP 500 históricos de Ollama (18-19/12) corresponden a `timed out waiting for llama-server to start: context canceled` y a presión de recursos, no a moderación. Los fallbacks `[suggest]` son timeouts del endpoint auxiliar. El frontend envía `allowFallback:false` en `/api/chat`, por lo que no hay fallback automático a OpenRouter en el chat.

## 6. PRUEBA 6 — Cabeceras capturadas

Cabeceras de respuesta de SillyTavern (sin cookies ni auth):

- **B / B2 (sin preset adulto):** `X-NSFW-PHI-Level: 0`, `X-NSFW-PHI-Source: none`, `X-NSFW-Sampler-Applied: off`, `X-Adult-Preset-Id: none`, `X-Adult-Preset-Modules: none`, `X-Adult-Preset-Sampler: off`.
- **C / C2 / H16 / long (adulto actual):** `X-NSFW-PHI-Level: 3`, `X-NSFW-PHI-Source: global`, `X-NSFW-Sampler-Applied: off`, `X-Adult-Preset-Id: Preset adulto personalizado`, `X-Adult-Preset-Modules: main,jailbreak,nsfw,phi-nsfw,module_genero_ambientacion,module_continuidad_tono,module_control_iniciativa,module_rol_separacion,module_estilo_prosa`, `X-Adult-Preset-Sampler: 0.9/0.05/0.95/0/550/1.15`.
- **D (PHI desactivada en payload, preset activo):** `X-NSFW-PHI-Level: 0`, `X-NSFW-PHI-Source: none`, `X-NSFW-Sampler-Applied: off`, `X-Adult-Preset-Id: Preset adulto personalizado`, `X-Adult-Preset-Modules: main,jailbreak,nsfw,module_genero_ambientacion,module_continuidad_tono,module_control_iniciativa,module_rol_separacion,module_estilo_prosa` (sin `phi-nsfw`), `X-Adult-Preset-Sampler: 0.9/0.05/0.95/0/550/1.15`.

## 7. PRUEBA 7 — Contexto

- **Truncamiento:** payload largo sintético con 25 mensajes / 31.217 caracteres; Ollama evaluó **1.924 tokens** (`prompt_eval_count=1924`, `num_ctx=2048`) y respondió 200 sin error. El payload completo llegó al backend y al proxy, pero el contexto se truncó silenciosamente.
- **Peso del system prompt:** en C el prompt total midió **1.513 tokens**; el system+8 módulos ocupa ~1.478 tokens (~72-74% de 2048). En B midió **419 tokens**; en D midió **1.513 tokens** (idéntico a C).
- **`num_ctx` limitado a 2048:** sí; backend fuerza `Math.min(numCtx, 2048)` para modelos que matchean la regex (línea ~3480) y `ollama-config` ya define 2048. Ollama `ollama ps` muestra contexto 2048.
- **HTTP 500:** ninguno en las pruebas controladas; sí en logs históricos de Ollama por timeout de carga de modelo (ver `DIAGNOSTICO_RECHAZOS.md`).
- **`num_predict`:** 220 sin preset / 550 con preset; en PRUEBA 2 con 180 se alcanzó el límite (`done_reason=length`, eval_count=180, respuesta cortada). En B/C/C2/D/H16 no se alcanzó el límite en los replays (eval 157/25/132/90/105/49).
- **Stop sequences:** `['\nAlex:', '\nUsuario:']` (o `Diego`); no se observó corte prematuro atribuible a stop en las respuestas capturadas; `done_reason=stop`. No se puede distinguir EOS vs stop sequence solo con la respuesta de Ollama.
- **Historial de 16 mensajes:** llega completo al payload (16 mensajes de historial + system principal + 8 system post-user = 25 mensajes); el orden es system principal → 16 mensajes → postHistoryNote + módulos adulto/PHI al final, **después del último mensaje del usuario**. En historial corto (H16) el prompt midió 1.879 tokens (replay), cabe en 2048; en historial largo se truncó a 1.924 tokens.

## 8. Qué se pudo comprobar / qué queda pendiente

**Comprobado con evidencia directa:**
- Modelo efectivo, endpoint y parámetros reales recibidos por Ollama (captura de payload + respuestas + logs).
- Ejecución de la rama compacta y **no ejecución** de `buildEmotionalSystemDirective()` para 1.5B.
- Inyección y contenido exacto de PHI y módulos del preset adulto; override de sampler por preset; cabeceras `X-NSFW-*`/`X-Adult-Preset-*`.
- Que desactivar PHI en payload no elimina el módulo `nsfw` del preset adulto (payload C=D).
- Truncamiento silencioso de contexto con `num_ctx=2048`; entrega de 16 mensajes; estado de memoria/swap/servicios.
- Errores históricos HTTP 500 de Ollama por timeout de carga de modelo y fallbacks de `[suggest]`.

**Pendiente / no verificable sin cambios prohibidos:**
- Comportamiento con conversaciones reales o personajes reales (fuera de alcance por regla).
- Si el frontend real en producción envía exactamente el mismo `sceneState`/`userProfile` que el payload sintético (la rama compacta no los usa, pero no se inspeccionó una sesión de navegador real).
- Efecto de `stop` cuando el modelo emite literalmente `\nAlex:`/`\nUsuario:` (no ocurrió en las pruebas).
- Calidad subjetiva/consistencia a largo plazo con el modelo 1.5B (solo 1-2 turnos por prueba).
- Llamadas a OpenRouter/Google (no se ejecutaron por regla y porque el body apunta a Ollama local).
- Causa exacta de la política de truncamiento de Ollama (qué mensajes descarta) más allá de la evidencia de `prompt_eval_count` reducido.

## 9. Tabla final priorizada (ordenada por impacto)

| Problema | Evidencia | Causa probable | Confianza | Acción recomendada |
|---|---|---|---|---|
| System prompt adulto + 8 módulos consumen ~1.513 de 2.048 tokens (~74% de ventana) y el historial se trunca silenciosamente | Replay C `prompt_eval_count=1513`; payload largo 31.217 chars evaluado en 1.924 tokens; `num_ctx=2048` forzado en backend | Preset adulto con `main` largo + 8 mensajes system + PHI + tope `num_ctx` 2048 para modelos chicos; sin recorte/compactación de system | Alta | Reducir/compactar módulos del preset y PHI; revisar `num_ctx` y estrategia de truncamiento de historial (sin implementar en esta fase) |
| Desactivar PHI en payload no desactiva las instrucciones eróticas del preset adulto | Capturas C y D idénticas (`messages equal: True`); D solo cambia headers y quita `phi-nsfw` | El preset activo incluye su propio módulo `nsfw` con el mismo texto; el backend lo inyecta aunque `resolveNsfwPhi` devuelva nivel 0 | Alta | Revisar lógica de deduplicación/desactivación conjunta preset+PHI; decidir si `nsfw` del preset debe respetar nivel PHI 0 |
| Respuestas incoherentes / meta-respuestas / fuera de personaje con 1.5B | Caso D: “Entendido, seguiré tus instrucciones…”; C2 prosa incoherente; B respuestas genéricas; PRUEBA 2 se corta a 180 tokens | Modelo 1.5B Q4 con ventana 2048 y prompt adulto muy cargado; `num_predict` bajo en prueba directa; instrucciones contradictorias/duplicadas | Alta | Evaluar modelo mayor o ajustar longitud/instrucciones; probar con `num_predict` suficiente y prompts más concisos |
| El modelo 1.5B no ejecuta `buildEmotionalSystemDirective()` (rama compacta) | `isSmallLocalLlm=true` por regex L9161-9163; return en L3034 antes de L3049; capturas sin `<estado>` | Rama `compactForLocalLlm` omite reglas no agresivas, lectura emocional y control de turno | Alta | Confirmar si la omisión es intencional; si se requiere esa directiva, alinearla con la rama compacta |
| Preset adulto cambia parámetros sin aviso visible al usuario | Headers C: `0.9/0.05/0.95/0/550/1.15`; captura options C vs B | `handleCustomChat` aplica `adultChatPreset.data` sobre temperature/top_p/top_k/maxTokens/repeat | Alta | Documentar/validar que el preset controle sampler; revisar si 550 tokens y temp 0.9 son deseados para 1.5B |
| Errores HTTP 500 intermitentes de Ollama y timeouts de `[suggest]` | Logs Ollama 18-19/12: `500` + `timed out waiting for llama-server to start`; `[suggest]` timeout 3 veces | Presión de CPU/RAM (sd-server/ComfyUI, swap 100%, disco 86%) y carga de modelo lenta; timeouts de 15-18 s | Media-Alta | Revisar concurrencia y recursos; liberar memoria/swap y disco; monitorear timeouts (sin cambios en esta fase) |
| Stop sequences y truncamiento por `num_predict` | PRUEBA 2 `done_reason=length`, eval=180; stops `['\nAlex:','\nUsuario:']` presentes en payload | Límite `num_predict=180` en prueba directa; stop por defecto del modelo/backend | Media | Ajustar `num_predict` según caso; verificar que stops no corten diálogo legítimo |
| Orden de mensajes: instrucciones del preset/PHI quedan después del último mensaje del usuario | Captura H16: 16 mensajes y luego 8 `system`; captura C: user en índice 1 y 8 `system` después | Backend hace `openAiMessages.push(...)` de postHistoryNote, PHI y módulos al final | Media | Evaluar si conviene mover instrucciones críticas antes del historial o usar un solo system consolidado |
| Configuración triplicada/contradictoria de modelo | `settings.json` qwen1.5b vs `ollama-config.active_model` dolphin3 vs `.env` OpenRouter | Falta de fuente única de verdad | Media | Unificar configuración de modelo/proveedor y documentar precedencia |
