# GUSTY AI CONTROL — control de consumo OpenAI y fábrica de agentes VPS

Fecha: 2026-12-26  
Estado: alcance aprobado para documentación; implementación pendiente.  
Repositorio: `Tiendassh/ai-multimedia-sdk1`  
Rama: `feature/gusty-control-baseline-audit`  
Servicio Render: `ai-multimedia-sdk1` (no renombrar).  
Este documento amplía `GUSTY_AI_CONTROL_CONFIRMED_REQUIREMENTS.md` y `GUSTY_AI_CONTROL_PRODUCT_SPEC.md`.

## 1. Objetivos nuevos aprobados

Se incorporan dos módulos de primera clase a GUSTY AI CONTROL:

1. **Economía IA / crédito OpenAI:** conocer el consumo, controlar el presupuesto, advertir cuándo recargar y estimar la autonomía restante sin inventar saldo ni disponibilidad.
2. **Fábrica de agentes VPS:** crear, configurar, desplegar, activar, pausar, actualizar y supervisar agentes especializados que se ejecutan en la VPS bajo un supervisor central y permisos explícitos.

La VPS es el entorno de ejecución de los agentes. Render/SKD 1 sigue siendo el centro de control cloud y la interfaz móvil; no se debe trasladar indiscriminadamente toda la carga al VPS ni confundir el plano de control con los ejecutores.

## 2. Módulo Economía IA — OpenAI

### 2.1 Panel visible

Crear un apartado «Economía IA» accesible desde la navegación principal y un resumen compacto en la central de operaciones. Mostrar:

- Organización/proyecto/proveedor al que corresponde la medición, cuando esté disponible.
- Crédito o saldo restante **solo si se obtiene de una fuente oficial compatible con la cuenta**.
- Gasto acumulado del período actual y períodos anteriores.
- Consumo por día, semana y mes; tendencia y promedio móvil.
- Desglose por modelo, función, agente y proyecto cuando los datos de uso lo permitan.
- Presupuesto configurado, gasto comprometido/estimado y margen restante.
- Fecha/hora de última sincronización, fuente del dato y estado de confianza.
- Próxima fecha estimada de agotamiento y fecha sugerida para revisar/recargar saldo.
- Estado inequívoco: actualizado, estimado, desactualizado, no disponible o requiere configuración.

No presentar una cifra estimada como saldo oficial. Si OpenAI no expone el saldo de prepago para el tipo de cuenta, mostrar «saldo oficial no disponible por API» y basar la autonomía únicamente en costos/uso observados y presupuesto manual confirmado.

### 2.2 Fuentes y exactitud

- Consultar las APIs oficiales de Usage/Costs de OpenAI cuando la organización y las credenciales autorizadas lo permitan.
- Distinguir datos de uso/costos de facturación, crédito prepago, límites de gasto y método de pago: no son conceptos intercambiables.
- Los endpoints de administración pueden requerir una credencial de administración de organización. Esa credencial debe permanecer exclusivamente en el backend y no se debe solicitar al usuario que la pegue en el chat.
- No asumir que una API de costos devuelve el crédito prepago disponible. Verificar capacidad real por cuenta y documentar la fuente de cada campo.
- Si la cuenta no permite consulta automatizada de saldo, permitir que el propietario introduzca/actualice manualmente el saldo confirmado y la fecha de actualización; etiquetarlo como manual.
- Registrar moneda y zona horaria; conservar importes originales y normalizar solo para visualización. Evitar mezclar USD con otras monedas sin conversión explícita y fecha/tasa.
- Evitar duplicar costos al ingerir páginas/ventanas superpuestas; usar identificadores y períodos de origen para deduplicación.

### 2.3 Estimación de autonomía

Mostrar una estimación explicable, no una promesa:

- **Autonomía estimada (días):** saldo confirmado o presupuesto disponible dividido por gasto diario promedio representativo.
- Calcular escenarios conservador, probable y bajo consumo; mostrar rango y metodología.
- Preferir promedio móvil de 7 y 30 días cuando haya datos suficientes; indicar «datos insuficientes» durante el arranque.
- Separar «crédito restante confirmado» de «presupuesto operativo restante».
- Mostrar «estimación no disponible» si no hay saldo/ presupuesto y consumo medible.
- No extrapolar días restantes desde una sola llamada o una ventana incompleta.
- Alertar con umbrales configurables (por ejemplo 50%, 25%, 10% y fecha estimada próxima), sin fijarlos como únicos valores obligatorios.
- Alertas por gasto inusual: salto diario, agente/modelo con consumo anómalo, llamadas repetidas o loops.

### 2.4 Guardrails de gasto

Implementar controles server-side, no solo visuales:

- Presupuestos configurables diarios, semanales y mensuales, globales y por agente/proyecto.
- Límites por solicitud: tokens de entrada/salida, duración, tamaño de contexto, concurrencia y reintentos.
- Selección de modelo según tarea/costo permitido; no elevar automáticamente a un modelo más caro fuera de la política.
- Circuit breaker al alcanzar el límite: detener nuevas llamadas no esenciales, cancelar/rechazar trabajos pendientes de bajo nivel y conservar tareas/estado.
- Permitir excepciones solo con autorización explícita del propietario y registrar quién/cuándo/por qué.
- Reserva de presupuesto para tareas críticas y margen de seguridad configurable.
- Alertas en la app y Web Push; Telegram como canal complementario.
- Nunca deshabilitar mecanismos de seguridad o límites de gasto para completar una tarea.
- Mostrar costos estimados antes de operaciones masivas o generación intensiva cuando sea posible.

### 2.5 Seguridad y auditoría

- API keys y credenciales administrativas únicamente en secretos server-side; jamás navegador, PWA, logs, eventos, archivos descargables o notificaciones.
- No registrar prompts completos ni datos sensibles en los registros financieros; almacenar métricas mínimas y sanitizadas.
- Separar rol de consulta financiera de rol de modificación de presupuestos.
- Auditar cambios de límites, excepciones, fuentes, sincronizaciones, alertas y acciones de pausa.
- Si la telemetría está retrasada o falla, degradar el estado y aplicar el límite local conservador; no asumir gasto cero.

## 3. Fábrica de agentes — ejecución en VPS

### 3.1 Experiencia en la app

Agregar un apartado «Agentes» / «Fábrica de agentes» con:

- Catálogo de agentes y plantillas.
- Crear agente desde plantilla o definición guiada.
- Nombre, propósito, instrucciones, herramientas, modelo permitido, presupuesto, límites, horario y nivel de autonomía.
- Selección de VPS destino (inicialmente `tienda-com`; futuras VPS se registran explícitamente).
- Vista previa del manifiesto y plan de instalación antes de desplegar.
- Estados: borrador, pendiente de aprobación, instalando, activo, pausado, degradado, detenido, error y retirado.
- Acciones: probar, activar, pausar, reanudar, actualizar, reiniciar, ver logs sanitizados y retirar.
- Historial de versiones, configuración, tareas y resultados por agente.
- Duplicar agente como plantilla sin copiar secretos ni credenciales.
- Mostrar host, recursos asignados, última actividad/heartbeat y presupuesto consumido.

### 3.2 Plantillas iniciales previstas

El sistema debe admitir, sin obligar a instalarlas ahora:

- Agente coordinador/operador de VPS.
- Agente de investigación y marketing.
- Agente de estrategia y calendario editorial.
- Agente de redacción y adaptación de contenido.
- Agente de diseño/generación multimedia.
- Agente de publicaciones y programación en redes.
- Agentes especializados por canal: TikTok, Instagram, Facebook, WhatsApp Business y otros canales que se incorporen.
- Agente de métricas, analítica y reportes.

Las plantillas son perfiles de trabajo; no implican que las integraciones de cada plataforma estén ya disponibles ni que se puedan publicar sin credenciales, permisos y aprobación.

### 3.3 Arquitectura de ejecución VPS

- Mantener un **supervisor liviano** en la VPS que registre agentes, reciba trabajos autenticados, aplique permisos, administre procesos y reporte heartbeat/estado.
- Render/SKD 1 crea y gobierna tareas; el supervisor VPS valida la identidad del backend, reclama tareas y devuelve resultados.
- Cada agente se ejecuta como proceso/servicio aislado y con identidad propia. Elegir systemd, contenedores u otro aislamiento después de auditar recursos y capacidades reales de cada VPS; no asumir Docker instalado.
- Definir perfiles de recursos (CPU, RAM, disco, concurrencia, tiempo máximo) y cuotas por agente.
- En la VPS actual de recursos limitados, priorizar ejecución secuencial y agentes bajo demanda; no mantener múltiples modelos locales pesados ni procesos residentes innecesarios.
- Instalar, actualizar o retirar agentes mediante manifiestos versionados, idempotentes y con rollback.
- Separar directorios, usuarios de sistema, permisos y archivos temporales por agente cuando sea viable.
- Prohibir ejecución arbitraria de comandos enviada desde el navegador. Usar catálogo de capacidades/acciones permitidas y validación server-side.
- No dar acceso root general a agentes de marketing o redes sociales. El supervisor realiza operaciones privilegiadas controladas; cada agente recibe el mínimo permiso necesario.
- El agente devuelve resultado estructurado, estado, duración, métricas, logs sanitizados y referencias a artefactos; no devuelve secretos.
- Mantener canal de emergencia para pausar un agente o todos los agentes sin borrar sus datos.

### 3.4 Manifiesto de agente

Cada agente tendrá una definición versionada con, como mínimo:

- ID estable y nombre visible.
- Versión de plantilla y versión de configuración.
- Propósito, instrucciones y alcance permitido.
- Capacidades/herramientas autorizadas mediante allowlist.
- Proveedores/modelos habilitados y límites de tokens/costo.
- Presupuesto diario/mensual y política de parada.
- VPS/entorno destino, perfil de recursos y política de reinicio.
- Variables requeridas identificadas por nombre; los valores se guardan en un almacén de secretos, nunca en el manifiesto visible.
- Canales/cuentas conectados y alcance OAuth concedido.
- Política de aprobación por tipo de acción.
- Healthcheck, heartbeat, timeouts y estrategia de reintento.
- Fecha de creación, propietario, autor de cambios y registro de auditoría.

### 3.5 Ciclo de vida seguro

1. Diseñar agente y seleccionar plantilla.
2. Validar permisos, integraciones, presupuesto y recursos disponibles.
3. Mostrar manifiesto/plan de instalación y solicitar aprobación.
4. Crear identidad aislada y credenciales mínimas.
5. Instalar en VPS y verificar healthcheck.
6. Ejecutar prueba en modo seguro/sandbox o solo lectura.
7. Activar con autonomía restringida.
8. Monitorear consumo, actividad, fallos y resultados.
9. Pausar automáticamente ante anomalías, falta de presupuesto, credenciales inválidas o recursos críticos.
10. Actualizar/retirar con backup de configuración y rollback; conservar auditoría.

La creación, instalación, concesión de permisos, conexión de cuentas y activación inicial requieren aprobación explícita. Los cambios rutinarios dentro de una política ya aprobada pueden automatizarse.

## 4. Integraciones de redes sociales y publicación

- Los agentes deben operar desde la VPS hacia las APIs oficiales de cada plataforma o integraciones autorizadas.
- Para TikTok, Instagram, Facebook/Meta y WhatsApp Business, validar previamente requisitos de desarrollador, revisión de aplicaciones, scopes, permisos de negocio, límites, webhooks y restricciones regionales vigentes.
- Usar OAuth y tokens de acceso almacenados cifrados en backend/secret store, con renovación y revocación controladas.
- Nunca pedir contraseñas de redes sociales ni guardar cookies de sesión como método de integración.
- No asumir que una cuenta personal permite publicación automatizada; documentar qué tipos de cuenta y permisos admite cada API.
- Incorporar cola editorial: borradores, revisión, calendario, vista previa, estado de publicación, URL/ID remoto y errores.
- Por defecto, el agente puede investigar, proponer, redactar y preparar borradores; publicar, enviar mensajes masivos, responder públicamente o gastar en promociones requiere aprobación explícita.
- El propietario podrá definir canales, tono, frecuencia, franjas horarias, categorías y límites por marca.
- Respetar políticas de plataforma, derechos de autor, consentimiento, privacidad, protección de datos y reglas anti-spam.
- Registrar quién creó, revisó, aprobó y publicó cada pieza; conservar el contenido final y referencia de publicación.
- Añadir modo simulación/previsualización y entorno de prueba antes de habilitar publicación real.

## 5. Relación entre economía y agentes

- Cada llamada de modelo debe asociarse, cuando sea posible, a proyecto, tarea, agente, proveedor, modelo y tipo de operación.
- El presupuesto del agente se valida antes de aceptar nuevas tareas y se vuelve a comprobar durante ejecuciones largas.
- Los agentes no pueden modificar su propio presupuesto, cambiar a modelos más caros ni crear subagentes sin autorización/política explícita.
- La creación de subagentes tendrá límite de profundidad, cantidad, presupuesto agregado y permisos heredados restrictivos.
- El consumo de herramientas externas (por ejemplo, generación multimedia o APIs sociales) debe registrarse separado del consumo OpenAI.
- Un agente pausado por presupuesto debe conservar el estado de sus tareas y permitir reanudación autorizada.

## 6. Datos, API y eventos a contemplar

Diseñar, tras inspeccionar el esquema actual y las políticas existentes, entidades/migraciones nuevas para conceptos como:

- Fuentes y snapshots de uso/costos.
- Presupuestos, umbrales, alertas y excepciones.
- Definiciones/versiones de agentes e instancias desplegadas.
- Capacidades concedidas, bindings de secretos (solo referencias/nombres), asignaciones de VPS.
- Ejecuciones, heartbeats, métricas y artefactos.
- Cuentas/canales sociales, permisos y tokens cifrados.
- Borradores, aprobaciones, calendario y resultados de publicación.

No se prescriben nombres SQL definitivos en este documento. Antes de migrar, revisar columnas, constraints, índices, RLS, funciones y grants actuales. No sobrescribir ni abrir las tablas `gac_*` existentes; proponer migraciones aditivas y cerradas, con rollback y pruebas.

## 7. Seguridad, límites y acciones que requieren aprobación

Requieren aprobación explícita:
- Crear/instalar un agente nuevo en una VPS.
- Otorgar o ampliar capacidades, privilegios o acceso a archivos/servicios.
- Conectar una cuenta social o conceder scopes.
- Publicar contenido, enviar mensajes externos o ejecutar campañas pagas.
- Aumentar presupuesto, elevar límites, cambiar a un modelo más caro o desactivar un circuit breaker.
- Acciones destructivas, cambios de seguridad, producción o migración.

No requieren aprobación individual si ya están dentro de una política previamente aprobada:
- Consultas de estado/healthcheck.
- Tareas de lectura acotadas.
- Generación de borradores no publicados dentro de presupuesto.
- Métricas y reportes internos.
- Reintentos seguros y limitados.

Toda aprobación debe quedar vinculada a una versión concreta del plan/manifiesto y caducar si ese plan cambia.

## 8. Orden de implementación actualizado

1. Verificar árbol, scripts, package manager, CI y rutas reales del repositorio.
2. Establecer backend seguro de Cami/OpenAI y medición de consumo por solicitud.
3. Implementar presupuestos, límites server-side y panel Economía IA con fuentes/estimaciones claramente diferenciadas.
4. Formalizar contrato de agente y supervisor VPS liviano; conectar tareas, heartbeat, aprobación y resultados.
5. Implementar catálogo/fábrica de agentes, manifiestos, plantillas y ciclo de vida seguro.
6. Incorporar canales sociales en modo borrador/prueba y luego integraciones oficiales una por una.
7. Implementar publicación aprobada, calendario editorial y métricas.
8. Completar chat, medios, Web Push, voz/realtime y panel de operaciones según la especificación principal.
9. Validar todo en staging con pruebas de seguridad, presupuesto, aislamiento, fallos, rollback y aceptación móvil.
10. Desplegar a producción únicamente tras validación y aprobación explícita.

## 9. Criterios de aceptación

### Economía IA
- El panel distingue saldo oficial, gasto observado, presupuesto manual y autonomía estimada.
- Cada dato muestra fuente, período y última actualización.
- La estimación explica su método y muestra incertidumbre/datos insuficientes.
- Los límites se aplican en backend y bloquean nuevas llamadas al superar el presupuesto.
- Una caída de la fuente de costos no se interpreta como consumo cero.
- Ninguna clave o credencial aparece en el navegador, logs o notificaciones.

### Fábrica de agentes
- Se puede crear un agente desde una plantilla, revisar el manifiesto y aprobarlo.
- El agente se instala en la VPS elegida y aparece con heartbeat y healthcheck verificables.
- El agente no obtiene privilegios ajenos a sus capacidades.
- Se puede pausar/reanudar y retirar con registro y rollback.
- El presupuesto y uso de cada agente son visibles.
- Agentes sociales pueden preparar borradores sin publicar; publicación real requiere aprobación y APIs oficiales autorizadas.
- La creación de agentes adicionales y subagentes queda limitada por presupuesto, recursos y políticas.

## 10. Límites de esta aprobación

Esta aprobación confirma el alcance funcional y la documentación. **No significa que estos módulos estén implementados ni autoriza todavía a instalar agentes, conectar redes sociales, cargar saldo, cambiar límites reales de OpenAI, modificar servicios de VPS, ejecutar publicaciones o desplegar a producción.** La siguiente etapa comienza después de completar y revisar la documentación y presentar el plan de implementación por fases.


## Nota técnica de implementación — OpenAI API (26-12-2026)

La primera entrega añade proveedor oficial server-side y captura de tokens por respuesta. La medición oficial de Usage/Costs requerirá una Admin API key separada de la clave de inferencia. El endpoint de Costs informa cargos del período y no debe confundirse con saldo prepago. Cuando la cuenta lo admita, se podrá sumar el límite mensual de gasto por API key de proyecto como defensa externa; la propia documentación de OpenAI indica que su enforcement puede retrasarse, por lo que no reemplaza el circuit breaker interno. Ver `docs/OPENAI_API_SETUP_AND_USAGE.md`.
