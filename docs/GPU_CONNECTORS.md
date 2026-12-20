# Guía para conectar motores GPU externos

Los modelos de generación de **imagen, video y audio** no se ejecutan dentro de Render. El backend de **AI Multimedia SDK** actúa como orquestador HTTP hacia motores alojados en:

- **Google Colab** (expuesto por túnel HTTPS seguro, p. ej. Cloudflare Tunnel o ngrok).
- **Kaggle Notebooks** (GPU T4 / P100).
- **Servidores GPU externos** (RunPod, Vast.ai, Lambda, VPS propio).
- **APIs HTTP personalizadas** compatibles con JSON.

## Contrato esperado del motor externo

### 1. Verificación de salud (`GET /health`)
```json
{ "status": "ok" }
```

### 2. Generación (`POST <endpoint>`)
Recibe JSON con `jobId`, `mediaType` (`image` | `video` | `audio`) y los parámetros del formulario.

Ejemplo para imagen (`POST /generate/image`):
```json
{
  "jobId": "job-abc123",
  "mediaType": "image",
  "prompt": "Paisaje arquitectónico",
  "negativePrompt": "borroso",
  "width": 768,
  "height": 512,
  "count": 1,
  "seed": 42
}
```

Respuesta esperada:
```json
{
  "mimeType": "image/png",
  "artifactUrl": "https://tu-servidor-gpu.ejemplo.com/outputs/job-abc123.png",
  "summary": "Imagen generada con modelo externo.",
  "metadata": {
    "model": "tu-modelo",
    "steps": 28
  }
}
```

## Variables de entorno

```env
IMAGE_GPU_BASE_URL=https://tu-endpoint-imagen.ejemplo.com
IMAGE_GPU_ENDPOINT=/generate/image
IMAGE_GPU_API_KEY=clave-privada-del-motor
IMAGE_GPU_TIMEOUT_MS=60000

VIDEO_GPU_BASE_URL=https://tu-endpoint-video.ejemplo.com
VIDEO_GPU_ENDPOINT=/generate/video
VIDEO_GPU_API_KEY=clave-privada-del-motor
VIDEO_GPU_TIMEOUT_MS=120000

AUDIO_GPU_BASE_URL=https://tu-endpoint-audio.ejemplo.com
AUDIO_GPU_ENDPOINT=/generate/audio
AUDIO_GPU_API_KEY=clave-privada-del-motor
AUDIO_GPU_TIMEOUT_MS=60000
```

## Seguridad SSRF

Desde la consola web (`Proveedores GPU`), el servidor bloquea URLs que apunten a redes privadas, `localhost`, `127.0.0.1` o metadatos cloud (`169.254.169.254`). Usá siempre URLs públicas HTTPS para Colab, Kaggle o servidores externos.
