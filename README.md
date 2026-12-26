# AI Multimedia SDK — Plataforma Independiente de Pruebas

Plataforma modular en **TypeScript** para probar prompts, conversaciones con IA y solicitudes asíncronas de generación multimedia (imagen, video y audio) mediante proveedores intercambiables y adaptadores preparados para motores GPU externos y futura integración con Supabase.

> **Estado actual de esta versión:** funciona al 100% en memoria sin depender de **Supabase**, sin motores **GPU** y sin claves API privadas gracias a los proveedores **MOCK** honestos (no simulan conectividad real ni generan archivos falsos).

---

## Arquitectura

- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4.
- **Backend:** Node.js 22 + TypeScript + Express + Zod v4.
- **Proveedores de Chat (`server/providers/chat/`):** `mock`, `openai-compatible`, `openrouter`, `ollama`, `custom`.
- **Proveedores Multimedia (`server/providers/media/`):** interfaces `ImageProvider`, `VideoProvider`, `AudioProvider` con adaptadores `MOCK` y conectores externos REST (`google-colab`, `kaggle`, `external-gpu`, `custom-http`).
- **Cola asíncrona (`server/services/mediaJobs.ts`):** estados `pending`, `processing`, `completed`, `failed`, `cancelled`.
- **Persistencia desacoplada (`server/repositories/`):** adaptador temporal en memoria + contratos y stub listos para Supabase (`UsersRepository`, `ConversationsRepository`, `MessagesRepository`, `PromptsRepository`, `MediaJobsRepository`).
- **Seguridad (`server/security/`):** contraseñas con `scrypt`, tokens Bearer en memoria del cliente (no en `localStorage`), validación Zod, rate limiting, límite JSON de 1 MB, protección SSRF para URLs externas, y filtros de seguridad con compuerta de mayoría de edad (18+) y consentimiento.

---

## Instalación local

```bash
git clone <URL_DE_TU_REPO>
cd ai-multimedia-sdk
cp .env.example .env
npm install
npm run dev
```

Abrí `http://localhost:3000`.

### Primer acceso a la consola
- Si dejás `CONSOLE_ADMIN_PASSWORD` vacío en `.env`, la interfaz te pedirá crear una contraseña inicial (se guarda hasheada en memoria con `scrypt` mientras el servidor esté corriendo).
- Para producción en Render, definí `CONSOLE_ADMIN_PASSWORD` directamente en las variables de entorno del servicio.

### Scripts disponibles

| Script | Descripción |
| --- | --- |
| `npm run dev` | Levanta Express + Vite en modo desarrollo (puerto `3000` o `process.env.PORT`). |
| `npm run build` | Compila el frontend en `dist/`. |
| `npm start` | Ejecuta el servidor en producción sirviendo la API y `dist/`. |
| `npm test` | Corre la suite de pruebas (`node --test` con `tsx`). |
| `npm run lint` | Verifica tipos con `tsc --noEmit`. |

---

## Publicación en GitHub

```bash
git init
git add .
git status   # Verificá que NO aparezca .env ni claves reales
git commit -m "Versión inicial de AI Multimedia SDK"
git branch -M main
git remote add origin https://github.com/<usuario>/<repositorio>.git
git push -u origin main
```

---

## Despliegue en Render

El repositorio incluye `render.yaml` listo para Blueprint o creación manual de **Web Service**:

1. Entrá a Render y elegí **New → Web Service** (o **Blueprint** desde GitHub).
2. Conectá el repositorio nuevo de GitHub.
3. Configuración:
   - **Runtime:** Node (se recomienda Node 22).
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `node server.ts`
   - **Health Check Path:** `/api/health`
4. Cargá en **Environment Variables**:
   - `NODE_ENV=production`
   - `PERSISTENCE_ADAPTER=memory`
   - `CONSOLE_ADMIN_PASSWORD=<tu-contraseña-segura>`
   - `APP_URL=https://<tu-servicio>.onrender.com`
   - `CORS_ORIGINS=https://<tu-servicio>.onrender.com`
   - (Opcional) claves de chat: `OPENAI_COMPAT_*`, `OPENROUTER_API_KEY`, `OLLAMA_BASE_URL`, `CUSTOM_CHAT_*`.
   - (Opcional) URLs de motores GPU externos: `IMAGE_GPU_*`, `VIDEO_GPU_*`, `AUDIO_GPU_*`.
5. No subas modelos ni ejecutables GPU dentro de Render.

---

## Recuperación y despliegue portable

El repositorio incluye un `Dockerfile` y `docker-compose.yml` para reconstruir la aplicación en una VPS, además de `render.recovery.yaml` para preparar una instancia independiente en Render. Consultá [Recuperación y portabilidad](docs/RECOVERY_AND_PORTABILITY.md) y [la guía VPS](deploy/vps/README.md). Esta portabilidad reconstruye el código; los datos y secretos requieren backups/configuración independientes.

## Documentación adicional

- [Ejemplos de API REST](docs/API_EXAMPLES.md)
- [Conexión directa y medición de OpenAI API](docs/OPENAI_API_SETUP_AND_USAGE.md)
- [Guía para conectar motores GPU externos](docs/GPU_CONNECTORS.md)
- [Guía para futura integración con Supabase](docs/SUPABASE_MIGRATION.md)

---

## Reglas de seguridad y contenido

- Todas las claves API viven exclusivamente en el backend.
- Prohibida la generación sexual que involucre o sugiera menores de edad.
- Prohibida la generación sexual de personas reales sin consentimiento verificable.
- Las pruebas marcadas para adultos requieren verificación explícita de mayoría de edad (18+) y aceptación de la política de consentimiento en **Estado del Sistema**.
