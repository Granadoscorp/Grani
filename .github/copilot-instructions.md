# Instrucciones de trabajo para Grani

## Estado actual

- Grani es un monorepo npm con `apps/client-app`, `apps/merchant-panel`, `apps/driver-app` y `packages/shared`.
- Las aplicaciones usan React, Vite, TypeScript y CSS propio.
- `packages/shared` contiene exclusivamente tipos, esquemas y utilidades de negocio.
- `packages/ui` (`@grani/ui`) centraliza tokens CSS, componentes y recursos de marca, presets de Framer Motion y gestión de audio con Howler.
- La fuente de verdad de la identidad visual es [`docs/brand/identidad-de-marca.md`](../docs/brand/identidad-de-marca.md); logos y tokens compartidos pertenecen a `packages/ui`.
- Las aplicaciones web se conectan a Supabase (PostgreSQL, Auth y Realtime).
- El MVP usa CSS propio y CSS Modules cuando corresponda. Tailwind es una posibilidad futura, no agregues ni migres a Tailwind salvo que se solicite explícitamente.
- PWA y Capacitor también están planeados, pero no están configurados. No describas las apps actuales como instalables o empaquetadas para tiendas.

## Límites de cambios

- **Nunca edites archivos de `supabase/migrations/`**, bajo ninguna circunstancia.
- No cambies lógica de negocio, consultas, RPC, RLS ni tipos compartidos para una tarea limitada a interfaz o documentación.
- Mantén los cambios acotados al alcance solicitado y conserva los patrones existentes de cada aplicación.
- No dupliques logos ni tokens de marca dentro de las apps; reutiliza los recursos de `@grani/ui`.

## Calidad y comandos

Desde la raíz, usa `npm run build:all` y `npm run lint:all` para validar las tres aplicaciones. También existen comandos específicos `build:<app>` y `lint:<app>`.

Al modificar interfaz, conserva el comportamiento existente y revisa accesibilidad, adaptación a pantallas móviles, foco visible y contraste. No afirmes que una capacidad planeada ya está implementada.
