# Proyecto: App de catálogo, stock y ventas para empresa familiar

## Contexto
Empresa familiar **Áridos San Antonio** (ferretería / áridos). El dueño del proyecto es Benji, estudiante de medicina, que lo arma para su familia. Habla español (Chile); responder en español, conciso y directo.

## Idea principal
Una página web (o PWA) que los trabajadores abran desde los computadores y celulares de la empresa, con:

1. **Catálogo de precios** con búsqueda rápida y disponibilidad (stock) al momento, para responder cuando un cliente pregunta por un producto específico.
2. **Registro de ingresos y ventas**, partiendo del catálogo exacto de la empresa, para llevar un conteo de stock correcto.
3. **Información de mercado por producto**: costo de compra y precios de la competencia, para decidir ventas que den margen.

## Decisiones tomadas en el chat
- Base de datos compartida en **Supabase** (recomendada sobre Firebase: tablas ordenadas, más natural para inventario y ventas; plan gratis alcanza para empezar).
- Los datos viven en Supabase, no en el dispositivo: una venta descuenta stock ahí y todos los equipos ven lo mismo (opcional: actualización en tiempo real sin recargar).
- **Sin roles ni permisos** (decidido 15-12-2026): todos los trabajadores son dueños y todos ven todo, incluidos costos y márgenes. No hay que ocultar nada en la UI ni hacer RLS por rol. Aún queda por decidir cómo proteger la app de personas ajenas a la empresa (por ejemplo, con una clave compartida).
- Precios de la competencia: ingreso manual con fecha (no hay forma confiable de automatizarlo). La app muestra margen contra costo propio y contra competencia.
- **Publicación (decidido 15-12-2026):** la meta es que todo se actualice solo y sea fácil de usar en todos los equipos. Plan:
  - repositorio **privado** en GitHub conectado a Netlify (o Cloudflare Pages), plan gratis; cada cambio que se sube se publica solo;
  - PWA instalable en los celulares (manifest + service worker), que se actualiza sola al haber versión nueva;
  - datos en Supabase con actualización en tiempo real (realtime), para que una venta se vea en los demás equipos sin recargar;
  - clave compartida de la empresa para impedir que personas ajenas modifiquen datos;
  - botón «Exportar a Excel» como respaldo periódico.
  - Benji debe crear las cuentas de GitHub, Netlify y Supabase. Dominio propio (.cl, ~$10.000 al año) es opcional.

## Etapas
1. Catálogo con búsqueda, precios y disponibilidad.
2. Registro de ingresos y ventas con conteo de stock.
3. Costos de compra, precios de competencia y margen por producto.

## Publicación (operativa desde 15-12-2026)
- Página: https://aridos-san-antonio.netlify.app (Netlify, sin build, publish directory `.`; la protección «Team/Private» de Netlify se quitó: la protección real es la clave).
- Código: repositorio privado https://github.com/Benji09910/Aridos-San-Antonio (rama `main`). **Cada `git push` a main se publica solo** en 1–2 min. Commits con autor `Benji <Benji09910@users.noreply.github.com>` (config local del repo).
- Supabase: proyecto `gkksinfbxurikjexyjzi`; `supabase/esquema.sql` ya corrido, usuario de la empresa creado (`equipo@aridossanantonio.cl`), registros nuevos desactivados (verificado: `disable_signup: true`, anon recibe 42501). La clave de la empresa la sabe la familia; no está en el repo.
- Probado en producción (15-12-2026): venta → stock baja, anulación → vuelve, tiempo real entre pestañas, cotización, conteo de stock, historial y datos de exportación. Las pruebas se borraron, pero las secuencias quedaron en 1: la primera venta real será V-0002 y la cotización C-0002 (se reinician con `alter sequence ventas_numero_seq restart; alter sequence cotizaciones_numero_seq restart;`).

- **App instalable (PWA, 15-12-2026):** `manifest.webmanifest` (standalone, azul `#1f4aa8`), íconos en `iconos/` generados con `herramientas/generar-iconos.ps1` (192, 512, maskable 512, apple-touch 180, favicon 32) más `iconos/favicon-v2.svg`, metas de iPhone en `index.html`.
  - `sw.js`: «primero la red» para archivos propios y CDN (jsDelivr, SheetJS); la caché (`aridos-v1`) solo se usa sin conexión. Supabase no pasa por el SW. Por eso no hay que subir versión del caché en cada cambio: cada publicación llega al abrir la app.
  - `app.js`: botón «Instalar app» (evento `beforeinstallprompt`, Android/computador); al volver a la app tras >30 s se recargan los datos (el tiempo real se corta en segundo plano) y tras >1 h se recarga la página si no hay diálogo abierto.
  - `netlify.toml` publica solo `index.html, sw.js, manifest.webmanifest, css, js, iconos` (copiados a `publico/`): CLAUDE.md, README, herramientas y SQL ya no quedan públicos (verificado: /CLAUDE.md → 404).
  - Verificado en localhost (SW activo, caché, manifest e íconos). En el navegador integrado de Claude el SW no se registra en el sitio publicado («unknown error when fetching the script», aunque sw.js responde 200); falta confirmar en un celular real.

## Pendiente
- Confirmar la instalación en un Android y un iPhone reales.
- Completar RUT, dirección y teléfono de la empresa en `js/config.js` (Benji lo dejó para el final).

## Estado actual (15-12-2026)
- HTML/CSS/JS sin build ni dependencias. Se abre con doble clic; servidor local opcional en `.claude/servidor.ps1` (puerto 8080). En este equipo no hay Python ni Node.
- **Catálogo real cargado** (15-12-2026): 823 productos desde «INVENTARIO AÑO 2025.xlsx» (columnas PRODUCTO, CARACTERISTICAS, STOCK, NETO, TOTAL; títulos de sección = categorías). Se genera `js/productos.js` con:
  - `herramientas/leer-xlsx.ps1`: descomprime el .xlsx y pasa la hoja a TSV (no hay Python ni Excel COM);
  - `herramientas/importar-inventario.ps1`: secciones → 34 categorías con prefijo de código (HM-001…), corrección de erratas y tildes, minúsculas con siglas, unidad deducida (m³, saco, plancha, tira, galón…), marca solo cuando es evidente, y reporte `inventario-revisar.md`.
  - Ojo: los scripts .ps1 deben guardarse en UTF-8 **con BOM** (PowerShell 5.1), y en PowerShell `$c` y `$C` son la misma variable.
  - **Precio = columna NETO tal cual, como precio final al cliente** (decisión de Benji: «después lo cambiamos»). NETO podría ser costo; hay que revisarlo.
  - Áridos decían «M2»; se cargaron como m³. Hay 4 productos sin precio y ~150 filas donde stock × NETO no calza con TOTAL (ver `inventario-revisar.md`).
  - `js/productos.js` solo se usa para llenar la BD la primera vez (ver Supabase más abajo).
- Producto: `{ codigo, nombre, detalle, marca, categoria, unidad, precio, stock, stock_minimo, alias?, competencia? }`. `detalle` = característica/medida. En carrito, cotizaciones y ventas se guarda el nombre completo (`descripcion(p)`: nombre + detalle + « · marca»).
- **Marcas:** cada marca es un producto aparte. La ficha muestra «Otras marcas de este producto» (mismo nombre y detalle) y «Agregar otra marca», que abre el editor con nombre, detalle, categoría y unidad copiados y el siguiente código libre de la categoría. El editor rechaza un producto con mismo nombre + detalle + marca que otro.
- **Historial:** cada venta o cotización se toca y abre su detalle (`#dlg-registro`): productos, cantidades, precios, neto/IVA/total, cliente, fecha y estado. Acciones dentro: anular venta, cargar al carrito, ver/imprimir/vender cotización.
- Interfaz:
  - productos como tarjetas (3 columnas en escritorio, 1 en celular) con nombre, detalle, etiqueta de marca, código y stock; «Sin precio» si precio = 0;
  - se pintan 60 tarjetas y un botón «Mostrar más» (rendimiento con 800+ productos);
  - categorías: una sola fila deslizable en todos los tamaños, con flechas, rueda y arrastre;
  - carrito: botón flotante en la esquina inferior IZQUIERDA (a la derecha Netlify inyecta su aviso «Powered by Netlify», iframe `nl-badge-frame`) que despliega un `<dialog class="esquina">`;
  - edición manual: ficha → Editar, «+» del encabezado para crear, y eliminar con doble toque.
- `js/datos.js` es la única capa de datos y usa **Supabase** (supabase-js v2 desde jsDelivr, sin build). Solo el carrito queda en localStorage de cada equipo.
  - Tablas (`supabase/esquema.sql`, se puede volver a correr): `productos`, `ventas` + `venta_items`, `cotizaciones` (items en jsonb). Números V-0001 / C-0001 con secuencias en la BD.
  - Vista `productos_con_stock` (security_invoker) calcula `stock_actual`. La venta se registra con la función `registrar_venta(p_items, p_cliente, p_cotizacion)` (encabezado + líneas en una transacción).
  - Trigger: `stock_fecha` la pone el servidor (`now()`) cuando el equipo manda una distinta; así el reloj de cada equipo no importa.
  - RLS: todo para `authenticated`, nada para `anon`. Acceso = una cuenta de la empresa (`CONFIG.supabase.correo`); la contraseña es la «clave de la empresa», se pide una vez por equipo (pantalla `#acceso`) y la sesión queda guardada.
  - Primera carga: si `productos` está vacía, `cargarProductos` sube `js/productos.js` + `js/competencia.js` (solo una vez). Cambios posteriores a esos archivos **no** se propagan solos a la BD.
  - Tiempo real: `Datos.alCambiar` escucha productos, ventas, venta_items y cotizaciones (publicación `supabase_realtime`) y la app recarga el catálogo (sin repintar el carrito si alguien escribe en él).
  - Historial: últimas 500 ventas y 500 cotizaciones. «Exportar a Excel» (pie del historial) baja todo con SheetJS (cdn.sheetjs.com, se carga al tocar el botón): hojas Productos, Ventas, Detalle ventas, Cotizaciones.
  - Las ventas, cotizaciones y ediciones que había en localStorage de cada equipo (pruebas) no se migraron.
- Stock: cada producto tiene `stock` base y `stock_fecha`. El stock actual = base − ventas no anuladas posteriores a `stock_fecha`. Editar el stock = nuevo conteo (base nueva, fecha ahora).
- `js/config.js`: nombre "Áridos San Antonio" (faltan RUT, dirección y teléfono), IVA 19 % y validez de 7 días.
- Campo `competencia` del producto: `{ tienda, nombre, precio, url, fecha, comparable, nota }`. El precio va por NUESTRA unidad (los packs se convierten a precio unitario). Con `comparable: false` no se calcula el %, y tampoco si nuestro precio es 0.
- **Referencias de competencia (15-12-2026):** 696 de 823 productos: Sodimac 411, Easy 155, Construmart 130 (Easy y Construmart solo para lo que no estaba en Sodimac). 43 «no comparables».
  - Fuentes revisadas a mano: `herramientas/referencias-sodimac.txt` y `herramientas/referencias-otras.txt`. Cada línea: `CODIGO|unidades_pack|precio_tienda|id_articulo_sodimac o URL completa|nombre|nota opcional`; la tienda sale de la URL y la nota obliga a «otro formato».
  - `herramientas/generar-competencia.ps1 -Referencias a.txt,b.txt …` genera `js/competencia.js` (`window.COMPETENCIA`); si un código se repite vale el último archivo. Marca «no comparable» si nuestro precio / el suyo es < 0,15 o > 2,5.
  - Las referencias se suben a la BD en la primera carga; después se editan en la app (o con un script de actualización que habría que escribir).
  - Nuestros precios son NETO (sin IVA) y los de las tiendas con IVA; por eso casi todo sale más barato (mediana ≈ 0,5×).
  - Tornillos: las tiendas venden por caja (24–300 un.) y no está claro si nuestro precio es por unidad; quedaron como «otro formato» con el precio de la caja.
  - Faltan 127, sobre todo fittings de plansa, curvas PVC/PPR, tapones de cobre y repuestos sin equivalente.
- Búsqueda de precios de competencia: sodimac.cl entrega los resultados en `__NEXT_DATA__` (props.pageProps.results) y se pueden leer con fetch desde una pestaña de sodimac.cl. Hay que descartar los resultados patrocinados (`isSponsored`). Con 5 búsquedas en paralelo, 817 productos tardan ~10 min. Para herramientas conviene buscar por código de modelo (ej. «total TD4506»). Desde esa pestaña no se puede enviar datos a localhost (lo bloquea el sitio): se leen por partes con javascript_tool. Easy.cl (Next.js): `fetch('/_next/data/<buildId>/search/<q>.json?search=<q>')` desde una pestaña de easy.cl, resultados en `pageProps.serverProductsResponse.productList` (descartar `sponsoredProductData`; `isMarketplace` = vendedor externo; URL = `https://www.easy.cl/` + `linkText`). Construmart (Magento): hay que elegir tienda (se usó Llo-Lleo); buscar con `fetch('/catalogsearch/result/?q=…')` y leer `.product-item` (precio en `[data-price-type="finalPrice"]`). Los áridos a granel (m³) no los venden las grandes tiendas.
- Diseño (15-12-2026, según el letrero de la empresa): azul rey `#1f4aa8` + amarillo ámbar `#f4a937`, sobrio y moderno. Emblema = versión simplificada del logo («A» amarilla con un cargador frontal), definido una sola vez como `<symbol id="emblema">` en `index.html` (colores por `--emb-a` y `--emb-b`) y repetido en `iconos/favicon-v2.svg` y `herramientas/generar-iconos.ps1`; si se cambia, cambiar los tres. Encabezado azul fijo con franja amarilla abajo, nombre en mayúsculas espaciadas con una línea y el lema «Patio de la construcción» (como el letrero). Botones principales y carrito en azul (en modo oscuro pasan a amarillo con texto oscuro); amarillo para foco, selección y producto en el carrito. Todo sale de variables en `:root` de `css/estilos.css` (`--empresa-azul`, `--empresa-amarillo`, `--primario`, `--acento`, `--acento-texto`, `--acento-fondo`, `--cabecera…`). Verde, naranjo y rojo quedan solo para stock y diferencias de precio. Se mantiene este estilo al agregar pantallas.

## Puntos de diseño para las etapas siguientes
- Acceso: la anon key de Supabase es pública. Sin algún tipo de acceso, cualquiera que tenga la URL podría leer y modificar los datos. La propuesta es una sola cuenta o clave de la empresa, ingresada una vez por equipo, con RLS que solo permita usuarios autenticados. No hay roles.
- Stock: tabla `movimientos` (ingreso / venta / ajuste) y descuento atómico con una función en la BD, no desde el navegador.
- Áridos: cantidades con decimales y unidad base por producto (m³, saco, kg…).
- Ventas en `ventas` + `venta_items`, guardando el precio del momento y permitiendo anular.
- Por definir con la familia: si ya emiten boletas con algún sistema (para evitar la doble digitación), si los precios van con IVA (hoy se asume que sí), y si el margen se calcula con el último costo o con el costo promedio.

## Sugerencia de arranque en Claude Code
- Stack simple: HTML/JS o React + Vite, cliente `@supabase/supabase-js`, desplegable como sitio estático.
- Tablas iniciales: `productos`, `ventas`, `ingresos`, `competencia_precios`.
- Si el catálogo aún no está, empezar con una versión solo-lectura con datos de ejemplo y luego conectar Supabase.
