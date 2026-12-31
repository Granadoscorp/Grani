# Grani

Grani es una plataforma de domicilios para Arjona, Turbaco y Gambote/Sincerín. El monorepo contiene interfaces web separadas para clientes, comercios y repartidores, conectadas a Supabase.

## Estado del proyecto

Las tres interfaces son aplicaciones web desarrolladas con React, Vite y TypeScript. Actualmente usan CSS propio y comparten tokens, componentes y recursos de marca, animaciones y sonido desde `@grani/ui`. Tailwind, PWA y Capacitor están en la hoja de ruta y todavía no están configurados; consulta [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) para el estado y los planes técnicos.

La identidad visual y las reglas de aplicación por app están documentadas en la [guía de marca](docs/brand/identidad-de-marca.md). Los PNG optimizados y originales se mantienen en `packages/ui/assets/brand/`.

## Estructura

```text
apps/
  client-app/       Flujo web para clientes
  merchant-panel/   Panel web para comercios
  driver-app/       Interfaz web para repartidores
packages/
  shared/           Tipos, esquemas Zod y utilidades de negocio
  ui/               Tokens CSS, animaciones y sonidos compartidos
supabase/
  migrations/       Esquema y lógica de base de datos
docs/
  ARCHITECTURE.md   Estado actual y hoja de ruta
  brand/            Guía de identidad visual
```

## Requisitos

- Node.js `>=24.18.1`
- npm `>=11.16.0`
- Acceso a un proyecto Supabase configurado para la aplicación que se va a ejecutar

## Configuración local

Instala las dependencias desde la raíz:

```powershell
npm install
```

Copia el archivo de ejemplo de la aplicación que usarás a `.env.local` en esa misma carpeta y completa las variables con la configuración de tu proyecto Supabase. No compartas ni confirmes archivos `.env.local`.

```powershell
Copy-Item apps\client-app\.env.example apps\client-app\.env.local
Copy-Item apps\merchant-panel\.env.example apps\merchant-panel\.env.local
Copy-Item apps\driver-app\.env.example apps\driver-app\.env.local
```

Cada aplicación requiere:

| Variable | Descripción |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clave pública anon/publishable del proyecto |

Estas variables se incluyen en el frontend compilado; utiliza únicamente la clave pública. **Nunca uses `service_role` ni otros secretos en una variable `VITE_*`.**

## Comandos

Ejecuta cada comando desde la raíz del repositorio:

| Comando | Acción |
|---|---|
| `npm run dev` | Inicia la aplicación cliente |
| `npm run dev:client` | Inicia la aplicación cliente |
| `npm run dev:merchant` | Inicia el panel de comercios |
| `npm run dev:driver` | Inicia la aplicación de repartidores |
| `npm run build:client` | Compila la aplicación cliente |
| `npm run build:merchant` | Compila el panel de comercios |
| `npm run build:driver` | Compila la aplicación de repartidores |
| `npm run build:all` o `npm run build` | Compila las tres aplicaciones |
| `npm run lint:client` | Ejecuta ESLint para la aplicación cliente |
| `npm run lint:merchant` | Ejecuta ESLint para el panel de comercios |
| `npm run lint:driver` | Ejecuta ESLint para la aplicación de repartidores |
| `npm run lint:all` o `npm run lint` | Ejecuta ESLint para las tres aplicaciones |

Para desarrollar varias aplicaciones a la vez, abre un terminal por aplicación. El inicio local de Supabase, si se necesita, se administra con la configuración y las instrucciones vigentes de Supabase para este repositorio.

## Despliegue en Netlify

Publica cada app como un sitio de Netlify independiente conectado al mismo repositorio de GitHub. En la configuración de cada sitio, deja la raíz del repositorio como **Base directory** y selecciona su archivo de configuración:

| Sitio | Netlify config file | Variables de entorno |
|---|---|---|
| Cliente | `apps/client-app/netlify.toml` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Comercios | `apps/merchant-panel/netlify.toml` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Repartidores | `apps/driver-app/netlify.toml` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |

Cada archivo define el comando de build, su carpeta `dist` y el fallback de rutas de la SPA. Configura las variables en **Site configuration → Environment variables** para cada sitio; usa únicamente la clave pública de Supabase y nunca una `service_role`.
