# Áridos San Antonio — catálogo, cotizaciones y ventas

Catálogo con búsqueda, carrito para cotizar o vender, edición manual de productos, marcas e historial. Tiene el **inventario real 2025** (823 productos). Los datos viven en **Supabase**: todos los equipos ven el mismo stock, ventas y cotizaciones, y los cambios aparecen en los demás equipos sin recargar.

## Cómo abrirlo
Doble clic en `index.html` (necesita internet). La primera vez en cada equipo pide la **clave de la empresa**; después queda guardada. Para salir en un equipo: Historial → **Salir en este equipo**.

## Instalar como app en el celular
Dirección: **https://aridos-san-antonio.netlify.app**
- **Android (Chrome):** abrir la dirección y tocar **Instalar app** arriba, o menú ⋮ → **Instalar aplicación** / **Agregar a la pantalla de inicio**.
- **iPhone (Safari):** abrir la dirección → botón Compartir → **Agregar a inicio**.
- **Computador (Chrome o Edge):** botón **Instalar app** del encabezado, o el ícono de instalar en la barra de direcciones.

Queda con su ícono, abre a pantalla completa y se actualiza sola: cada cambio publicado llega al abrirla.

## Configurar Supabase (una sola vez)
1. Supabase → **SQL Editor** → New query → pegar todo [`supabase/esquema.sql`](supabase/esquema.sql) → **Run**.
2. **Authentication → Users → Add user → Create new user**: correo `equipo@aridossanantonio.cl`, contraseña = la clave de la empresa, marcar **Auto Confirm User**.
3. **Authentication → Sign In / Providers**: apagar **Allow new users to sign up** (importante: si no, cualquiera podría crearse una cuenta).
4. Abrir la app e ingresar la clave. La primera vez sube sola el catálogo del Excel a la base.

## Respaldo
Historial → **Exportar a Excel** descarga productos (con stock actual), ventas, detalle de ventas y cotizaciones. Conviene hacerlo una vez al mes.

Si quieres probarlo con un servidor local, ejecuta esto en PowerShell desde esta carpeta y luego abre http://localhost:8080:

```powershell
powershell -ExecutionPolicy Bypass -File .claude\servidor.ps1
```

## Cómo se usa
1. **Buscar:** escribe parte del nombre, la medida, la marca o el código; no importan las tildes. `/` lleva al buscador y `Esc` lo borra. Se muestran 60 resultados y abajo está **Mostrar más**.
2. **Categorías:** una fila deslizable (son 34). Se mueve con las flechas de los lados, con el dedo, con la rueda del mouse o arrastrando.
3. **Agregar:** cada producto es una tarjeta con nombre, medida, marca, código y stock. **Agregar** suma una unidad (medio m³ en los áridos). Al tocar la tarjeta se abre la ficha.
4. **Carrito:** el botón de la esquina inferior izquierda (a la derecha Netlify muestra su aviso). Ahí se ajustan cantidades (se aceptan decimales) y se anota el cliente.
5. **Cotizar:** crea una cotización numerada (C-0001…) que se puede **imprimir o guardar como PDF**, **copiar para WhatsApp** o **registrar como venta**.
6. **Vender:** muestra un resumen, avisa si algo supera el stock y, al confirmar, lo descuenta. Justo después aparece **Deshacer**.
7. **Historial:** toca una venta o cotización para ver qué se vendió o cotizó (productos, cantidades, precios, total, cliente y fecha). Desde ese detalle se anula una venta (el stock vuelve), se carga al carrito o se abre la cotización para imprimirla o venderla.

## Marcas
Cada marca es un producto aparte, con su propio código, precio y stock (ej.: «Cemento · Melón» y «Cemento · Polpaico»).
- En la ficha de un producto, **Agregar otra marca** copia nombre, medida, categoría y unidad, y propone el siguiente código libre. Solo falta la marca, el precio y el stock.
- La ficha muestra las **otras marcas del mismo producto** con su precio y stock.
- El Excel no traía marcas: solo se pusieron las evidentes (Sika, Masisa, Acma, Makita, Bosch, Total, etc.). El resto se completa con **Editar**.

## Editar productos a mano
- **Editar:** ficha → **Editar**. Nombre, medida, marca, categoría, precio, unidad, stock, aviso de poco stock, otros nombres para buscarlo y referencia de mercado.
- **Cambiar el stock** cuenta como un conteo físico: las ventas anteriores no se vuelven a descontar.
- **Nuevo producto:** con el **+** del encabezado; el código se propone según la categoría.
- **Eliminar:** desde el formulario de edición; pide tocar dos veces.
- El código no se puede cambiar una vez creado, porque las ventas lo usan.

## Inventario
- `js/productos.js` se genera desde el Excel con `herramientas/importar-inventario.ps1` (ver el encabezado del script).
- **Precio:** se cargó la columna NETO tal cual, como precio final al cliente. Hay que revisarlo y corregirlo producto por producto.
- [`inventario-revisar.md`](inventario-revisar.md) lista lo que conviene revisar: productos sin precio, áridos que decían M2, repetidos y filas donde stock × precio no calza con el TOTAL del Excel.

## Comparación de precios
Cada producto puede tener una referencia de una tienda grande: tienda, producto, precio por nuestra unidad, fecha y enlace. Verde: somos más baratos; ámbar: somos más caros.

- **696 de 823 productos tienen referencia** (revisadas a mano el 15-12-2026): 411 de Sodimac, 155 de Easy y 130 de Construmart (tienda Llo-Lleo). Primero se buscó en Sodimac; lo que no estaba, en Easy y Construmart. Los áridos a granel no se venden en tiendas grandes.
- Los packs se dividen a precio por unidad (ej.: lijas de 25 pliegos).
- 43 quedan como «otro formato» (sin %) porque el tamaño, la unidad o el precio no calza; la ficha explica por qué. Ejemplo: los tornillos se venden en caja de 100 y no está claro si nuestro precio es por unidad o por caja.
- En algunas pinturas de otro color se usó el mismo producto en blanco o en otro tono (el precio es igual en toda la línea).
- **Ojo:** nuestros precios son el NETO del Excel (sin IVA) y los de las tiendas llevan IVA, así que hoy casi todo sale «más barato». La comparación será justa cuando se corrijan los precios.
- Se pueden cambiar o quitar con **Editar**. Lo que se edita a mano no se pisa.
- Para actualizar: editar `herramientas/referencias-sodimac.txt` o `herramientas/referencias-otras.txt` (una línea por producto: código | unidades del pack | precio tienda | n.º de artículo de Sodimac o enlace completo | nombre | nota opcional) y correr:

  ```powershell
  .\herramientas\generar-competencia.ps1 -Referencias herramientas\referencias-sodimac.txt,herramientas\referencias-otras.txt -Productos js\productos.js -Salida js\competencia.js
  ```

## Archivos
| Archivo | Qué es |
|---|---|
| `index.html` | La página |
| `css/estilos.css` | Diseño (claro y oscuro) |
| `js/app.js` | Catálogo, carrito, edición, marcas, cotización, venta e historial |
| `js/datos.js` | **Único lugar que sabe dónde se guardan los datos** (Supabase) |
| `supabase/esquema.sql` | Tablas, seguridad (RLS) y tiempo real de la base; se pega en el SQL Editor |
| `js/config.js` | Datos de la empresa para las cotizaciones (falta RUT, dirección y teléfono) e IVA |
| `js/productos.js` | Catálogo real (generado desde el Excel) |
| `js/competencia.js` | Referencias de Sodimac, Easy y Construmart (generado desde `herramientas/referencias-*.txt`) |
| `herramientas/` | Scripts para convertir el Excel en `js/productos.js` y las referencias en `js/competencia.js` |
| `inventario-revisar.md` | Puntos del Excel a revisar |

## Próximos pasos
1. Revisar precios y completar marcas.
2. Completar el RUT, la dirección y el teléfono en `js/config.js`.
3. Revisar las referencias «otro formato» (sobre todo tornillos) y actualizar precios de competencia cada cierto tiempo. Quedan 127 sin referencia, la mayoría fittings de plansa y repuestos que las tiendas grandes no venden.
4. Probar la instalación en un Android y un iPhone.
