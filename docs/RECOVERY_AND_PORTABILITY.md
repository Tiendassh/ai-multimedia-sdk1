# GUSTY AI CONTROL — recuperación y portabilidad de despliegue

Estado: requisito aprobado y primera base de despliegue añadida en la rama de trabajo.  
Repositorio fuente: `Tiendassh/ai-multimedia-sdk1`.

## Objetivo

Poder reconstruir la aplicación desde GitHub aunque se pierda el servicio Render actual o una VPS. El repositorio debe permitir clonar el código y desplegar una instancia separada en:

1. Una VPS propia compatible con Docker Compose.
2. Un segundo servicio Render creado como Blueprint independiente.
3. Un entorno local de validación.

La recuperación debe ser repetible, documentada y comprobada. El repositorio por sí solo no reemplaza backups de datos ni secretos.

## Artefactos incluidos

- `Dockerfile`: build multi-stage con Bun; ejecuta el servidor en un contenedor no-root.
- `.dockerignore`: excluye credenciales, repositorio Git y artefactos locales del contexto Docker.
- `docker-compose.yml`: despliegue VPS independiente con reinicio automático, filesystem read-only y sin privilegios Linux adicionales.
- `render.recovery.yaml`: Blueprint alternativo con nombre distinto, Docker runtime y auto-deploy desactivado para evitar despliegues involuntarios.
- `deploy/vps/README.md`: procedimiento de instalación, actualización y límites de recuperación.

## Recuperación en otra VPS

1. Preparar un host limpio con Git, Docker Engine y Docker Compose.
2. Clonar el repositorio y seleccionar un tag/commit aprobado (no asumir que `main` contiene la última versión).
3. Crear `.env` desde `.env.example` y cargar secretos directamente en el servidor.
4. Revisar puertos, dominio, HTTPS, firewall y recursos disponibles.
5. Ejecutar Compose y verificar `/api/health`, autenticación y operaciones básicas.
6. Restaurar datos solo desde backups verificados, una vez implementada la persistencia real.
7. Cambiar tráfico/DNS únicamente con autorización explícita y plan de rollback.

## Recuperación en un segundo Render

- Crear un servicio/Blueprint separado desde el mismo repositorio.
- Seleccionar `render.recovery.yaml` como ruta del Blueprint, si el flujo de Render de la cuenta permite elegir un spec path personalizado; si no, crear el Web Service manualmente con runtime Docker y el mismo Dockerfile.
- El servicio se llama `gusty-ai-control-recovery`, es distinto de `ai-multimedia-sdk1` y tiene auto-deploy desactivado.
- Configurar sus propios secretos y URLs. Nunca copiar valores secretos desde una interfaz pública o desde Git.
- No apuntar ambos servicios al mismo directorio de almacenamiento local; los servicios deben tratar el filesystem efímero como descartable.
- Validar salud y funcionalidad antes de asignarle un dominio o tráfico.

## Versionado y recuperación del código

- Mantener commits pequeños, tags de versiones validadas y releases con notas.
- Conservar al menos un clon/backup del repositorio fuera de la cuenta de Render.
- Para recuperación, clonar un tag o SHA probado; evitar depender de una rama de trabajo en curso.
- La configuración de infraestructura debe estar versionada y los secretos deben residir fuera de Git.
- Probar periódicamente una restauración limpia, no limitarse a comprobar que el Dockerfile existe.

## Estado y límites que no deben ocultarse

La auditoría del código base encontró persistencia en memoria y un adaptador Supabase stub que vuelve a memoria si no está conectado. Por lo tanto:

- Esta entrega permite reconstruir y arrancar el código, pero **no garantiza restaurar conversaciones, tareas, usuarios ni archivos**.
- No se debe afirmar que la recuperación completa está resuelta hasta implementar y probar persistencia externa, almacenamiento de adjuntos, backups y restauración.
- La integración real de OpenAI, límites de consumo, fábrica de agentes y supervisor VPS siguen siendo entregas de implementación separadas.
- El despliegue alternativo no se ha creado ni probado en una segunda cuenta/servicio Render o VPS en esta etapa.

## Criterios de aceptación de portabilidad

- Build de imagen Docker reproducible desde un clon limpio.
- Healthcheck satisfactorio en contenedor.
- Inicio en VPS desde Compose sin depender del Render actual.
- Blueprint alternativo validado y creación manual posible si Render no admite spec path personalizado.
- Secretos ausentes del repositorio y de la imagen.
- Prueba de recuperación de datos realizada cuando persistencia y almacenamiento estén implementados.
- Procedimiento de rollback y cambio de tráfico documentado.

## Seguridad operativa

No modificar el servicio actual, DNS, Supabase, VPS ni tráfico de producción durante esta fase. La primera prueba debe realizarse en un entorno desechable/aislado. La migración de datos y el cutover requieren autorización separada.
