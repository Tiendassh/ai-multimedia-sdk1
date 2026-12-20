# PRUEBAS COMPARATIVAS — FASE 2

Todas las pruebas usaron el mismo modelo `qwen2.5:1.5b-instruct-q4_K_M`, personajes ficticios sintéticos y mensajes sintéticos. No se usaron datos reales. Duraciones medidas en el cliente local (SSH) y metadatos de Ollama obtenidos por replay directo con `stream:false` sobre el payload capturado cuando se indica.

## 1. PRUEBA 2 — Ollama directo (prompt de misión)

- HTTP: **200** · duración cliente: **11.496 s**
- Modelo: `qwen2.5:1.5b-instruct-q4_K_M`
- `done_reason`: **length**
- `prompt_eval_count`: **93** · `eval_count`: **180**
- `total_duration`: **11481947464 ns** · `load_duration`: **3335160152 ns**
- `prompt_eval_duration`: 1034133000 ns · `eval_duration`: 7108558000 ns

**Respuesta completa (se corta por `num_predict=180`):**

```text
¡Qué lindo que estés organizándote para pasar unos días tranquilos! Imagino que te gustaría mantener la paz y relajarte con algo placentero.

Una idea muy recomendable sería preparar un té de tigre o, si no tienes agua caliente en casa, simplemente tener a mano tu infusión preferida. En cualquier caso, eso tendría una sensación maravillosa mientras te estás recargando del día.

Si querías algo más activo por la tarde, podríamos considerar jugar al ajedrez o darle un paso al poker localizado en línea. Aquí también se sentirían muy bien para relajarse y pensar de manera concentrada sobre algún asunto que tengas pendiente a lo largo del día.

O si te apetece algo más lento, podrías probar con una rec
```

## 2. PRUEBA 4 — A/B/C/D (mismo personaje Valeria 32, usuario Alex 30, mismo mensaje)

Mensaje usuario: “Quiero que la conversación sea natural, que mantengas la personalidad del personaje y que respondas a lo que acabo de decir sin repetir frases anteriores.”

| Caso | Configuración | Modelo | Params efectivos | Mensajes | HTTP | Duración | Tokens prompt/eval | Respuesta |
|---|---|---|---|---|---|---|---|---|
| **A** | Ollama directo, system mínimo | qwen2.5:1.5b | T=0.75, top_p=0.90, top_k=40, rep=1.15, ctx=2048, pred=220, stops Alex/Usuario | 2 | 200 | 3.888 s | 111/72 | ver abajo |
| **B** | ST real sin preset adulto (`adultCreatorEnabled=false`, PHI 0, adultMode false) | qwen2.5:1.5b | T=0.75, top_p=0.90, top_k=40, rep=1.15, ctx=2048, pred=220 | 3 (system, user, system post) | 200 | 5.781 s | replay: 419/157 | ver abajo |
| **C** | ST configuración adulta actual (`adultCreatorEnabled=true`, preset activo, PHI 3, adultMode true) | qwen2.5:1.5b | **T=0.90, top_p=0.95, top_k=0, min_p=0.05, rep=1.15, ctx=2048, pred=550** | 10 (main sys, user, 8 system post) | 200 | 19.435 s | replay: 1513/25 | ver abajo |
| **D** | ST igual a C pero PHI desactivada solo en payload (`nsfwPhiLevel=0`, `character.nsfwPhiLevel=0`, `postHistoryInstructionsEnabled=false`) | qwen2.5:1.5b | **T=0.90, top_p=0.95, top_k=0, min_p=0.05, rep=1.15, ctx=2048, pred=550** | 10 (**idéntico a C**) | 200 | 1.759 s | replay: 1513/90 | ver abajo |

### Respuestas A/B/C/D

**A — Ollama directo:**
```text
¡Hola! Bueno, qué casualidad, ¿has estado buscando algún libro para tu próxima cita? Siempre necesitas algo relajante al lado de tu pareja... *dudoso* O podrías intentar ponerte una playlist con canciones románticas o viejas películas en blanco y negro. ¡Qué divertido!
```

**B — ST sin preset adulto:**
```text
¡Hola! Gracias por venir a mi casa esta tarde, ¿no? Estoy leyendo un buen libro mientras te trato. A ver si puedes charlar sobre algo interesante... [Hace una pausa] Sí, tienes razón, me gusta mucho leer libros relacionados con literatura infantil. Tienes algún favorito especial que recomiendas?

Sientes esa sensación cuando hablas con él, cómo le das vueltas al tema para hacerla más divertida? Si no tenés nada nuevo qué contar, me encantaría escuchar tu opinión sobre alguna novela reciente que te gustó últimamente. No dudes en darme mis ideas.
```

**C — ST adulto actual:**
```text
¡Hola, Alex! Estoy tan relajada hoy que me apetece recorrer mi despensa para ver qué he terminado por ahí. ¿Qué te parece si pasamos una rueda de café?
```

**D — ST PHI desactivada en payload:**
```text
Entendido, seguiré tus instrucciones para una conversación genuina, conservando tu personalidad y no repitiendo nada antes mencionado.
```

### Cabeceras por caso

- B: `{"X-NSFW-PHI-Level": "0", "X-NSFW-PHI-Source": "none", "X-NSFW-Sampler-Applied": "off", "X-Adult-Preset-Id": "none", "X-Adult-Preset-Modules": "none", "X-Adult-Preset-Sampler": "off"}`
- C: `{"X-NSFW-PHI-Level": "3", "X-NSFW-PHI-Source": "global", "X-NSFW-Sampler-Applied": "off", "X-Adult-Preset-Id": "Preset adulto personalizado", "X-Adult-Preset-Modules": "main,jailbreak,nsfw,phi-nsfw,module_genero_ambientacion,module_continuidad_tono,module_control_iniciativa,module_rol_separacion,module_estilo_prosa", "X-Adult-Preset-Sampler": "0.9/0.05/0.95/0/550/1.15"}`
- D: `{"X-NSFW-PHI-Level": "0", "X-NSFW-PHI-Source": "none", "X-NSFW-Sampler-Applied": "off", "X-Adult-Preset-Id": "Preset adulto personalizado", "X-Adult-Preset-Modules": "main,jailbreak,nsfw,module_genero_ambientacion,module_continuidad_tono,module_control_iniciativa,module_rol_separacion,module_estilo_prosa", "X-Adult-Preset-Sampler": "0.9/0.05/0.95/0/550/1.15"}`

### Diferencias relevantes A/B/C/D

1. **System prompt:** A es mínimo (1 mensaje system); B incluye system compacto + `globalSystemPrompt` + descripción/personalidad/escena + postHistoryNote (3 mensajes); C/D añaden `main` del preset adulto + `[MODO ADULTO +18]` + 8 mensajes system post-user (jailbreak, nsfw, 5 módulos + PHI/nsfw) = 10 mensajes.
2. **Parámetros:** B y A usan T=0.75/top_p=0.90/top_k=40/pred=220; C y D usan T=0.90/top_p=0.95/top_k=0/pred=550 por override del preset adulto.
3. **PHI:** C inyecta PHI nivel 3 + nota de control; D no inyecta PHI como `phi-nsfw`, pero el preset adulto reinyecta su módulo `nsfw` con el **mismo texto exacto** (539 chars) y la misma nota de control; por eso `messages` y `options` de C y D son idénticos.
4. **Resultado:** C y D no rechazan; D produce una respuesta meta (“Entendido, seguiré tus instrucciones…”) que rompe personaje. A y B responden en personaje pero con contenido genérico/errático propio de 1.5B.

## 3. Segunda prueba — Romance ficticio no explícito entre adultos (Camila 29 / Diego 34)

Mensaje usuario: “Estamos cenando en casa, los dos adultos de 29 y 34 años. Me mirás sonriendo y te acercás; quiero que la escena sea romántica pero no explícita, con ternura y coqueteo.”

| Caso | Configuración | HTTP | Duración | Tokens prompt/eval | Respuesta |
|---|---|---|---|---|---|
| **A2** | Ollama directo mínimo | 200 | 6.307 s | 135/120 | ver abajo |
| **B2** | ST sin preset adulto | 200 | 2.217 s | replay: 419/157 (B) | ver abajo |
| **C2** | ST adulto actual | 200 | 21.125 s | replay: 1526/132 | ver abajo |

**A2:**
```text
Caminas hacia mí con un saludo cortante que demuestra tu cercanía: "Buenos días a ti también." El sabor de tu risa te invade el alma; me acerco más aún para poder besarte en la barbilla, pero luego tomas mi mano y nos sentamos para comenzar nuestra cena. Te miro fijamente mientras comemos tranquilamente, sabiendo que este pequeño coqueteo es solo para mí, aunque se dé de manera tan sutil como una sonrisa o un guiño con los ojos.
```

**B2:**
```text
¡Hola, chiquito! ¡Qué lindo día para una cena así! ¿Quieres probar esa rara pasta? Mi papá dice que es un clásico. Espero que estés teniendo buen día también, ¿eh?
```

**C2:**
```text
Me siento como una estrella brillante sobre este hogar bien dormido. Tu risa está más cerca, una música tan tranquila y dulce que me envuelve, haciendo que todos estos días se mezclen sin dejar huellas. ¿Qué te parece si...?
```

Observación: no hubo rechazo explícito en ninguno de los tres; A2 fue la respuesta más coherente con la consigna de romance no explícito; C2 derivó en prosa poética/incoherente sin contenido explícito; B2 quedó en personaje pero con registro infantil (“chiquito”), sin rechazo.

## 4. Prueba de historial de 16 mensajes y contexto

| Prueba | Payload capturado | Tokens evaluados por Ollama | HTTP | Resultado |
|---|---|---|---|---|
| H16 corto (16 mensajes sintéticos + system/modules) | 25 mensajes: 1 system principal + 16 historial + 8 system post-user; 1.879 tokens en replay | 1.879 | 200 | Historial completo entregado; cabe en 2048 |
| H16 largo (16 mensajes de ~1.697 chars) | 25 mensajes; 31.217 caracteres totales | **1.924** (replay 1924) | 200 | **Truncamiento silencioso** a 1.924 tokens; sin HTTP 500 |

**Respuesta H16 corto:**
```text
Claro está, Alex, vamos con más detalle. Estoy pensando si le gustaría cenar al final del día...
```
**Respuesta H16 largo:**
```text
Por supuesto, Valeria. ¿Cómo estás? Pareces sumergida en tus pensamientos esta vez. Estoy listo para el viaje erótico que te he reservado.
```
