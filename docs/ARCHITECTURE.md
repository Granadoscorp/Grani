# Arquitectura de Grani

Este documento distingue lo que está implementado de las mejoras planeadas. La hoja de ruta no representa funcionalidad disponible hoy.

## Estado actual (implementado)

### Stack y estructura

- Monorepo con npm workspaces definidos en el `package.json` raíz y dependencias bloqueadas por `package-lock.json`.
- Frontend: React, Vite y TypeScript. Las tres aplicaciones usan CSS propio.
- `packages/shared`: tipos, esquemas Zod y utilidades de negocio compartidas; no contiene CSS ni componentes React.
- `packages/ui` (`@grani/ui`): tokens CSS, componente de logo, recursos de identidad, presets de animación con Framer Motion y gestión de sonidos con Howler.
- Backend: Supabase con PostgreSQL, Auth y Realtime.
- Cada aplicación tiene scripts propios de desarrollo, build y lint; también hay comandos equivalentes desde la raíz.

```text
apps/
  client-app/       Aplicación web para clientes
  merchant-panel/   Panel web para comercios
  driver-app/       Aplicación web para repartidores
packages/
  shared/           Tipos, esquemas y utilidades de negocio
  ui/               Tokens visuales, animación y sonidos compartidos
docs/
  brand/            Guía de identidad visual de Grani
supabase/
  migrations/       Esquema y lógica de base de datos versionados
docs/
  ARCHITECTURE.md
```

### Aplicaciones

- **Cliente:** autenticación, captura de teléfono, consulta de zonas/comercios y productos, carrito, checkout y consulta/seguimiento de pedidos.
- **Comercio:** acceso para comercios, tablero de pedidos y acciones de estado y verificación de pagos.
- **Repartidor:** acceso para repartidores, consulta de entregas y acciones de estado y verificación de pagos.

Las tres son aplicaciones web. No están empaquetadas como aplicaciones nativas.

Las animaciones respetan la preferencia de movimiento reducido del sistema. Los sonidos usan rutas `/sounds/<evento>.mp3` cuando el recurso está disponible y una síntesis Web Audio como fallback; los archivos de audio finales todavía no están incluidos.

La guía de identidad está en [`docs/brand/identidad-de-marca.md`](brand/identidad-de-marca.md). Los logos, tokens y el componente compartido `BrandLogo` viven en `packages/ui`; cada aplicación aplica una variante visual adecuada a su flujo.

### Datos y reglas actuales

- Los roles definidos incluyen `customer`, `merchant`, `driver` y `admin`.
- El esquema actual incluye zonas, perfiles, comercios, productos, pedidos, artículos de pedido, historial de estados y registros de auditoría.
- Las tablas principales tienen RLS habilitado.
- Las operaciones de pedido y sus transiciones usan funciones RPC, incluyendo `create_order_secure`, `merchant_update_order_status`, `driver_update_order_status` y `verify_order_payment`.
- Los estados definidos para los pedidos incluyen pendiente, aceptado, preparando, listo, recogido, en camino, entregado y cancelado.

Las migraciones existentes se conservan como fuente de verdad del esquema. No deben editarse como parte de cambios de interfaz o documentación.

## Hoja de ruta (planeado)

- **Tailwind CSS:** evaluar una migración futura desde CSS propio con un equipo de producto/desarrollo. El MVP se mantiene en CSS propio, con tokens compartidos en `@grani/ui`.
- **PWA:** agregar manifiesto, estrategia de instalación y comportamiento offline definido. Actualmente no hay manifiesto ni service worker de PWA.
- **Capacitor:** evaluar y configurar empaquetado Android/iOS para las aplicaciones que lo requieran. Actualmente no hay configuración ni proyectos nativos de Capacitor.
- **`apps/web-portal`:** evaluar una aplicación separada para landing, seguimiento público u otros flujos que no existen todavía.
- **Paginación:** incorporarla a las consultas de listas de pedidos y otros conjuntos que puedan crecer.
- **Índices:** medir las consultas reales y definir los índices necesarios mediante un proceso de cambios de base de datos autorizado. No se agregan en esta fase.
- **Mapas:** evaluar OpenStreetMap/Leaflet u otra solución cuando se defina el flujo de direcciones y seguimiento.
- **Pruebas automatizadas y CI:** establecer cobertura de los flujos críticos y validaciones automáticas para los workspaces.
