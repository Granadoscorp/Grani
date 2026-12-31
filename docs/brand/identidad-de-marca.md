# Grani — Identidad de marca y guía de implementación

**Versión:** 1.1 — identidad escalable (sin encasillamiento geográfico)<br>
**Proyecto:** Plataforma de comercios, compras y domicilios<br>
**Lema principal:** **Compra · Pide · Recibe**

> Este documento define la dirección visual y de producto para refinar la plataforma Grani en Visual Studio Code con GitHub Copilot. Es una guía de diseño e implementación, no una especificación funcional cerrada. Antes de cambiar código existente, inspecciona el proyecto y conserva su arquitectura, RLS, RPCs y funcionalidades.

---

## 1. Esencia de marca

### Qué es Grani

Grani es una plataforma digital que conecta a las personas con comercios, productos y servicios cercanos. Permite descubrir establecimientos, comparar opciones y realizar pedidos para recibirlos a domicilio o mediante las modalidades de entrega que la plataforma habilite.

No debe percibirse únicamente como una aplicación de comida a domicilio. Su alcance contempla restaurantes, tiendas, droguerías, supermercados, papelerías, regalos y otras categorías comerciales, y está pensada para crecer desde Arjona hacia otros municipios sin cambiar de identidad.

### Promesa

**Compra · Pide · Recibe**

Tres verbos cortos, directos y escalables que describen el ciclo completo de valor de la plataforma.

### Personalidad

- **Cercana:** habla de forma clara, amable y cotidiana; evita tecnicismos innecesarios.
- **Confiable:** presenta precios, comercios, estados y condiciones con claridad.
- **Ágil:** facilita encontrar, comparar y pedir sin pasos superfluos.
- **Urbana y vibrante:** energía visual clara para clientes, con sobriedad funcional para comercios y repartidores.
- **Inclusiva:** sirve para distintas edades, comercios y categorías.

### Tono verbal

Frases breves, cálidas y directas:
- “¿Qué necesitas hoy?”
- “Encuentra tus comercios favoritos.”
- “Compra · Pide · Recibe.”
- “Explora comercios cerca de ti.”

Evitar promesas que la operación no pueda garantizar (ej. “entrega en 10 minutos” o “siempre el más barato”).

---

## 2. Concepto del logotipo

### Dirección elegida: G geolocalizada en movimiento (simplificada)

El símbolo combina:
1. **Ubicación:** silueta limpia inspirada en un pin o marcador geográfico.
2. **Movimiento:** curvas internas armoniosas y un único trazo dinámico integrado en naranja que forma el terminal de la **G** hacia el destino.

### Reglas de simplificación aplicadas
- Sin degradados obligatorios: funciona en colores sólidos planos (`#126B4A` y `#F45B2A`) para resistir impresión en stickers, bolsas, gorras y uniformes.
- Sin líneas finas sueltas a la izquierda que se empasten en tamaños pequeños (16×16 px o 48×48 px).
- El personaje/ilustración del repartidor queda como recurso opcional de redes sociales o campañas, nunca como parte fija del logo ni de la interfaz diaria.

### Archivos recibidos

- Los originales `Logo.png` y `Logo-horizontal.png` se conservan en `packages/ui/assets/brand/source/`.
- Las versiones optimizadas para interfaz son `packages/ui/assets/brand/grani-mark.png` y `packages/ui/assets/brand/grani-logo-horizontal.png`.
- Los archivos actuales son imágenes PNG con transparencia, no vectores. No se deben presentar como SVG ni modificar para simular una versión monocromática.

### Variantes vectoriales futuras

Cuando estén disponibles los archivos maestros, ubicarlos en `packages/ui/assets/brand/`:
1. `grani-icon-app.svg` — **G** simplificada dentro de contenedor redondeado para icono de app / Capacitor / favicon.
2. `grani-mark-mono.svg` — **G** monocromática a una tinta para uniformes, stickers, sellos y material comercial.

### Reglas de uso
- No estirar, inclinar ni deformar el logo.
- No añadir contornos, biseles o sombras decorativas.
- Mantener espacio libre equivalente, como mínimo, al ancho del trazo principal de la **G**.
- En tamaños menores a 32 px usar siempre el isotipo simplificado sin el lema.

---

## 3. Sistema de color

### Paleta principal

| Token | Color | HEX | Uso |
|---|---|---:|---|
| `--brand-green` | Verde Confianza | `#126B4A` | Marca, navegación, títulos, iconos y confianza |
| `--brand-orange` | Naranja Energía | `#F45B2A` | CTA principal, promociones y acentos de movimiento |
| `--brand-yellow` | Amarillo Acento | `#FFC928` | Etiquetas pequeñas (`-20%`, `Nuevo`), alertas puntuales (NO botones principales) |
| `--brand-cream` | Crema Cercanía | `#FFF8EF` | Fondos cálidos y superficies secundarias |

### Neutros y semánticos

| Token | HEX | Uso |
|---|---:|---|
| `--text-primary` | `#17211C` | Texto principal |
| `--text-secondary` | `#66736B` | Texto secundario |
| `--surface` | `#FFFFFF` | Tarjetas y superficies |
| `--surface-soft` | `#F7F8F5` | Fondos alternativos |
| `--border` | `#E5EAE6` | Bordes y divisores |
| `--success` | `#217A50` | Confirmaciones |
| `--warning` | `#B7791F` | Advertencias |
| `--danger` | `#C43D32` | Errores y acciones destructivas |

### Distintivo sutil por aplicación (mismo logo y tipografía)
- **`client-app`:** máximo impacto visual, fondo `#FFF8EF`, acento protagonista `#F45B2A` + `#126B4A`, sliders horizontales y categorías claras.
- **`merchant-panel`:** enfoque operativo y escaneable, base limpia `#FFFFFF` / `#F7F8F5`, acento `#126B4A` y badges de estado de alto contraste.
- **`driver-app`:** alto contraste para calle/exteriores, botones grandes (`min-height: 50px`) y distintivo `#17211C` + `#FFC928` sobre superficies legibles bajo el sol.

No usar texto blanco pequeño sobre amarillo.

---

## 4. Tipografía

- **Títulos, logo y precios (`--font-display`):** `Manrope` (600, 700, 800).
- **Cuerpo, formularios y botones (`--font-sans`):** `DM Sans` (400, 500, 600, 700).

| Elemento | Tamaño de referencia |
|---|---:|
| H1 de página | 32–40 px |
| H2 de sección | 24–28 px |
| H3 / título de tarjeta | 18–20 px |
| Texto principal | 16 px |
| Texto secundario | 14 px |
| Etiquetas / metadatos | 12–13 px |

---

## 5. Instrucciones para GitHub Copilot en VS Code

1. **No toques** `supabase/migrations/`, RLS, RPCs ni la lógica de consultas de Supabase.
2. Mantén `packages/shared` solo para tipos, esquemas Zod y utilidades de negocio; toda la identidad visual, tokens, animaciones (`framer-motion`) y sonido (`howler`) viven en `packages/ui`. Los recursos vectoriales mencionados en esta guía son variantes futuras; los logos disponibles hoy son PNG.
3. Respeta áreas seguras móviles para Capacitor (`env(safe-area-inset-top)`, `env(safe-area-inset-bottom)`), usa `min-height: 100dvh` en pantallas principales y áreas táctiles mínimas de `44px` (`50px` en acciones críticas de `driver-app`).
4. Usa el nuevo lema **Compra · Pide · Recibe** donde corresponda; no limites el mensaje de marca solo a Arjona.
5. Verifica siempre `npm run build:all` y `npm run lint:all` con 0 errores y 0 advertencias.