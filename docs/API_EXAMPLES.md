# Ejemplos de uso de la API REST

Base local: `http://localhost:3000`

Todos los endpoints bajo `/api/*` (excepto `/api/health`, `/api/auth/status`, `/api/auth/setup` y `/api/auth/login`) requieren el encabezado:

```http
Authorization: Bearer <TOKEN_DE_SESION>
```

## 1. Health check

```bash
curl http://localhost:3000/api/health
```

Respuesta:
```json
{
  "status": "ok",
  "service": "ai-multimedia-sdk",
  "timestamp": "2026-12-19T16:00:00.000Z",
  "uptimeSeconds": 18,
  "persistence": {
    "adapter": "memory",
    "connected": true,
    "supabaseActive": false
  },
  "mockProvidersReady": true
}
```

## 2. Iniciar sesión (o setup inicial)

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"password":"TU_CONTRASEÑA_DE_CONSOLA"}'
```

## 3. Listar proveedores de chat y multimedia

```bash
curl http://localhost:3000/api/providers \
  -H "Authorization: Bearer <TOKEN>"
```

## 4. Compleción de chat (sin streaming)

```bash
curl -X POST http://localhost:3000/api/chat/completions \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "providerId": "mock",
    "model": "mock-echo-v1",
    "temperature": 0.7,
    "maxTokens": 300,
    "stream": false,
    "systemPrompt": "Respondé en español de forma clara.",
    "messages": [
      { "role": "user", "content": "Probando el SDK" }
    ]
  }'
```

## 5. Crear trabajo multimedia asíncrono (Imagen MOCK)

```bash
curl -X POST http://localhost:3000/api/media/jobs \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "image",
    "providerId": "mock-image",
    "payload": {
      "prompt": "Estudio fotográfico minimalista con luz natural",
      "negativePrompt": "borroso, texto",
      "width": 768,
      "height": 512,
      "count": 1,
      "seed": 42
    }
  }'
```

Respuesta `202 Accepted`:
```json
{
  "id": "job-1234567890",
  "type": "image",
  "providerId": "mock-image",
  "isMock": true,
  "status": "pending",
  "progress": 0
}
```

## 6. Consultar estado o cancelar

```bash
# Consultar
curl http://localhost:3000/api/media/jobs/job-1234567890 \
  -H "Authorization: Bearer <TOKEN>"

# Cancelar
curl -X POST http://localhost:3000/api/media/jobs/job-1234567890/cancel \
  -H "Authorization: Bearer <TOKEN>"
```

## 7. Configuración segura

```bash
curl http://localhost:3000/api/config \
  -H "Authorization: Bearer <TOKEN>"
```
