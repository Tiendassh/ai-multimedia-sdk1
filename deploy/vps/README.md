# Recuperación y despliegue en VPS

Esta guía levanta una copia independiente desde GitHub usando Docker Compose. No modifica otra instalación ni migra datos automáticamente.

## Requisitos

- Linux x86_64/ARM64 compatible.
- Git, Docker Engine y Docker Compose plugin.
- Dominio/HTTPS y firewall configurados por el administrador.
- Secretos propios del entorno de destino.

## Despliegue inicial

```bash
git clone https://github.com/Tiendassh/ai-multimedia-sdk1.git
cd ai-multimedia-sdk1
git checkout main
cp .env.example .env
```

Editar `.env` localmente en el servidor y configurar únicamente los valores necesarios. No copiar el archivo al repositorio ni compartirlo en logs o chats. Como mínimo, revisar `CONSOLE_ADMIN_PASSWORD`, `APP_URL`, `CORS_ORIGINS` y las credenciales de proveedores que realmente se hayan implementado.

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 gusty-ai-control
```

Abrir el puerto configurado solo detrás de un proxy HTTPS/firewall. No exponer directamente el puerto de administración a Internet.

## Actualización

```bash
git pull --ff-only
docker compose build --pull
docker compose up -d
docker compose ps
```

Antes de actualizar una instalación con datos persistentes, realizar y verificar el backup específico de la base/volúmenes utilizados.

## Recuperación y límites actuales

- El repositorio contiene el código y la configuración de despliegue; no contiene secretos, bases de datos, archivos privados ni backups.
- La versión auditada actualmente usa repositorios en memoria y un stub de Supabase: reiniciar o recrear el contenedor no conserva conversaciones/estado en memoria. No anunciar recuperación de datos hasta que la persistencia real esté implementada y probada.
- La restauración de Supabase, almacenamiento privado, VAPID y credenciales de proveedores requiere respaldos/secretos independientes y un procedimiento validado.
- La VPS actual tiene recursos limitados. No instalar esta copia allí ni cambiar puertos/servicios sin inventario, estimación de recursos y aprobación específica.
- No ejecutar `docker compose down -v` como limpieza: puede borrar volúmenes.
- Mantener el entorno de recuperación aislado y validar healthcheck, login, API y conexiones antes de cambiar DNS/tráfico.
