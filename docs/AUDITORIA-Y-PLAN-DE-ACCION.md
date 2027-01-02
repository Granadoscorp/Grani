# Auditoría Grani — Reporte técnico y plan de acción

> **Fecha:** 2027-01-02
> **Alcance:** monorepo `apps/client-app`, `apps/merchant-panel`, `apps/driver-app`, `packages/shared`, `packages/ui`, `supabase/` (migraciones y configuración).
> **Método:** revisión estática de código, SQL, políticas RLS, configuración y dependencias. No se modificó código como parte de la auditoría.
> **Uso de este documento:** cada hallazgo es una tarea con casilla `- [ ]`. Márcala al resolverla y registra la evidencia (PR, migración o consulta) en la [sección de seguimiento](#registro-de-resolución). Los hallazgos tienen ID estable (`C1`, `R1`, `UX-M2`…) para poder referenciarlos en commits/issues.

---

## ⚠️ Advertencias previas que condicionan el trabajo

1. **Drift entre migraciones y código.** Las apps usan tablas/columnas que no existen en `supabase/migrations/001_initial_schema.sql`. Es casi seguro que el proyecto Supabase remoto fue modificado desde el dashboard. **Antes de crear la migración correctiva, verifica el esquema real con las [consultas de solo lectura del Anexo D](#anexo-d-verificación-del-entorno-remoto-sql-de-solo-lectura)**.
2. **No se pudo auditar el dashboard remoto.** Buckets de Storage, políticas de `storage.objects`, la publicación `supabase_realtime`, Auth/SMTP y backups dependen de la configuración en la nube. Este documento indica qué verificar, no afirma cómo está en producción.
3. **Cambios sin commit al momento de la auditoría:** `apps/client-app/src/App.css`, `CartCheckoutView.tsx`, `LocationPickerMap.tsx`, `SavedAddressesSection.tsx`. El análisis refleja el estado del disco; confirma qué de eso está committed/desplegado (Netlify construye desde Git).
4. **La anon key es pública por diseño.** La seguridad vive en RLS, políticas de Storage y las RPC `SECURITY DEFINER`; nunca uses `service_role` en variables `VITE_*`.

---

## 📋 Resumen ejecutivo

El núcleo transaccional es sólido para un MVP: creación de pedidos y transiciones por RPC con `search_path` fijo, precios recalculados en servidor, locks de fila (`FOR UPDATE`), triggers de auditoría, escritura revocada sobre `orders`/`order_items` y una máquina de estados cerrada.

Los **ocho bloqueantes para un piloto real** son:

1. **C1** — El esquema versionado no reconstruye la base que usan las apps (`user_addresses`, `avatar_url`, `logo_url`, `banner_url`, `products.category/compare_at_price`).
2. **C2** — Storage sin buckets ni políticas versionadas; riesgo de sobrescritura entre usuarios si el dashboard quedó laxo.
3. **C3** — La publicación de Realtime y `replica identity full` no están en migraciones; el indicador "En vivo" puede mostrarse sin que lleguen eventos.
4. **C4** — El pool de repartidores expone todas las columnas de pedidos no asignados (direcciones, notas, IDs de cliente).
5. **C5** — El teléfono del cliente se exige en la RPC pero no se guarda en el pedido ni es visible para comercio/repartidor.
6. **R1** — La creación de pedido no es idempotente: una pérdida de respuesta tras el commit puede generar pedidos duplicados al reintentar.
7. **R2** — No hay timeouts en las llamadas a Supabase; una request colgada bloquea formularios y botones.
8. **UX-M1 / R5** — Las alertas al comercio dependen de una pestaña viva con sonido; sin notificación nativa ni WhatsApp pueden perderse pedidos.

En producto, Grani **apunta a una necesidad local real** (zonas concretas, direcciones por referencia, efectivo + Nequi/Daviplata, tienda/farmacia/canasta), pero falta validación comercial. La estrategia recomendada es un **piloto pequeño y asistido (solo casco de Arjona)**, con WhatsApp como canal de respaldo, regla de caja/liquidación definida y comisión fundacional baja.

---

## 🧭 Cómo usar el plan: tres olas

| Ola | Objetivo | Cuándo | Contenido |
|---|---|---|---|
| **Ola 0 — Verdad del entorno** | Que el repo y la nube describan el mismo sistema | Inmediato (0.5-1 día) | Anexo D; migración de sincronización; Storage; publicación Realtime; `seed.sql` |
| **Ola 1 — Demo comercial** | Poder mostrar el MVP con confianza a comercios y capturar entrevistas | Antes de visitar comercios | [Anexo B (kit de entrevistas)](#anexo-b-kit-de-entrevista-a-comercios), [Anexo C (guion de demo)](#anexo-c-guion-de-demo-feliz-para-comercios), datos demo, plan B de red |
| **Ola 2 — Piloto real** | Operar dinero, entregas e incidencias sin pérdidas | 2-4 semanas | Críticos C4/C5/R1/R2/R3/R4/R8, pagos, alertas WhatsApp, liquidación, navegación del driver, pin de entrega |
| **Ola 3 — Escala** | Crecer zonas, comercios y drivers | Después del piloto | Ubicación en vivo, Capacitor, índices/paginación, tests/CI, admin, PWA |

> **Distinción importante:** para una *demo de presentación* no necesitas cerrar todos los Críticos; el happy path actual funciona si el entorno remoto ya tiene el esquema aplicado. Para *mover dinero y hacer entregas reales*, sí son obligatorios los de la Ola 2.

---

# 1. Seguridad y Supabase

## 1.1 Hallazgos Críticos

### [ ] C1 — Drift de esquema: las migraciones no sostienen las queries de las apps

- **Prioridad:** 🔴 Crítico
- **Área:** DB / migraciones / reproducibilidad

**Evidencia de objetos usados y ausentes en `001_initial_schema.sql`:**

| Objeto usado por las apps | Evidencia en código | ¿En la migración? |
|---|---|---|
| Tabla `user_addresses` (con `lat`, `lng`, `is_default`, `label`…) | `apps/client-app/src/components/SavedAddressesSection.tsx:16,111,119,141,148,167`; `CartCheckoutView.tsx:87` | ❌ No existe en ningún `.sql` |
| `profiles.avatar_url` | `client-app/src/contexts/AuthProvider.tsx:22,321-336`; `driver-app/src/contexts/AuthProvider.tsx:9,236-251` | ❌ (`001:47-56`) |
| `merchants.logo_url`, `merchants.banner_url` | `merchant-panel/src/contexts/AuthProvider.tsx:15`; `MerchantSettings.tsx:53,62`; `CatalogScreen.tsx:28` | ❌ (`001:75-89`) |
| `products.category`, `products.compare_at_price` | `MerchantMenu.tsx:9,145,148-149,184,187,201` | ❌ (`001:91-101`) |
| `seed.sql` referenciado | `supabase/config.jsonc:77-83` (`sql_paths: ["./seed.sql"]`) | ❌ Archivo inexistente |

**Problema:** un proyecto Supabase nuevo creado solo con estas migraciones falla con errores PostgREST 400 en el `select` de perfil (las tres apps), en productos del comercio y en direcciones. La app cliente cae en *"No pudimos cargar tu perfil"* (`apps/client-app/src/App.tsx:108-110`). Además, la **RLS de `user_addresses` no está en el repo** y no puede auditarse.

**Acciones:**

- [ ] Ejecutar las consultas del [Anexo D](#anexo-d-verificación-del-entorno-remoto-sql-de-solo-lectura) contra el proyecto remoto y guardar el resultado en `docs/` (ej. `docs/db-snapshot-2027-01.md`).
- [ ] Generar una migración `003_sync_esquema_real.sql` (vía `supabase db diff` o exportando DDL) que incluya: `user_addresses` completa (con `lat/lng`, `is_default`, constraints), `avatar_url`, `logo_url`, `banner_url`, `products.category/compare_at_price` y cualquier otra diferencia.
- [ ] Definir y añadir en esa migración la RLS de `user_addresses`: `using (user_id = auth.uid())` y `with check (user_id = auth.uid())`, más `grant`/`revoke` explícitos.
- [ ] Reconstruir un entorno limpio (`supabase db reset` o proyecto de staging) y verificar que las tres apps arrancan y el happy path funciona.
- [ ] Crear `supabase/seed.sql` con datos demo (o documentar que el seed se carga por Studio).
- [ ] Establecer regla del equipo: **todo DDL pasa por migración Git**; nada de cambios de esquema manuales en el proyecto compartido.

**Criterio de aceptación:** levantar una base nueva desde cero con las migraciones + seed y que `npm run dev:client|merchant|driver` funcionen sin errores 400/404 de columnas o tablas.

---

### [ ] C2 — Storage: tres buckets usados, cero definición y cero políticas en el repo

- **Prioridad:** 🔴 Crítico
- **Área:** Storage / RLS de objetos

**Buckets referenciados:**

- `merchant-assets` y `menu-images` — `apps/merchant-panel/src/lib/imageUpload.ts:6-10`.
- `user-avatars` — `apps/client-app/src/contexts/AuthProvider.tsx:321` y `apps/driver-app/src/contexts/AuthProvider.tsx:236`.

No existe ninguna sentencia `insert into storage.buckets` ni `create policy ... on storage.objects` en las migraciones. La sección de buckets de `config.jsonc:139-146` está comentada.

**Problema:** las rutas son predecibles y las subidas usan `upsert: true`:

- `{merchantId}/logo.webp`, `{merchantId}/banner.webp`, `{merchantId}/{productId}.webp` — `imageUpload.ts:27-36`.
- `{userId}/avatar.webp` — `AuthProvider.tsx:235-241`.

Si el dashboard tiene una política laxa del tipo "autenticados pueden todo en `storage.objects`", cualquier usuario puede **sobrescribir** imágenes de otro comercio/repartidor. La validación de 5 MB/tipo es solo de cliente (`packages/ui/src/image.ts:1-27`); el límite local de 50 MiB (`config.jsonc:136`) no aplica al proyecto remoto.

**Acciones:**

- [ ] Listar buckets y políticas reales (Anexo D, consultas 4 y 5).
- [ ] Versionar la creación de buckets (públicos para lectura de catálogo/avatar; escritura restringida) en una migración.
- [ ] Políticas sugeridas (ajustar nombres y verificar sintaxis al aplicar):
  - Avatares: primer segmento de carpeta = `auth.uid()`:
    `(storage.foldername(name))[1] = auth.uid()` para `INSERT/UPDATE/DELETE`.
  - Assets de comercio: primer segmento = `merchants.id` y `merchants.owner_id = auth.uid()` (subconsulta a `public.merchants`).
  - Imágenes de producto: segundo segmento = `products.id` y el comercio dueño del producto pertenece al usuario.
  - Lectura pública solo donde el bucket sea público; en buckets privados usar URLs firmadas.
- [ ] Configurar en cada bucket: tamaño máximo (recomendado 2-5 MB) y MIME permitidos (`image/jpeg`, `image/png`, `image/webp`).
- [ ] Verificar que NO exista una política `using (true)` para `authenticated` en escritura.
- [ ] Añadir prueba manual: intentar subir un objeto a la carpeta de otro usuario/comercio con otro JWT y confirmar el 403.

**Criterio de aceptación:** dos cuentas A y B; A no puede escribir/sobrescribir en rutas de B; el comercio dueño sí puede subir las imágenes de sus productos; las imágenes públicas cargan por URL.

---

### [ ] C3 — Realtime: la publicación y `replica identity` no están versionadas

- **Prioridad:** 🔴 Crítico
- **Área:** Realtime / entorno

Las tres apps se suscriben a `orders`:

- Comercio: `apps/merchant-panel/src/components/OrdersDashboard.tsx:209-336` (filtro `merchant_id=eq...`).
- Driver: `apps/driver-app/src/components/DriverDashboard.tsx:280-340` (sin filtro en la suscripción).
- Cliente: `apps/client-app/src/components/MyOrdersScreen.tsx:230-302` (filtro `customer_id=eq...`).

Pero ninguna migración contiene:

```sql
alter publication supabase_realtime add table public.orders;
alter table public.orders replica identity full;
```

**Problema:** en un entorno reconstruido desde el repo, el canal se conecta (`SUBSCRIBED`) pero no llegan eventos. La UI muestra "En vivo" solo con `SUBSCRIBED` (`OrdersDashboard.tsx:325-326`, `DriverDashboard.tsx:326-327`, `MyOrdersScreen.tsx:292-293`): **el indicador no garantiza eventos**.

**Nota técnica verificada:** Realtime actual **sí aplica RLS** en INSERT/UPDATE (cada fila se autoriza contra el rol del suscriptor); los eventos DELETE son la excepción (no se usan aquí). En UPDATE, la política debe cumplirse sobre la fila nueva; esto afecta al reclamo de pedidos por drivers (ver R4).

**Acciones:**

- [ ] Verificar la publicación real (Anexo D, consulta 6).
- [ ] Añadir a una migración `alter publication ... add table public.orders` (usar `do $$ ... if not exists` si se quiere idempotente) y `alter table public.orders replica identity full`.
- [ ] Probar de extremo a extremo con dos clientes: inserción de pedido → evento INSERT en comercio; cambio de estado → evento UPDATE en cliente/driver.
- [ ] Mejorar el indicador de UI para distinguir "canal abierto" de "eventos recibidos recientemente" (opcional, ver R5).

**Criterio de aceptación:** en un entorno nuevo, sin configuración manual de dashboard, los tres clientes reciben eventos en menos de ~2 s en condiciones normales.

---

### [ ] C4 — Exposición de datos en el pool de repartidores (RLS amplia a nivel de columnas)

- **Prioridad:** 🔴 Crítico
- **Área:** RLS / privacidad de clientes

La política `orders_select_authorized` (`supabase/migrations/001_initial_schema.sql:669-681`) permite a cualquier driver activo leer **toda la fila** de cada pedido `ready` sin asignar, incluidos `delivery_address`, `delivery_landmark`, `customer_notes`, `customer_id`, montos y `payment_verified`.

La query de la app limita columnas (`DriverDashboard.tsx:22-41`), pero RLS es a nivel de **fila**, no de columna: un driver con conocimientos puede llamar a PostgREST pidiendo `*` y enumerar direcciones y notas de todos los pedidos del pueblo.

**Acciones:**

- [ ] Crear una RPC `get_available_orders()` (o vista con `security_invoker`) que exponga solo: `id`, `order_code`, `merchant_id`, `zona`, `delivery_landmark` aproximado, `total_amount`, `payment_method`, `created_at`; ocultar dirección exacta, notas y `customer_id` hasta el reclamo.
- [ ] Mantener la lectura completa del pedido solo para el driver ya asignado (la política actual ya lo permite por `driver_id = auth.uid()`).
- [ ] Alternativa de defensa en profundidad: `revoke select` sobre columnas sensibles de `orders` a `authenticated` y concederlas mediante la RPC.
- [ ] Auditar con un token de driver qué devuelve `GET /rest/v1/orders?select=*`.

**Criterio de aceptación:** con JWT de driver no asignado, la API no devuelve dirección exacta, notas ni `customer_id` de pedidos ajenos; después de reclamar, sí.

---

### [ ] C5 — El teléfono del cliente se exige, pero no viaja a comercio ni repartidor

- **Prioridad:** 🔴 Crítico (operativo)
- **Área:** DB / RLS / flujo de entrega

Evidencia:

- La RPC exige teléfono en el perfil: `001:379` (`nullif(btrim(p.phone), '') is not null`).
- `orders` no tiene columna de teléfono (`001:103-128`) y el `insert` no lo copia (`001:426-434`).
- `profiles_own_select` impide leer perfiles ajenos (`001:638`).
- Ninguna RPC devuelve contacto del cliente; las queries de comercio (`OrdersDashboard.tsx:22-51`) y driver (`DriverDashboard.tsx:22-41`) no incluyen datos de contacto del cliente.
- El único `tel:` de todas las apps es comercio→driver (`DriverOrderCard.tsx:97`).

**Problema:** si la dirección falla o el cliente no está, no existe forma de coordinar la entrega. Pedir el teléfono y no hacerlo usable genera falsa trazabilidad.

**Acciones (elegir una ruta; no abrir `profiles` alegremente):**

- [ ] **Ruta A (recomendada):** añadir `contact_name` y `contact_phone` a `orders`; poblarlos en `create_order_secure` desde el perfil del cliente (con texto de consentimiento en checkout).
- [ ] Ajustar la política/RLS o una RPC `get_order_contact(p_order_id)` para que comercio dueño y driver asignado lean ese teléfono; el resto no.
- [ ] Mostrar botón "Llamar al cliente" (`tel:`) en `OrderCard` del comercio y `DriverOrderCard`; opcionalmente botón de WhatsApp (`https://wa.me/57...` con mensaje prellenado).
- [ ] En "Mis pedidos" del cliente, mostrar teléfono del comercio y, cuando exista, del driver (los datos del comercio ya son públicos para el dueño del pedido).

**Criterio de aceptación:** comercio y driver pueden iniciar una llamada con el cliente desde la tarjeta; un usuario no relacionado no puede leer ese teléfono por API.

---

## 1.2 Hallazgos Importantes de Seguridad

### [ ] S1 — Autorización inconsistente: el comercio ve pedidos pero sus acciones pueden fallar por rol

- **Prioridad:** 🟠 Importante
- **Evidencia:** `merchant_update_order_status` exige `p.role='merchant'` (`001:466-474`); el panel deja entrar por `owner_id` (`merchant-panel/src/App.tsx:115-119`) y la RLS de orders/merchants solo verifica owner (`001:646-649, 675`). El trigger de alta crea perfiles `customer` por defecto (`001:49, 185-198`).

**Riesgo:** comercio correctamente vinculado pero con `profiles.role='customer'` carga sus pedidos, pero al aceptar recibe *"Pedido no encontrado o no autorizado"* (`001:478`), mensaje engañoso.

**Acciones:**

- [ ] Runbook de alta: Auth user → `profiles` (rol `merchant`) → fila `merchants` con `owner_id` → zona → `commission_rate`.
- [ ] En el AuthProvider del comercio, leer también `profiles.role/is_active` y mostrar una pantalla de "cuenta sin rol de comercio" con mensaje accionable (hoy solo comprueba comercios).
- [ ] Mejorar el mensaje de error de la RPC cuando el rol no coincide (distinguir "no autorizado" de "no encontrado" sin revelar existencia).
- [ ] Verificar lo mismo para drivers (la UI ya bloquea por rol, `driver-app/src/App.tsx:137`; falta el runbook de alta).

---

### [ ] S2 — Validación de entrada solo en el cliente

- **Prioridad:** 🟠 Importante
- **Evidencia:** reglas en `packages/shared/src/schemas.ts:14-24`; la RPC solo valida no nulos y cantidades/presencia de productos (`001:385-422`); `p_delivery_address`, `p_delivery_landmark` y `p_customer_notes` aceptan `''` y texto sin límite (`001:115-117, 426-434`); el máximo de 50 ítems es solo Zod (`schemas.ts:11`); sin rate limit por usuario.

**Acciones:**

- [ ] Replicar en `create_order_secure`: `length(btrim(...)) between 5 and 200` en dirección/referencia; notas máx. 300/500; quantity entre 1 y 50; rechazar arrays con más de N ítems.
- [ ] Proteger los casts `::integer`/`::uuid` con validación previa o bloques `exception` que devuelvan mensajes de negocio.
- [ ] Consolidar o rechazar `product_id` duplicados en `p_items`.
- [ ] Añadir un límite simple de pedidos por cliente por ventana (tabla de conteo o validación contra pedidos recientes) para frenar spam que dispare Realtime/sonido en el panel.

---

### [ ] S3 — Grants implícitos, acceso anónimo al catálogo y defensa en profundidad

- **Prioridad:** 🟠 Importante
- **Evidencia:** no hay `GRANT` explícitos en la migración (dependen de defaults de Supabase); políticas `USING (true)` sin cláusula `TO` para zonas/merchants/productos (`001:635, 646, 651-663`) → **anon puede leer el catálogo completo por API** (máx. 1000 filas por request, `config.jsonc:20`, pero paginable).
- [ ] Decidir y declarar explícitamente si el catálogo es público (recomendado para un eCommerce local) y documentarlo.
- [ ] Añadir `GRANT SELECT ... TO anon, authenticated` solo donde corresponda y `REVOKE` sobre `PUBLIC` para escrituras.
- [ ] En las revocaciones de `001:617-620`, considerar también `from public`.
- [ ] `002_restrict_rpc_execute.sql` es redundante con los revokes de `001`; documentar por qué existe o consolidar.

---

### [ ] S4 — `user_addresses`: carrera en la dirección principal

- **Prioridad:** 🟠 Importante
- **Evidencia:** dos updates consecutivos sin transacción (`SavedAddressesSection.tsx:140-152`).
- [ ] Añadir constraint parcial único: `create unique index ... on user_addresses(user_id) where is_default`.
- [ ] Crear RPC transaccional `set_default_address(p_id)` o trigger que garantice una sola default.
- [ ] Al crear la primera dirección, marcar default de forma atómica (hoy el cálculo `addresses.length === 0` en cliente, `:122`, falla en carreras/múltiples dispositivos).

---

### [ ] S5 — Índices críticos ausentes

- **Prioridad:** 🟠 Importante (antes de escalar; el piloto corto los perdona)
- **Evidencia:** deuda reconocida en `docs/ARCHITECTURE.md:61`; filtros en `OrdersDashboard.tsx:150-154`, `DriverDashboard.tsx:128-138`, `MyOrdersScreen.tsx:177-181`.

**Acciones (migración nueva):**

- [ ] `orders(merchant_id, created_at desc)`, `orders(driver_id, created_at desc)`, `orders(customer_id, created_at desc)`.
- [ ] `orders(status, driver_id)` para el pool `ready/driver null`.
- [ ] `order_items(order_id)`, `products(merchant_id)`, `user_addresses(user_id)`.
- [ ] Medir con `EXPLAIN ANALYZE` antes/después sobre datos reales del piloto.

---

### [ ] S6 — Auth, headers, CI y calidad

- **Prioridad:** 🟡 Mejora / 🟠 Importante según exposición
- [ ] Añadir headers de seguridad en los tres `netlify.toml` (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, CSP que permita Supabase + tiles OSM).
- [ ] Producción: definir SMTP real y política de confirmación de email (hoy desactivada, `config.jsonc:261`); SMS off (`:306`), por eso el teléfono no está verificado.
- [ ] Exigir contraseñas más fuertes para cuentas merchant/driver (hoy mín. 6, `validation.ts:22`).
- [ ] Añadir tests de integración de las 4 RPC contra Supabase local (estados válidos/inválidos, comisión, bloqueos de driver) y un workflow de CI que ejecute `npm run lint:all` + build.
- [ ] `supabase/config.jsonc` contiene IDs y configuración local; revisar que no se mezcle con configuración productiva.

**Buenas prácticas que deben conservarse (no regresionar):**

- `SECURITY DEFINER` con `SET search_path = public, pg_temp` en todas las funciones (`001:26, 63, 182, 214, 238, 264, 296, 356, 461, 499, 572`).
- Precios recalculados en servidor y snapshot en `order_items` (`001:405-444`).
- Escritura de `orders/order_items` revocada y acceso solo por RPC (`001:619-620`).
- `FOR UPDATE` en transiciones y reclamo (`001:475, 512, 586`).
- Triggers de protección de columnas sensibles (`001:210-257`) y auditoría (`001:260-337`); `audit_logs` solo lectura admin (`001:697`).
- Constraints de totales y coherencia de verificación de pago (`001:121-125`).

---

# 2. Robustez y casos borde (red móvil intermitente)

## 2.1 Matriz de escenarios

| Escenario | Comportamiento actual | Severidad | Tarea |
|---|---|---|---|
| Caída de señal al crear pedido tras commit del servidor | Error en cliente, carrito conservado, reintento → **pedido duplicado** | 🔴 Crítico | [R1] |
| Request sin respuesta (colgada) | Sin timeout; botón bloqueado minutos | 🔴 Crítico | [R2] |
| Respuesta perdida en cambio de estado | UI muestra error; reintento rechazado por transición inválida aunque ya se aplicó | 🟠 Importante | [R3] |
| Dos drivers reclaman el mismo pedido | La DB serializa; el perdedor mantiene la tarjeta "Tomar" y recibe error al pulsar | 🟠 Importante | [R4] |
| WebSocket cae / red del operador lo bloquea | Pill "Sin tiempo real"; sin polling ni refetch al recuperar foco/red | 🟠 Importante | [R4] |
| Comercio cambia de app / bloquea teléfono | Sonido solo dentro de pestaña; sin notificación nativa/WhatsApp | 🔴 Crítico piloto | [R5] |
| Subida de imagen con mala red | Compresión buena; sin timeout/progreso/reintento; posible archivo huérfano | 🟡 Mejora | [R6] |
| Refrescar/cerrar pestaña del cliente | Carrito y checkout en memoria; se pierden | 🟠 Importante | [R7] |
| Cliente ausente / dirección mala / rechazo de pago | No hay estado de excepción; pedido puede quedar "on_the_way" zombi | 🟠 Importante | [R8] |
| Comercio desactivado a mitad de entrega | El embed del comercio puede llegar `null` por RLS; no hay snapshot en `orders` | 🟠 Importante | [R8] |
| Historiales sin límite | Comercio recarga TODOS los pedidos con ítems en cada INSERT; driver trae todo su histórico | 🟡 Mejora | [R9] |

## 2.2 Tareas de robustez

### [ ] R1 — Idempotencia en creación de pedidos

- **Evidencia:** `CartCheckoutView.tsx:171-232`; limpieza de carrito solo tras éxito (`CatalogScreen.tsx:349-360`); RPC `001:345-447`.
- [ ] Generar `client_request_id` (UUID) una sola vez por intención de compra y guardarlo en estado del checkout.
- [ ] Añadir columna `orders.idempotency_key uuid` (o tabla `order_idempotency`) con `unique (customer_id, idempotency_key)`.
- [ ] Modificar `create_order_secure` para insertar con esa clave y, ante conflicto, devolver el `order_id` existente (no crear duplicado).
- [ ] Mientras no exista migración: ante error de red en la creación, consultar los pedidos más recientes del cliente y preguntar "¿Ya se envió? Revisa tu último pedido" antes de permitir reenviar.
- [ ] No limpiar el carrito hasta confirmar `orderId` válido (hoy ya es así; conservar).

### [ ] R2 — Timeouts y cancelación de requests

- **Evidencia:** `supabase.ts:10` sin opciones de timeout; el único timeout es el de geolocalización (`LocationPickerMap.tsx:65`).
- [ ] Crear un helper `withTimeout(promise, ms)` basado en `AbortController` (10-15 s para RPC/queries; más largo para subida de imágenes con progreso).
- [ ] Usarlo en creación de pedido, RPC de estado y queries iniciales.
- [ ] Al vencer, mostrar mensaje específico ("La conexión tardó demasiado; verifica si tu pedido quedó creado en 'Mis pedidos' antes de reintentar") y **no** dejar el botón en estado ocupado eternamente.
- [ ] Nota: `AbortController` cancela del lado del cliente; el servidor puede completar la operación → por eso R1 es obligatorio para creación.

### [ ] R3 — Reconciliación de transiciones de estado

- **Evidencia:** `OrdersDashboard.tsx:382-396`; `DriverDashboard.tsx:382-393`; reglas SQL `001:481-487` y `594-606`.
- [ ] Tras cualquier error de RPC de estado, recargar el pedido afectado (o la lista) y reconciliar la UI con el estado real en vez de conservar el error fijo.
- [ ] En las RPC, tratar como éxito idempotente cuando el pedido ya está en el estado objetivo (o en un estado posterior válido), o devolver un código claro que el cliente interprete como "ya estaba hecho".
- [ ] Deshabilitar el botón que corresponda al estado real después de reconciliar.

### [ ] R4 — Respaldo de actualización: polling, visibilidad y recuperación de Realtime

- **Evidencia:** `DriverDashboard.tsx:245-340`; `OrdersDashboard.tsx:204-336`; `MyOrdersScreen.tsx:227-302`; no hay `visibilitychange`, `online` ni `setInterval` de datos.
- [ ] Polling ligero (30-60 s) solo con la pestaña visible como red de seguridad; usar las mismas funciones de fetch existentes.
- [ ] Refetch al dispararse `visibilitychange` (visible) y `window` `online`.
- [ ] Si el canal emite `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED`, recrear el canal con backoff (hoy solo cambia el pill).
- [ ] En el claim del driver, si la RPC devuelve error de transición/conflicto, tratarlo como "pedido ya tomado": refrescar listas y quitar la tarjeta de disponibles.
- [ ] Revisar el caso RLS→Realtime: el UPDATE `ready → picked_up` deja de ser visible para los demás drivers, por lo que no reciben evento; el polling/refresh es quien corrige su UI.

### [ ] R5 — Alertas confiables para el comercio (crítico de piloto)

- **Evidencia:** sonido `packages/ui/src/sound.ts:58-77`; evento en `OrdersDashboard.tsx:226`; no hay service worker/manifest (`apps/client-app/index.html:1-14`).
- [ ] Corto plazo: Web Notifications API con permiso, título "Nuevo pedido #CÓDIGO" y foco a la pestaña; mantener alerta sonora; instrucción operativa de mantener el panel abierto, con cargador y volumen.
- [ ] **Canal WhatsApp (recomendado para el piloto):** función/servicio que ante INSERT en `orders` envíe mensaje al comercio (WhatsApp Business API, un webhook + gateway local, o incluso un procedimiento semimanual asistido por el equipo al inicio).
- [ ] Plan de respaldo humano: el operador de Grani monitorea un dashboard/hoola de pedidos y confirma por WhatsApp/teléfono con el comercio si no hay aceptación en X minutos.
- [ ] Escalar una alerta interna si un pedido lleva >3-5 min en `pending` sin aceptar.

### [ ] R6 — Subida de imágenes

- [ ] Añadir timeout/reintento manual claro y barra de progreso (XHR/fetch con `onUploadProgress` si se requiere).
- [ ] Tras subir imagen y fallar el UPDATE de `image_url`, permitir "Reintentar asociar imagen" sin re-comprimir de nuevo (conservar el blob/subida o la URL).
- [ ] Job/limpieza manual de objetos huérfanos en el piloto (bajo volumen, con listado del bucket).

### [ ] R7 — Persistencia del carrito y borrador de checkout

- [ ] Guardar carrito + comercio + zona + dirección/notas en `localStorage` (o IndexedDB) con sello de tiempo.
- [ ] Al reanudar, revalidar productos (disponibilidad/precio) y descartar el borrador si el comercio cambió o pasaron >24 h.
- [ ] No persistir datos de pago sensibles (el método seleccionado sí es preferencia, no dato bancario).

### [ ] R8 — Estados de excepción y snapshot del comercio

- [ ] Añadir estado de excepción (ej. `delivery_failed`) o tabla de incidencias `order_issues` (tipo, nota, adjunto opcional, actor, timestamp) sin romper el enum actual si no se desea migrar el enum (usar tabla relacionada).
- [ ] Acciones del driver: "Cliente no contesta", "Dirección no encontrada", "Pago rechazado", "Reprogramar"; y del comercio: "Producto agotado / sustitución".
- [ ] Registrar el efectivo cobrado (`cash_collected_amount`) y quién lo recibió.
- [ ] Añadir snapshot de nombre/teléfono/dirección del comercio en `orders` (o vista/RPC de detalle para participantes) para que un comercio desactivado no deje al driver sin datos a mitad de ruta.

### [ ] R9 — Paginación y ventanas de datos

- [ ] Comercio: limitar la vista activa a pedidos abiertos + últimas 24-48 h; histórico paginado con filtros por fecha/estado.
- [ ] Driver: "Mis entregas" abiertas + histórico reciente con paginación.
- [ ] Evitar el refetch total de pedidos en cada INSERT a medida que crezca el volumen; mantenerlo solo mientras el dataset sea pequeño o sustituirlo por actualización incremental del INSERT payload + fetch de ítems del pedido nuevo.

---

# 3. UX / Producto (las tres apps)

## 3.1 App Cliente

- [ ] **UX-C1 — Registro antes de ver valor.** Hoy `App.tsx:100-102` exige sesión para entrar aunque el catálogo tiene lectura pública. Permitir navegar anónimo y pedir cuenta/teléfono en el checkout. Evaluar OTP por WhatsApp/SMS a futuro (hoy SMS deshabilitado, `config.jsonc:306`).
- [ ] **UX-C2 — Pago manual incompleto.** No hay números Nequi/Daviplata en `merchants` (`001:75-89`) ni en `MerchantSettings.tsx:13-20`. Definir cuentas (del comercio o centralizada), mostrarlas en checkout/confirmación con titular, número, monto y botón copiar; añadir carga de comprobante (tabla `payment_proofs` o campo URL en Storage) si el piloto lo requiere.
- [ ] **UX-C3 — Sin contacto en el seguimiento.** `MyOrdersScreen.tsx:19-33` solo trae nombre del comercio. Añadir teléfono del comercio y, cuando exista, del driver (depende de C5).
- [ ] **UX-C4 — El pin del mapa se descarta.** `CartCheckoutView.tsx:500-503` lo admite explícitamente; la RPC no lo recibe (`001:345-352`). Persistir `delivery_lat/lng` en `orders` y mostrarlo al driver; asociar también a `user_addresses` (ya tiene columnas).
- [ ] **UX-C5 — Sin cancelación, ETA ni seguimiento humano.** Añadir cancelación del cliente solo en `pending`/`accepted` (con RPC y reglas), tiempo estimado, y mensaje/contacto del driver. El progress tracker actual (`MyOrdersScreen.tsx:86-152`) es buena base.
- [ ] **UX-C6 — Confirmación muestra UUID interno.** `OrderConfirmationScreen.tsx:85-88`: mostrar solo `order_code`; mover el UUID a un detalle técnico colapsado o eliminarlo.
- [ ] **UX-C7 — Zona manual sin ayuda GPS.** El selector existe (`CatalogScreen.tsx:604-615`) y la default es la primera alfabética (Arjona, `:147-152`). Sugerir zona desde el pin/GPS o desde la dirección guardada; validar que el fee mostrado coincide con la zona del comercio.
- [ ] **UX-C8 — Carrito efímero.** Ver R7.
- [ ] **UX-C9 — PWA mínima:** manifest, iconos, theme-color (ya existe meta), service worker que cachee el shell y permita "Agregar a inicio"; no prometer offline de datos aún.
- [ ] **UX-C10 — Re-pedir** desde un pedido anterior y **calificación** posterior a entrega (puede esperar a la Ola 3).

## 3.2 Panel Comercio

- [ ] **UX-M1 — Alertas confiables:** ver R5. Es el punto de mayor riesgo de adopción del piloto.
- [ ] **UX-M2 — Liquidación y caja.** Estado de cuenta por comercio: pedidos, subtotal, comisión, domicilios, efectivo recolectado, saldo a favor; exportación CSV. Mientras no haya módulo, usar reporte SQL/hoja de cálculo quincenal (ver sección 5 del reporte original y Anexo de economía).
- [ ] **UX-M3 — Toggle rápido de disponibilidad** en la tarjeta de producto (hoy el switch vive dentro del formulario, `MerchantMenu.tsx:370-382`).
- [ ] **UX-M4 — Horarios de apertura** semanales o, como mínimo, recordatorio/botón de cerrado por hoy (hoy solo `is_open` manual, `001:85`).
- [ ] **UX-M5 — Gestión de faltantes:** cancelar/sustituir ítem y cancelar pedido en preparación con motivo (hoy la RPC bloquea cancelar después de `accepted`, `001:481-483`).
- [ ] **UX-M6 — Verificación móvil real** del panel en gama media Android (hay responsive en `merchant-panel/src/App.css`, breakpoints 768/900/1244). Probar el flujo completo con una mano.
- [ ] **UX-M7 — Onboarding asistido:** alta del comercio, carga inicial de menú por foto/WhatsApp, capacitación de 15 min, tarjeta con teléfono de soporte Grani.

## 3.3 App Repartidor

- [ ] **UX-D1 — Navegación:** botón "Cómo llegar" con enlace `geo:`/Google Maps/Waze usando la dirección (y el pin cuando exista). Hoy solo hay texto y llamada al comercio (`DriverOrderCard.tsx:85-112`).
- [ ] **UX-D2 — Teléfono del cliente:** depende de C5.
- [ ] **UX-D3 — Clarificar "Tomar" vs "Recoger":** hoy un clic salta `ready → picked_up` (`001:592-593`). O separar `accepted`/asignación de `picked_up`, o renombrar el botón a "Recogí el pedido" y ajustar tiempos.
- [ ] **UX-D4 — Filtrar por zona:** el pool actual es global (`DriverDashboard.tsx:127-139`; RLS `001:676-679`); usar `profiles.zone_id` (`001:52`) o la zona del pedido; mostrar zona y distancia aproximada.
- [ ] **UX-D5 — Turno/disponibilidad:** toggle "Disponible / No disponible" para que el driver deje de recibir pedidos sin que el admin lo desactive.
- [ ] **UX-D6 — Prueba de entrega y efectivo:** foto/firma opcional, confirmación de monto cobrado, registro de liquidación diaria.
- [ ] **UX-D7 — Identidad del driver hacia el cliente:** nombre, foto y teléfono en el seguimiento del pedido.

## 3.4 Plataforma / Admin

- [ ] **UX-P1 — Runbook administrativo** (mientras no exista app admin): creación de zona, comercio, driver, ajuste de `commission_rate`, resolución de disputas, reembolsos y desactivación de cuentas. El rol `admin` existe (`001:8`) pero no hay interfaz.
- [ ] **UX-P2 — Tests y CI:** al menos pruebas de las 4 RPC y del flujo de estados; workflow de lint/build en GitHub Actions (hoy `.github/` solo tiene `copilot-instructions.md`).

---

# 4. Mapa y Capacitor (siguiente fase)

**Estado actual:** `react-leaflet@5` + `leaflet@1.9.4` solo en `client-app/package.json:16-20`; mapa selector en `LocationPickerMap.tsx`; **Capacitor no está instalado ni configurado**; no hay coordenadas en `orders`.

## 4.1 Riesgos y tareas

- [ ] **MP1 — Tiles de OSM en producción.** El uso actual (`LocationPickerMap.tsx:82-85`) es aceptable para piloto de bajo volumen, pero la política de OSM restringe carga masiva y no hay SLA. Migrar a proveedor con API key (MapTiler/Mapbox/Stadia), restringir la clave por paquete/firma y evaluar caché de tiles. No depender de geocoding preciso en Arjona: el valor es el pin manual + referencia.
- [ ] **MP2 — `invalidateSize()`:** el mapa hoy se monta solo al abrir el `<details>` (`SavedAddressesSection.tsx:291-307`, `CartCheckoutView.tsx:484-506`), lo que evita el mapa gris. Al moverlo a pestañas/modales nativos u orientación, invalidar tamaño tras la transición. Conservar el `divIcon` propio (`LocationPickerMap.tsx:6-11`) que ya resuelve las rutas de iconos.
- [ ] **MP3 — Permisos nativos de ubicación.** Android: `ACCESS_COARSE/FINE_LOCATION`; background añade `ACCESS_BACKGROUND_LOCATION` + foreground service con notificación. iOS: descripciones `WhenInUse`/`AlwaysAndWhenInUse`. Crear un adapter `GeolocationService` con `@capacitor/geolocation` en nativo y `navigator.geolocation` en web; pedir permiso contextual, no al arranque.
- [ ] **MP4 — No escribir ubicación en `orders`.** El trigger de auditoría copia la fila completa en cada UPDATE (`001:272-289`); actualizar `orders` cada 3-5 s inflaría `audit_logs`, el WAL, Realtime y la autorización RLS por evento.
- [ ] **MP5 — Arquitectura objetivo de ubicación en vivo:**
  - Canal **Broadcast** `order:{id}:location` para fluidez (3-5 s). Requiere políticas RLS en `realtime.messages` (quién transmite: driver asignado; quién recibe: cliente/comercio del pedido).
  - Tabla **`driver_locations`** (`driver_id`, `order_id`, `lat`, `lng`, `accuracy`, `heading`, `speed`, `created_at`) como fuente de verdad mínima, con RLS y escritura throttleada; el cliente que entra tarde obtiene el último punto por REST y luego escucha Broadcast/cambios.
  - Detener tracking en `delivered/cancelled`; retención corta; mostrar antigüedad del punto; descartar lecturas con mala precisión; filtrar por distancia/tiempo.
- [ ] **MP6 — Ciclo de vida del WebView.** Al volver de background (`resume` de Capacitor, `visibilitychange`, `online`): verificar/recrear canal Realtime y hacer fetch de estado + última ubicación.
- [ ] **MP7 — Batería.** `enableHighAccuracy` continuo drena; usarlo solo en primer plano durante entrega activa y modo balanceado en background.
- [ ] **MP8 — Alcance de shells nativos.** Recomendado: **cliente y driver** a Capacitor; **comercio** sigue web responsive. Las variables `VITE_*` se hornean en el build (`lib/supabase.ts:3-9`): preparar builds por entorno.
- [ ] **MP9 — Requisitos de tienda.** Implementar **eliminación/anonymización de cuenta dentro de la app** (hoy solo hay logout); verificar que los pagos externos (efectivo/transferencia por bienes físicos) no requieren IAP; preparar screenshots, permisos y policy de privacidad.
- [ ] **MP10 — Integración con apps de pago y cámara.** Deep links de retorno desde Nequi/Daviplata; plugin Camera para comprobantes y fotos de producto (hoy `<input type="file">` vía `ImageDropzone`); back button de Android, safe areas (`viewport-fit=cover` ya existe en `index.html:6`), teclado y splash.

---

# 5. Validación de demanda y modelo económico

> Esta sección consolida la parte de negocio del reporte y la convierte en plan de entrevistas y números.

## 5.1 Señales de encaje locales (a favor)

- Zonas reales con fee diferenciado por distancia (`001:700-704`): Arjona casco $3.500, Turbaco $4.000, Gambote/Sincerín $8.000.
- Pagos locales: efectivo + Nequi/Daviplata manual (`001:9`).
- Categorías más allá de restaurantes: farmacia, cuidado personal, canasta, lácteos, tienda (`MerchantMenu.tsx:11-24`).
- Direcciones por punto de referencia obligatorio (`001:116`, `schemas.ts:18-21`).
- Comisión configurable por comercio (`001:84`).

## 5.2 Qué validar antes de construir más

No existe evidencia en el repo de entrevistas, LOIs, comercios comprometidos ni métricas. El riesgo principal hoy es de demanda, no técnico. Ejecutar un **piloto de conserjería de 2-4 semanas**:

1. Una sola zona densa (casco de Arjona).
2. 5-10 comercios fundacionales (restaurantes + tienda/canasta + farmacia/licorera).
3. Operación asistida por WhatsApp: Grani confirma pedido con comercio y driver; la app registra.
4. Cerrar primero contacto, cuentas de pago y regla de caja.
5. Medir las métricas del [Anexo B](#anexo-b-kit-de-entrevista-a-comercios).

## 5.3 Qué mejorar para que sea atractiva y lucrativa

**Cliente:** precios claros sin recargos ocultos; primer envío gratis/descuento de lanzamiento; WhatsApp/teléfono de soporte; pin que se guarda; repetir pedido; PWA.

**Comercio:** alta y menú asistidos; comisión fundacional baja; liquidación puntual y visible; alertas por WhatsApp; toggle de producto agotado; opción de usar su propio domiciliario con comisión reducida.

**Driver:** el domicilio 100% para él al inicio; bonos por hora pico/lluvia/productividad; liquidación diaria/semanal; navegación y teléfono del cliente.

**Plataforma (ingresos futuros):** slots destacados/promociones, suscripción SaaS para alto volumen, comisión de categorías de alto margen, pasarela de pago cuando el volumen justifique el costo.

## 5.4 Economía y comisión recomendada (COP)

**Cómo funciona hoy el ingreso:**

- Comisión solo sobre subtotal: `001:424` (`subtotal * commission_rate/100`).
- El cliente paga `subtotal + delivery_fee` (`001:121, 433`).
- El fee de domicilio ($3.500/$4.000/$8.000) está pensado para el driver; no hay módulo de liquidación.
- Comisión por defecto: 12% (`001:84`), rango 0-40%.

**Comisión por pedido según ticket:**

| Ticket subtotal | 10% | 12% (actual) | 15% | 18% |
|---|---:|---:|---:|---:|
| $20.000 | $2.000 | $2.400 | $3.000 | $3.600 |
| $25.000 | $2.500 | $3.000 | $3.750 | $4.500 |
| $35.000 | $3.500 | $4.200 | $5.250 | $6.300 |

**Costos mensuales tempranos (estimación por validar):**

- Coordinador/soporte part-time: $800.000–$1.500.000.
- Marketing local: $500.000–$1.500.000.
- Supabase (gratis al inicio; Pro ≈ $100.000), WhatsApp/herramientas: $0–$300.000.
- Bonos de productividad a drivers: variables.
- Total típico: **$1,5M–$3M/mes** sin fundadores.

**Umbral de equilibrio si el domicilio se traslada íntegro al driver:**

`Pedidos/mes = Costos fijos / (Ticket promedio × % comisión)`

- Ticket $20.000 al 12% ($2.400): $2,0M → ~833/mes (~28/día); $3,0M → ~1.250 (~42/día).
- Ticket $25.000 al 12% ($3.000): $2,0M → ~667/mes (~22/día); $3,0M → 1.000 (~33/día).
- Ticket $25.000 al 15% ($3.750): $2,0M → ~533/mes (~18/día).

**Recomendación de política comercial:**

1. **Fase fundacional (1-2 meses / primeros 10-20 comercios): 0-8%**, incluso 0% los primeros 30-60 días, a cambio de menú completo, precio competitivo y compromiso de promoción. La tarifa de 12% puede quedar como lista, pero no cobrarla el día uno contra la alternativa de WhatsApp directo.
2. **Piloto estable: 12-15%**, escalonada por volumen (15% base; 12% sobre N pedidos/mes). Evaluar comisión mínima solo en tickets muy bajos.
3. **Comercio con domiciliario propio: 5-8%** (Grani aporta software, menú, cobro y demanda, no flota).
4. **No monetizar el domicilio al inicio:** debe ser ingreso del driver y fee transparente. Si hace falta margen, usar un recargo de servicio fijo y visible ($500-$1.000), no inflar el domicilio.
5. **Regla de caja desde el día 1** (aunque sea hoja de cálculo):
   - **Efectivo:** el driver cobra `total_amount`; se queda el `delivery_fee`; subtotal − comisión corresponde al comercio; saldos comercio↔plataforma↔driver se liquidan semanalmente.
   - **Transferencia a cuenta de Grani:** Grani recauda y liquida al comercio (subtotal−comisión) y al driver (fee).
   - **Transferencia directa al comercio:** el comercio recibe el subtotal y Grani le factura la comisión; el driver cobra el domicilio contra entrega.
   - Sin esta regla y sin cuadre semanal, la comisión mostrada en `OrderCard.tsx:135-138` genera conflicto con los aliados.

---

# Anexo A — Checklist de demo vs piloto

## A.1 Qué debe funcionar para la DEMO con comercios (Ola 1)

- [ ] Entorno demo estable (producción o staging) con el esquema real verificado.
- [ ] Datos semilla: 1 zona Arjona, 1 comercio estrella con logo/banner y 8-12 productos con fotos, 1 cliente demo con teléfono, 1 driver demo.
- [ ] Tres sesiones listas en tres dispositivos/pestañas (cliente, comercio, driver) y credenciales escritas.
- [ ] Happy path ensayado < 5 min: pedido → sonido comercio → aceptar/preparar/listo → driver toma → en camino → entregado → cliente ve progreso.
- [ ] Plan B: hotspot del presentador, videos/capturas del flujo por si Realtime falla, pestañas con sesión iniciada antes de la reunión.
- [ ] Evitar en vivo: pago Nequi automático (mostrarlo como "transferencia coordinada con comprobante"), mapa de seguimiento GPS (no existe), cancelaciones, registro autónomo de comercios, datos reales de clientes.
- [ ] Presentación de 10 diapositivas: problema local, cómo funciona (demo), propuesta para el comercio, comisión fundacional, qué incluye (menú, pedidos, repartidores, cobro), cronograma piloto, casos de éxito/datos de la entrevista, condiciones y siguiente paso.
- [ ] Llevar el [Anexo B](#anexo-b-kit-de-entrevista-a-comercios) impreso o en formulario.

## A.2 Qué debe estar cerrado para el PILOTO con dinero y entregas reales (Ola 2)

- [ ] C1, C2, C3 cerrados (entorno reproducible, Storage y Realtime correctos).
- [ ] C5 + UX-C3: teléfonos de contacto cliente↔comercio↔driver.
- [ ] UX-C2: cuentas de transferencia definidas y comprobante; o piloto solo efectivo + transferencia directa al comercio.
- [ ] R1 (idempotencia), R2 (timeouts), R3/R4 (reconciliación y polling).
- [ ] R5: canal de alerta al comercio (WhatsApp o Web Push + operador de respaldo).
- [ ] R8: estados de incidencia y registro de efectivo.
- [ ] UX-C4: pin/coordenadas de entrega persistidos; UX-D1 navegación; UX-D4 zona del driver.
- [ ] Regla de liquidación y reporte semanal (UX-M2).
- [ ] Runbook de alta y soporte (UX-P1), con horario de atención y contacto de Grani.
- [ ] Acuerdo simple con el comercio: comisión del piloto, responsabilidad de precios/menú, tiempos de preparación, zonas y horarios, manejo de faltantes.

---

# Anexo B — Kit de entrevista a comercios

## B.1 Datos de clasificación (capturar en formulario)

- Fecha, entrevistador, nombre del comercio, contacto, barrio/zona, categoría.
- Antigüedad, tamaño del local, número de empleados, horarios y días de operación.
- ¿Tiene domicilio propio? ¿Cuántos domiciliarios? ¿Usa mototaxistas/apps?
- Volumen actual: pedidos/día (salón, para llevar, domicilio), ticket promedio.
- Porcentaje de pedidos por: WhatsApp, teléfono, apps (Rappi/Didi/otras), local.
- Ticket promedio de domicilio y costo que cobra al cliente.
- Comisión que paga hoy en apps y qué incluye.
- Métodos de pago que acepta (efectivo, Nequi, Daviplata, datáfono).
- Productos top y márgenes aproximados; frecuencia de productos agotados.
- Zonas reales de entrega y tiempos; problemas con direcciones/referencias.

## B.2 Preguntas abiertas

1. Cuéntame cómo entra y se despacha un domicilio hoy, desde que el cliente escribe hasta que recibe.
2. ¿Qué es lo que más te quita tiempo o errores de ese proceso?
3. ¿Qué pasa cuando no hay producto, la dirección está mal o el cliente no contesta?
4. ¿Cuántos pedidos pierdes o retrasas por mala comunicación?
5. ¿Qué te gustaría que hiciera una plataforma local que hoy no hacen las grandes?
6. Si Grani consigue más pedidos en tu zona, ¿a partir de qué volumen te interesa?
7. ¿Qué comisión considerarías justa? ¿Qué tendría que incluir para pagarla con gusto?
8. ¿Pagarías una mensualidad fija además de una comisión reducida?
9. ¿Estarías dispuesto a poner ofertas/exclusivas para los primeros clientes de Grani?
10. ¿Nos presentarías a otros 2-3 comercios de la zona? (bloque de referidos)
11. ¿Te sumarías a un piloto de 4 semanas con X pedidos/semana y condiciones fundacionales?

## B.3 Señales cuantitativas de compromiso

- **Willingness to pay:** rango de comisión aceptable (0-8 / 9-12 / 13-15 / 16+).
- **Probabilidad de recomendar (0-10)** y NPS cualitativo.
- **Compromiso real:** firma de carta/LOI, entrega de menú completo + fotos, disponibilidad para capacitación, oferta de lanzamiento, referidos.
- **Datos operativos:** tiempos de aceptación/preparación, % de cancelaciones, % de pedidos con pago digital.

## B.4 Qué hacer con las respuestas

- [ ] Crear una fila por comercio en una planilla compartida (CRM simple): estado (contactado/entrevistado/comprometido/activo), dueño, fecha de próxima acción.
- [ ] Cruzar lo dicho con la prueba del MVP: mostrar el flujo y observar dónde se confunden (no solo preguntar: dejar que usen el panel).
- [ ] Usar las objeciones reales para ajustar la presentación y el roadmap de la Ola 2.

---

# Anexo C — Guion de demo feliz para comercios

> Objetivo: que el comerciante se vea a sí mismo recibiendo pedidos, no explicar arquitectura. Tiempo objetivo: 5-7 min de demo + 10 min de conversación.

1. **Cliente (60 s):** abrir Grani → zona Arjona → entrar al comercio demo → mostrar menú con fotos y promoción → agregar 2 productos → carrito → checkout con dirección de ejemplo y referencia → elegir efectivo → confirmar → mostrar código de pedido y seguimiento.
2. **Comercio (90 s):** mostrar el panel con el pedido entrando en vivo y sonido → botón Aceptar → Preparando → Listo → explicar que desde el celular/tablet gestiona todo y que recibirá alerta por WhatsApp en el piloto.
3. **Driver (90 s):** pedidos disponibles → Tomar → recoger → En camino → Confirmar entrega → explicar que ve dirección, referencia, notas, teléfono del comercio y pronto navegación y teléfono del cliente.
4. **Cliente final (30 s):** mostrar la barra de progreso avanzando en tiempo real.
5. **Cierre comercial:** comisión fundacional, sin costo de entrada en el piloto, qué pone el comercio (menú, tiempos, calidad), qué pone Grani (tecnología, despacho, soporte, promoción), acuerdo de 4 semanas y siguiente paso.

**Reglas durante la demo:**

- No disculparse por lo que falta; enmarcar: *"esto es justo lo que estamos validando con comercios fundacionales; tu opinión define la versión de piloto"*.
- Si algo falla en vivo, usar el video/capturas del plan B y tomar nota del error (convertirlo en tarea de este documento).
- Terminar siempre con una acción concreta y fecha: enviar menú, agendar capacitación o firma del acuerdo piloto.

---

# Anexo D — Verificación del entorno remoto (SQL de solo lectura)

Ejecutar en **Supabase Dashboard → SQL Editor** del proyecto real. Todas son lecturas; no modifican nada. Guardar los resultados como evidencia del drift.

**1. Tablas y RLS habilitado en `public`:**

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

**2. Columnas reales (comparar contra `001_initial_schema.sql`):**

```sql
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;
```

**3. Políticas RLS de `public`:**

```sql
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;
```

**4. Buckets de Storage:**

```sql
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by name;
```

**5. Políticas de Storage:**

```sql
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage'
order by tablename, policyname;
```

**6. Publicación de Realtime y réplica de `orders`:**

```sql
select pubname, schemaname, tablename
from pg_publication_tables
where pubname = 'supabase_realtime'
order by tablename;

select relname, relreplident
from pg_class
where relnamespace = 'public'::regnamespace
  and relname = 'orders';
-- relreplident: 'd' = default (solo PK en old), 'f' = full
```

**7. Índices existentes en tablas núcleo:**

```sql
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename in ('orders','order_items','products','user_addresses','profiles','merchants')
order by tablename, indexname;
```

**8. Funciones RPC y sus permisos de ejecución:**

```sql
select p.proname,
       pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer,
       p.proconfig as config
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('create_order_secure','merchant_update_order_status',
                    'driver_update_order_status','verify_order_payment',
                    'is_admin','handle_new_user');
```

**9. Datos operativos mínimos para la demo (conteos):**

```sql
select 'zones' as t, count(*) from public.zones
union all select 'merchants', count(*) from public.merchants
union all select 'products', count(*) from public.products
union all select 'profiles', count(*) from public.profiles
union all select 'drivers', count(*) from public.profiles where role = 'driver'
union all select 'orders', count(*) from public.orders;
```

---

# Registro de resolución

> Usa esta tabla para seguir el avance. Copia las filas que necesites o exporta el documento a issues.

| Fecha | ID hallazgo | Responsable | Estado | Evidencia (PR / migración / consulta) | Notas |
|---|---|---|---|---|---|
|  |  |  | ☐ Pendiente / 🟡 En curso / ✅ Resuelto |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |
|  |  |  |  |  |  |

## Orden sugerido de ejecución rápida

1. **Hoy:** Anexo D contra producción + guardar snapshot; commit de los cambios WIP del cliente que correspondan.
2. **Esta semana (Ola 0):** migración de sincronización (C1), políticas Storage (C2), publicación Realtime (C3), `seed.sql`.
3. **Pre-demo (Ola 1):** datos demo + guion + kit de entrevistas; practicar plan B.
4. **Post-entrevistas / pre-piloto (Ola 2):** C5 contacto, UX-C2 pagos, R1 idempotencia, R2 timeouts, R3/R4/R5 confiabilidad, R8 incidencias, liquidación, pin y navegación.
5. **Después del piloto (Ola 3):** C4 endurecimiento de pool, MP5 ubicación en vivo, MP8 Capacitor, S5 índices, R9 paginación, UX-P2 tests/CI, PWA y admin.

---

*Documento generado a partir de la auditoría estática del repositorio (2027-01-02). Las afirmaciones sobre el entorno remoto de Supabase deben confirmarse con el Anexo D.*
