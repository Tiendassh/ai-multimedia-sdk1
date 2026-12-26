# GUSTY AI CONTROL — especificación funcional y operativa

Estado: alcance aprobado por el propietario el 26-12-2026.
Repositorio: Tiendassh/ai-multimedia-sdk1.
Rama de trabajo: feature/gusty-control-baseline-audit.
Producción: Render ai-multimedia-sdk1 permanece en main; no desplegar ni fusionar esta rama sin validación.

## 1. Objetivo

GUSTY AI CONTROL es el centro de operaciones móvil del propietario. Cami coordina el trabajo, los agentes ejecutan las tareas autorizadas en los sistemas conectados y Cami verifica los resultados. La aplicación no debe presentar acciones como realizadas hasta recibir confirmación verificable del agente o del servicio correspondiente.

## 2. Flujo operativo aprobado

1. El propietario envía desde la aplicación una instrucción por texto o voz.
2. Cami interpreta el objetivo, prepara el plan y las directivas concretas.
3. El backend registra la solicitud y la entrega al agente autorizado de la VPS.
4. El agente ejecuta únicamente las acciones permitidas y devuelve estado, salida resumida, artefactos y errores.
5. Cami revisa el resultado, informa al propietario y propone el siguiente paso.
6. Las acciones sensibles, irreversibles, destructivas o que afecten producción requieren aprobación explícita antes de ejecutarse.

## 3. Registro único de actividad y notificaciones

- Mantener un registro durable y cronológico de instrucciones, aprobaciones, asignaciones, cambios, commits, despliegues, resultados, fallos y restauraciones.
- Cada evento debe incluir identificador, fecha UTC, actor, tarea relacionada, estado, severidad, resumen y metadatos sanitizados.
- Telegram será un canal complementario para que el agente informe acciones y resultados.
- La aplicación móvil tendrá Web Push propio para Android. Las notificaciones deben llegar sin abrir Telegram ni mantener la PWA abierta, siempre que el usuario haya instalado/permitido notificaciones y el sistema operativo no las haya bloqueado.
- La suscripción push se crea con consentimiento explícito. Guardar endpoints y claves de suscripción con acceso restringido; proteger la clave privada VAPID solo en backend.
- Las notificaciones push se originan en eventos registrados, no directamente desde el chat. Incluir preferencias de categorías, prueba de notificación y estado de suscripción.
- No enviar secretos, tokens, contraseñas ni contenido privado completo en el texto de una notificación.

## 4. Capacidades de la aplicación

- PWA móvil-first, tema oscuro futurista y acceso rápido a chat/voz.
- Conversación de texto con historial persistente.
- Llamadas de voz bidireccionales Cami-propietario, con estados visibles, permisos y fallback de audio.
- Envío y recepción de audio, imágenes y archivos; admitir ZIP y archivos de proyecto con límites de tamaño, validación MIME/extensión, análisis seguro y almacenamiento controlado.
- Vista previa/descarga de artefactos y adjuntos.
- Vinculación de las cuentas GitHub del propietario mediante OAuth/conectores, selección explícita de cuenta y repositorio; nunca asumir que una cuenta conectada equivale a otra.
- Integración con Supabase para persistencia, actividad, cola de tareas y metadatos de archivos.
- Integración con agente de VPS y Telegram como canal de ejecución/reporte complementario.
- Estado de servicios/agentes, tareas en cola, tareas en ejecución, errores y aprobaciones pendientes.
- Panel de migración de VPS: inventario, backup, validación, exportación, restauración y verificación de destino.

## 5. Seguridad y control

- El navegador nunca recibe claves privilegiadas, claves VAPID privadas, tokens de VPS ni secretos de proveedores.
- Toda API de operaciones exige autenticación y autorización server-side.
- Separar lectura, escritura reversible, despliegue y acciones destructivas.
- Aplicar mínimo privilegio, RLS y políticas verificadas; no habilitar acceso público a tablas de agentes o tareas.
- Validar archivos y URLs; limitar tamaño, tipo y frecuencia; almacenar adjuntos fuera del filesystem efímero del servicio.
- Auditar quién solicitó, aprobó y ejecutó cada acción.
- Los logs y notificaciones se sanitizan antes de persistir/enviar.

## 6. Continuidad y migración entre VPS

La migración debe ser una operación guiada y reversible:
1. Inventariar servicios, versiones, puertos, dominios, variables por nombre (nunca imprimir valores), volúmenes, bases, cron y dependencias.
2. Crear backups consistentes de datos, configuración y archivos persistentes.
3. Calcular checksums y validar que los respaldos puedan leerse/restaurarse.
4. Preparar la VPS destino sin apagar ni modificar la origen.
5. Restaurar y verificar servicios, conectividad privada, HTTPS, almacenamiento y agentes en el destino.
6. Ejecutar pruebas de aceptación y comparar inventario/estado.
7. Cambiar tráfico solo con autorización explícita.
8. Mantener la VPS origen intacta como rollback hasta confirmar estabilidad.
9. Registrar el resultado y conservar un manifiesto de migración.

No copiar ciegamente cachés, modelos o artefactos regenerables: clasificarlos para ahorrar espacio y tiempo. No borrar la VPS origen como parte automática de la migración.

## 7. Orden de implementación

1. Estabilización: build, tests, health, auth, CORS, headers, manejo de errores y revisión de secretos.
2. Datos: auditar el esquema Supabase ya existente, políticas RLS, funciones y migraciones; diseñar adaptadores sin sobrescribir tablas existentes.
3. Registro de actividad y cola: enlazar instrucciones, agentes y eventos con estados verificables.
4. Web Push: VAPID, registro/revocación de dispositivos, envío server-side y prueba desde Android.
5. Ejecutor VPS/Telegram: autenticación mutua, polling/cola, leases, reintentos, idempotencia y aprobaciones.
6. Adjuntos: almacenamiento privado, límites, validación, previsualización y ZIP.
7. Voz: STT/TTS server-side y llamadas realtime, manteniendo fallback de navegador.
8. GitHub: OAuth y selección de cuentas/repositorios.
9. Migración VPS: inventario, backups, restore, pruebas y rollback.
10. Staging, pruebas integrales, revisión y autorización antes de cualquier despliegue a producción.

## 8. Criterios de aceptación

- Una instrucción queda registrada una sola vez y se puede seguir desde solicitada hasta verificada.
- El agente no ejecuta una acción sensible sin aprobación asociada.
- Telegram y push reflejan los eventos correctos sin exponer secretos.
- Una notificación de prueba llega a Android con la PWA cerrada, después de conceder permisos.
- Texto, voz, imágenes, audio, ZIP y otros adjuntos se pueden enviar/recibir y recuperar.
- Las llamadas permiten iniciar, recibir, silenciar y finalizar con estados claros.
- Las cuentas GitHub se seleccionan explícitamente.
- La migración de prueba restaura en una VPS destino sin afectar el origen y permite rollback.
- Build, tests, seguridad y health pasan en staging antes de solicitar el cambio de producción.

## 9. Restricciones de despliegue vigentes

- Implementación incremental y liviana en la VPS actual mientras llega la nueva VPS de 32 GB.
- No modificar main, producción, servicios VPS existentes ni datos Supabase sin el proceso de validación y autorización correspondiente.
- No desplegar cambios de esta rama al servicio Render de producción, que tiene auto-deploy en main.
- No eliminar ni sobrescribir las tablas existentes gac_*; primero documentar su esquema y su relación con el backend.
