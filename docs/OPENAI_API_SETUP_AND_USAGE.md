# Conexión directa con OpenAI API

## Variables server-side

Configurar en el entorno del backend (Render, VPS o local):

- `OPENAI_API_KEY`: clave de proyecto de OpenAI. Obligatoria para habilitar el proveedor.
- `OPENAI_BASE_URL`: por defecto `https://api.openai.com/v1`.
- `OPENAI_DEFAULT_MODEL`: modelo autorizado en el proyecto; el valor inicial de ejemplo es `gpt-4o-mini`.

La clave no se incluye en la respuesta pública de configuración, frontend, PWA, logs ni archivos versionados. No pegarla en conversaciones ni commits.

## Uso desde GUSTY AI CONTROL

Cuando el backend tiene `OPENAI_API_KEY`, el registro de proveedores publica el proveedor `openai` como configurado. La PWA solo recibe el identificador del proveedor y sus metadatos públicos; las solicitudes salen desde el backend.

Las respuestas no-stream registran los campos de uso que devuelve la API (`prompt_tokens`, `completion_tokens`, `total_tokens`). En streaming, el proveedor solicita el evento final de uso con `stream_options.include_usage` y recoge los mismos campos cuando el endpoint lo devuelve.

Estos contadores son métricas por solicitud, no saldo disponible ni costo facturado. En esta primera entrega todavía no se guardan en un ledger persistente ni se convierten a dinero; eso requiere el siguiente módulo de presupuesto y persistencia durable.

## Medición oficial de uso y costos

OpenAI ofrece endpoints de Usage y Costs a nivel de organización. Las consultas de costos usan `GET /v1/organization/costs` y requieren una Admin API key con permisos adecuados. Los importes devueltos por Costs representan cargos por período y agrupación; no deben presentarse como crédito prepago restante.

La cuenta debe mantener separadas:
- saldo/crédito prepago confirmado (si existe y la cuenta permite consultarlo);
- costos observados por la API;
- límites de gasto configurados;
- presupuesto interno definido en GUSTY AI CONTROL.

Una Admin API key, si se incorpora, será un secreto distinto de la API key de inferencia y permanecerá solo en el backend.

## Límite externo adicional

OpenAI permite configurar límites de gasto mensual en determinadas API keys de proyecto mediante Admin API. Cuando la cuenta y el tipo de clave lo admitan, GUSTY AI CONTROL podrá mostrar/configurar esa defensa adicional con autorización explícita.

La documentación de OpenAI advierte que la aplicación del límite puede demorarse y el gasto puede exceder el umbral. Por eso este límite externo complementa, pero no reemplaza, el circuit breaker y los presupuestos server-side de GUSTY AI CONTROL.

## Estado de implementación

- [x] Proveedor oficial configurable desde backend.
- [x] Captura de tokens de entrada/salida/total cuando la respuesta los incluye, también en streaming.
- [x] Clave aislada en variables server-side.
- [ ] Ledger durable de solicitudes y consumo.
- [ ] Integración oficial Usage/Costs con Admin API key.
- [ ] Panel de saldo confirmado, costos, presupuestos y autonomía estimada.
- [ ] Circuit breaker persistente global y por agente.
- [ ] Pruebas de extremo a extremo con una clave real en staging.

Referencias oficiales:
- [OpenAI API Platform](https://platform.openai.com/docs/overview)
- [OpenAI Organization Costs API](https://platform.openai.com/docs/api-reference/organization/costs)
- [OpenAI API pricing](https://platform.openai.com/pricing)
