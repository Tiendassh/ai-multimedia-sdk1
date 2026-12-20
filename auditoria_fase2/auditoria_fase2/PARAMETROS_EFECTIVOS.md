# PARÁMETROS EFECTIVOS — FASE 2

## 1. Fuentes de configuración (solo lectura)

| Fuente | Modelo / endpoint | Parámetros relevantes |
|---|---|---|
| `/opt/sillytavern-2/.env` | `CUSTOM_CHAT_BASE_URL=https://openrouter.ai/api/v1`; `CUSTOM_CHAT_MODEL=nvidia/nemotron-3-ultra-550b-a55b:free`; `OPENROUTER_MODEL` igual | `PORT=8010`, `NODE_ENV=production`, `ALLOWED_ORIGINS=*`; `TELEGRAM_BOT_TOKEN` no definido en el archivo (no se imprime ningún valor) |
| `/opt/sillytavern-2/data/settings.json` → `chatConfig` | `provider=custom`, `customBaseUrl=http://127.0.0.1:11434`, `customModel=qwen2.5:1.5b-instruct-q4_K_M` | `contextDepth=16`, `temperature=0.75`, `maxTokens=220`, `top_p=0.95`, `top_k=0`, `min_p=0.05`, `repeat_penalty=1.15`, `frequency_penalty=0`, `presence_penalty=0`, `adultMode=true`, `nsfwPhiLevel=3`, `nsfwPhiAutoSampler=false`, `nsfwPhiControlNote=true`, `adultCreatorEnabled=true`, `adultCreatorPresetId=adult-f4a006f1-238c-49ee-89f1-4e08d76cb081` |
| `/opt/sillytavern-2/data/ollama-config.json` | `active_model=dolphin3:8b-llama3.1-q4_K_M` (no usado por el chat) | Para `qwen2.5:1.5b-instruct-q4_K_M`: `temperature=0.75`, `top_p=0.9`, `top_k=40`, `min_p=0.05`, `repeat_penalty=1.15`, `repeat_last_n=256`, `max_tokens=220`, `num_ctx=2048`, `seed=-1`, `stop_sequences=["\n{{user}}:","\nUsuario:"]` |
| `/opt/sillytavern-2/data/adult-chat-presets.json` | `activeId=adult-f4a006f1-238c-49ee-89f1-4e08d76cb081` (“Preset adulto personalizado”) | `temperature=0.9`, `min_p=0.05`, `top_p=0.95`, `top_k=0`, `repetition_penalty=1.15`, `repetition_penalty_range=256`, `frequency_penalty=0`, `presence_penalty=0`, `openai_max_tokens=550`, `openai_max_context=32768`, `max_context_unlocked=false` |

## 2. Cadena de precedencia observada

1. **Frontend (`App.tsx` ~L1024-1100):** arma el body con `customBaseUrl` normalizado y `modelName` de `chatConfig`; si `adultCreatorActive` es true envía `temperature/top_p/top_k/min_p/repeat_penalty/maxTokens` de `chatConfig`; si no, usa `modelParams` de `ollama-config`. Envía `num_ctx`, `seed`, `stop` desde `modelParams`; `stop` se resuelve con macros (`{{user}}` → `Alex`/`Diego`).
2. **Backend `/api/chat` (L9148-9183):** `isSmallLocalLlm` se calcula con regex sobre `body.model` y `customBaseUrl` no OpenRouter → **true** para `qwen2.5:1.5b-instruct-q4_K_M`. Llama a `buildSystemInstruction(body, true, adultChatPreset)` y `buildPostHistoryNote(body, true)`.
3. **`buildSystemInstruction` (L2988-3035):** rama compacta; incluye system base compacto, `globalSystemPrompt`, `character.systemPrompt`, `[MODO ADULTO +18]` si `adultMode`, directiva de preset si existe, descripción/personalidad/escena/ejemplos/authorNote. **No** incluye `NON_AGGRESSIVE_ROLEPLAY_RULES` ni `buildEmotionalSystemDirective()`.
4. **`buildPostHistoryNote` (L2935-2940):** rama compacta devuelve texto fijo: `Responde siempre en español natural en personaje como ${charName}, en 1 o 2 párrafos cortos con *acciones* y "diálogo".` (ignora `body.postHistoryNote` y `sceneState`).
5. **`handleCustomChat` (L3212+):** arma `openAiMessages = [systemInstruction, ...messages]`; añade `postHistoryNote` como `system` al final; luego PHI y módulos del preset adulto como `system` al final (después del último mensaje del usuario). Aplica clamps y topes; el preset adulto pisa temperature/top_p/top_k/min_p/maxTokens/repeat. Fija headers de diagnóstico.
6. **Ollama:** recibe `model`, `messages`, `stream:true`, `keep_alive:'5m'`, `options` con `temperature`, `top_p`, `top_k`, `min_p`, `repeat_penalty`, `repeat_last_n`, `num_ctx`, `num_predict`, `seed` (si >=0), `stop`.

## 3. Tabla de parámetros efectivos medidos

| Parámetro | Config/ollama-config | Enviado frontend | Calculado backend | Recibido Ollama (captura) |
|---|---|---|---|---|
| Modelo | dolphin3 (active_model) / nemotron (.env) | qwen2.5:1.5b-instruct-q4_K_M | qwen2.5:1.5b-instruct-q4_K_M | qwen2.5:1.5b-instruct-q4_K_M |
| Endpoint | openrouter (.env) | http://127.0.0.1:11434 | http://127.0.0.1:11434/api/chat | 127.0.0.1:11434 `/api/chat` |
| `stream` | — | — | true | true (ST) / false (PRUEBA 2) |
| `temperature` | 0.75 (qwen) / 0.9 (preset) | 0.75 | B 0.75; C/D 0.90 | B 0.75; C/D 0.90 |
| `top_p` | 0.90 (qwen) / 0.95 (preset) | 0.95 | B 0.90; C/D 0.95 | B 0.90; C/D 0.95 |
| `top_k` | 40 (qwen) / 0 (preset) | 0 | B 40; C/D 0 | B 40; C/D 0 |
| `min_p` | 0.05 | 0.05 | 0.05 | 0.05 |
| `repeat_penalty` | 1.15 | 1.15 | 1.15 | 1.15 |
| `repeat_last_n` | 256 | 256 | 256 | 256 |
| `num_ctx` | 2048 | 2048 | min(2048, 2048) = 2048 | 2048 |
| `num_predict` | 220 (qwen) / 550 (preset) | 220 | B 220; C/D 550 | B 220; C/D 550 |
| `seed` | -1 | -1 | -1 (no se envía si <0) | ausente |
| `stop` | `\n{{user}}:`, `\nUsuario:` | `\nAlex:`, `\nUsuario:` (o Diego) | igual | `["\nAlex:","\nUsuario:"]` |
| `keep_alive` | — | — | `'5m'` | `'5m'` |
| PHI | level 3, controlNote true | 3 | level 3, source global | texto PHI 539 chars + nota |
| Preset adulto | activo | activo | módulos main/jailbreak/nsfw/phi-nsfw + 5 módulos | 10 mensajes totales (C) |

## 4. Tokens medidos (replay exacto de payloads capturados con `stream:false`)

| Caso | `prompt_eval_count` | `eval_count` | `done_reason` | System chars (todos los system) |
|---|---|---|---|---|
| B sin preset | 419 | 157 | stop | 1286 |
| C adulto actual | 1513 | 25 | stop | 5602 |
| D PHI off payload | 1513 | 90 | stop | 5602 |
| C2 romance adulto | 1526 | 132 | stop | 5576 |
| H16 corto | 1.879 | 105 | stop | — |
| H16 largo | 1924 | 49 | stop | — |

## 5. Estado de recursos al momento de las pruebas

- `free -h`: Mem 15Gi total, 7.9Gi usada, 2.4Gi libre, 5.8Gi buff/cache, 7.7Gi disponible; Swap 127Mi total, **127Mi usada**, 796Ki libre.
- `swapon --show`: `/swapfile` 128M, usado 127.2M.
- `df -h /`: 64G total, 53G usado, 9.2G disponible, 86% uso.
- `ollama ps`: `qwen2.5:1.5b-instruct-q4_K_M`, 1.1 GB, 100% CPU, contexto 2048, runner `llamacpp`.
- Servicios activos compitiendo por CPU/RAM: `sd-turbo.service`, `comfyui.service`, `venice.service`, `local-media.service`, `piper-tts.service`, `sillytavern-2.service`, `ollama.service`.
