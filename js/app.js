(() => {
  "use strict";

  const CONFIG = window.CONFIG;
  const $ = (sel, raiz = document) => raiz.querySelector(sel);
  const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

  const el = {
    busqueda: $("#busqueda"),
    limpiar: $("#limpiar"),
    categorias: $("#categorias"),
    flechaIzq: $(".chips__flecha--izq"),
    flechaDer: $(".chips__flecha--der"),
    soloStock: $("#solo-stock"),
    resumen: $("#resumen"),
    resultados: $("#resultados"),
    vacio: $("#vacio"),
    origen: $("#origen"),
    botonCarrito: $("#boton-carrito"),
    dlgCarrito: $("#dlg-carrito"),
    contCarrito: $("#dlg-carrito [data-carrito]"),
    dlgProducto: $("#dlg-producto"),
    dlgEditar: $("#dlg-editar"),
    dlgCotizacion: $("#dlg-cotizacion"),
    dlgVenta: $("#dlg-venta"),
    dlgHistorial: $("#dlg-historial"),
    dlgRegistro: $("#dlg-registro"),
    dlgInventario: $("#dlg-inventario"),
    documento: $("#documento"),
    ventaCuerpo: $("#venta-cuerpo"),
    historialLista: $("#historial-lista"),
    toast: $("#toast"),
  };

  const CLAVE_CARRITO = "catalogo.carrito";
  const UNIDADES = ["unidad", "saco", "m³", "kg", "barra", "plancha", "tira", "rollo", "galón", "litro", "tineta", "par", "bolsa", "metro", "caja"];
  const POR_PAGINA = 60;
  const TIENDAS = ["Sodimac", "Easy", "Construmart", "Imperial", "MTS", "Chilemat"];

  const estado = {
    productos: [],
    porCodigo: new Map(),
    categoria: "",
    texto: "",
    soloStock: false,
    carrito: cargarCarrito(),   // [{ codigo, cantidad }]
    cliente: "",
    cotizacionAbierta: null,
    ventaPendiente: null,
    filtroHistorial: "",
    mostrar: POR_PAGINA,        // cuántas tarjetas se pintan (botón «Mostrar más»)
    umbral: leerUmbral(),       // «poco stock» para productos sin mínimo propio
    vistaInventario: "reponer",
    categoriaInventario: "",
    vendido: null,              // Map codigo → cantidad vendida en los últimos días (Inventario)
  };

  // ---------- Formatos ----------

  const fmtPrecio = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
  const fmtCantidad = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 });
  const fmtFecha = new Intl.DateTimeFormat("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" });
  const fmtFechaHora = new Intl.DateTimeFormat("es-CL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const ordenNatural = new Intl.Collator("es", { numeric: true, sensitivity: "base" });

  const precio = (n) => fmtPrecio.format(n);
  const cantidad = (n) => fmtCantidad.format(n);

  const PLURALES = { "galón": "galones", "unidad": "unidades", "par": "pares" };
  function pluralizar(unidad, n) {
    if (n === 1 || !/^[a-záéíóúñ]{3,}$/i.test(unidad)) return unidad;
    if (PLURALES[unidad]) return PLURALES[unidad];
    return /[aeiou]$/i.test(unidad) ? unidad + "s" : unidad + "es";
  }
  const conUnidad = (n, unidad) => `${cantidad(n)} ${pluralizar(unidad, n)}`;

  // Acepta "5.490", "$5.490", "38,5", "0.5".
  function aNumero(texto) {
    const t = String(texto ?? "").replace(/[$\s]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
    return t === "" ? NaN : Number(t);
  }

  const hoyISO = () => new Date().toISOString().slice(0, 10);

  function escapar(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const icono = (id) => `<svg class="icono"><use href="#i-${id}"/></svg>`;

  // Nombre completo para carrito, cotizaciones y ventas: «Tubo cuadrado 20 x 20 x 2mm · Marca».
  const descripcion = (p) =>
    [p.nombre, p.detalle].filter(Boolean).join(" ") + (p.marca && !normalizar(p.nombre).includes(normalizar(p.marca)) ? ` · ${p.marca}` : "");

  // ---------- Búsqueda ----------

  const normalizarChar = (c) => {
    const n = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return n.length === 1 ? n : c.toLowerCase().charAt(0);
  };
  const normalizar = (s) => Array.from(String(s ?? ""), normalizarChar).join("");
  const palabrasDe = (texto) => normalizar(texto).replace(/["″”]/g, " ").split(/\s+/).filter(Boolean);

  function prepararProducto(p) {
    p._nombre = normalizar(p.nombre);
    p._detalle = normalizar([p.detalle, p.marca].join(" "));
    p._codigo = normalizar(p.codigo);
    p._texto = normalizar([p.nombre, p.detalle, p.marca, p.codigo, p.categoria, p.alias].join(" "));
    return p;
  }

  function puntaje(p, palabras) {
    let total = 0;
    for (const w of palabras) {
      if (!p._texto.includes(w)) return null;
      const i = p._nombre.indexOf(w);
      if (i === 0) total += 4;
      else if (i > 0 && /[\s(]/.test(p._nombre[i - 1])) total += 3;
      else if (i > 0) total += 2;
      else if (p._codigo.startsWith(w)) total += 3;
      else if (p._detalle.includes(w)) total += 2;
      else total += 1;
    }
    return total;
  }

  function resaltar(texto, palabras) {
    if (!palabras.length) return escapar(texto);
    const norm = normalizar(texto);
    const marca = new Array(texto.length).fill(false);
    for (const w of palabras) {
      for (let i = norm.indexOf(w); i !== -1; i = norm.indexOf(w, i + w.length)) {
        for (let k = i; k < i + w.length; k++) marca[k] = true;
      }
    }
    let html = "", abierto = false;
    for (let k = 0; k < texto.length; k++) {
      if (marca[k] !== abierto) { html += marca[k] ? "<mark>" : "</mark>"; abierto = marca[k]; }
      html += escapar(texto[k]);
    }
    return abierto ? html + "</mark>" : html;
  }

  // ---------- Stock y competencia ----------

  // «Poco stock»: el mínimo propio del producto o, si no tiene, el general
  // (CONFIG.pocoStock; cada equipo lo puede cambiar en Inventario).
  // (Se llama al crear `estado`, antes de esta línea: por eso la clave va escrita aquí.)
  function leerUmbral() {
    const guardado = localStorage.getItem("inventario.umbral");
    const n = guardado === null ? NaN : Number(guardado);
    return Number.isFinite(n) && n >= 0 ? n : (CONFIG.pocoStock ?? 5);
  }
  const minimoDe = (p) => (p.stock_minimo > 0 ? p.stock_minimo : estado.umbral);

  function disponibilidad(p) {
    if (p.stock < 0) return { clase: "sin", texto: `Sin stock (faltan ${conUnidad(-p.stock, p.unidad)})` };
    if (p.stock === 0) return { clase: "sin", texto: "Sin stock" };
    if (p.stock <= minimoDe(p)) return { clase: "poco", texto: `Quedan ${conUnidad(p.stock, p.unidad)}` };
    return { clase: "ok", texto: `${conUnidad(p.stock, p.unidad)} disponibles` };
  }

  function diferencia(p) {
    const c = p.competencia;
    if (!c || c.comparable === false || !c.precio || !p.precio) return null;
    const pct = Math.round(((p.precio - c.precio) / c.precio) * 100);
    const clase = pct < 0 ? "barato" : pct > 0 ? "caro" : "igual";
    const etiqueta = pct === 0 ? "mismo precio" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
    return { pct, clase, etiqueta };
  }

  // ---------- Categorías ----------

  function pintarCategorias() {
    const categorias = [...new Set(estado.productos.map((p) => p.categoria))].sort(ordenNatural.compare);
    if (estado.categoria && !categorias.includes(estado.categoria)) estado.categoria = "";
    const chip = (valor, texto) =>
      `<button type="button" class="chip" data-categoria="${escapar(valor)}" aria-pressed="${estado.categoria === valor}">${escapar(texto)}</button>`;
    el.categorias.innerHTML = chip("", "Todas") + categorias.map((c) => chip(c, c)).join("");
    actualizarFlechas();
  }

  // Flechas visibles solo cuando la fila se puede deslizar hacia ese lado.
  function actualizarFlechas() {
    const c = el.categorias;
    const desliza = c.scrollWidth > c.clientWidth + 1;
    el.flechaIzq.hidden = !desliza || c.scrollLeft <= 2;
    el.flechaDer.hidden = !desliza || c.scrollLeft + c.clientWidth >= c.scrollWidth - 2;
  }

  el.categorias.addEventListener("scroll", actualizarFlechas, { passive: true });
  window.addEventListener("resize", actualizarFlechas);

  for (const f of [el.flechaIzq, el.flechaDer]) {
    f.addEventListener("click", () => {
      el.categorias.scrollBy({ left: Number(f.dataset.mover) * el.categorias.clientWidth * 0.7, behavior: "smooth" });
    });
  }

  // Rueda del mouse en vertical → desliza la fila en horizontal.
  el.categorias.addEventListener("wheel", (e) => {
    const c = el.categorias;
    if (c.scrollWidth <= c.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    c.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  // Arrastrar con el mouse.
  (() => {
    let inicioX = 0, inicioScroll = 0, arrastrando = false, movido = false;
    el.categorias.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || el.categorias.scrollWidth <= el.categorias.clientWidth) return;
      arrastrando = true; movido = false;
      inicioX = e.clientX; inicioScroll = el.categorias.scrollLeft;
    });
    window.addEventListener("pointermove", (e) => {
      if (!arrastrando) return;
      const dx = e.clientX - inicioX;
      if (Math.abs(dx) > 4) movido = true;
      el.categorias.style.scrollBehavior = "auto";
      el.categorias.scrollLeft = inicioScroll - dx;
    });
    window.addEventListener("pointerup", () => { arrastrando = false; el.categorias.style.scrollBehavior = ""; });
    el.categorias.addEventListener("click", (e) => { if (movido) { e.stopPropagation(); movido = false; } }, true);
  })();

  el.categorias.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    estado.categoria = chip.dataset.categoria;
    for (const b of $$(".chip", el.categorias)) b.setAttribute("aria-pressed", String(b === chip));
    chip.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
    filtrar();
  });

  // ---------- Catálogo ----------

  const enCarrito = (codigo) => estado.carrito.find((i) => i.codigo === codigo);

  function tarjeta(p, palabras) {
    const d = disponibilidad(p);
    const dif = diferencia(p);
    const item = enCarrito(p.codigo);
    const c = p.competencia;
    let ref = "";
    if (c && c.comparable === false) ref = `<span class="ref">${escapar(c.tienda)} ${c.precio ? precio(c.precio) + " · " : ""}otro formato</span>`;
    else if (c) ref = `<span class="ref">${escapar(c.tienda)} ${precio(c.precio)}${dif ? ` <span class="dif dif--${dif.clase}">${dif.etiqueta}</span>` : ""}</span>`;

    const valor = p.precio > 0
      ? `<span class="precio">${precio(p.precio)} <span class="precio__unidad">/ ${escapar(p.unidad)}</span></span>`
      : `<span class="precio precio--sin">Sin precio</span>`;

    return `
      <li class="producto producto--${d.clase}" data-codigo="${escapar(p.codigo)}" data-en-carrito="${!!item}">
        <button type="button" class="producto__abrir" data-accion="abrir" aria-label="Ver ${escapar(descripcion(p))}">
          <span class="producto__nombre">${resaltar(p.nombre, palabras)}</span>
          ${p.detalle ? `<span class="producto__detalle">${resaltar(p.detalle, palabras)}</span>` : ""}
          <span class="producto__meta">
            ${p.marca ? `<span class="marca-tag">${resaltar(p.marca, palabras)}</span>` : ""}
            <span>${resaltar(p.codigo, palabras)} · ${escapar(p.categoria)}</span>
          </span>
          <span class="stock stock--${d.clase}">${escapar(d.texto)}</span>
        </button>
        <div class="producto__pie">
          <div class="producto__precio">
            ${valor}
            ${ref}
          </div>
          <button type="button" class="agregar" data-accion="agregar" data-en-carrito="${!!item}"
                  aria-label="${item ? `En el carrito: ${conUnidad(item.cantidad, p.unidad)}. Agregar más` : `Agregar ${escapar(descripcion(p))} al carrito`}">
            ${icono("mas")}${item ? conUnidad(item.cantidad, p.unidad) : "Agregar"}
          </button>
        </div>
      </li>`;
  }

  function pintarLista() {
    const palabras = palabrasDe(estado.texto);
    const lista = [];
    for (const p of estado.productos) {
      if (estado.categoria && p.categoria !== estado.categoria) continue;
      if (estado.soloStock && p.stock <= 0) continue;
      const s = puntaje(p, palabras);
      if (s !== null) lista.push({ p, s });
    }
    lista.sort((a, b) => b.s - a.s || ordenNatural.compare(a.p.nombre, b.p.nombre) || ordenNatural.compare(a.p.detalle || "", b.p.detalle || ""));

    // Con más de 800 productos se pintan de a POR_PAGINA para que el celular no se ponga lento.
    const n = lista.length, total = estado.productos.length;
    const visibles = lista.slice(0, estado.mostrar);
    const resto = n - visibles.length;
    el.resultados.innerHTML = visibles.map(({ p }) => tarjeta(p, palabras)).join("") +
      (resto > 0 ? `<li class="mas-resultados"><button type="button" class="boton boton--secundario" data-accion="mas-resultados">Mostrar ${Math.min(resto, POR_PAGINA)} más (quedan ${resto})</button></li>` : "");
    el.resumen.textContent = `${n === total ? n : `${n} de ${total}`} productos · precios con IVA`;
    el.vacio.hidden = n > 0;
    el.limpiar.hidden = !estado.texto;
  }

  // Al cambiar la búsqueda o el filtro se vuelve a la primera página.
  function filtrar() {
    estado.mostrar = POR_PAGINA;
    pintarLista();
  }

  el.resultados.addEventListener("click", (e) => {
    const b = e.target.closest("[data-accion]");
    if (!b) return;
    if (b.dataset.accion === "mas-resultados") {
      estado.mostrar += POR_PAGINA;
      return pintarLista();
    }
    const codigo = b.closest(".producto").dataset.codigo;
    if (b.dataset.accion === "abrir") return abrirProducto(codigo);
    agregar(codigo);
    const nuevo = $(`.producto[data-codigo="${CSS.escape(codigo)}"] .agregar`, el.resultados);
    nuevo?.classList.add("pulso");
    nuevo?.focus();
  });

  // ---------- Carrito ----------

  function cargarCarrito() {
    try { return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || []; }
    catch { return []; }
  }
  const guardarCarrito = () => localStorage.setItem(CLAVE_CARRITO, JSON.stringify(estado.carrito));

  const pasoDe = (unidad) => (unidad === "m³" ? 0.5 : 1);
  const redondear = (n) => Math.round(n * 1000) / 1000;

  function lineasCarrito() {
    return estado.carrito
      .map((i) => ({ ...i, p: estado.porCodigo.get(i.codigo) }))
      .filter((l) => l.p)
      .map((l) => ({ codigo: l.codigo, nombre: descripcion(l.p), unidad: l.p.unidad, precio: l.p.precio, cantidad: l.cantidad, stock: l.p.stock }));
  }

  function totales(items) {
    const total = items.reduce((s, i) => s + Math.round(i.precio * i.cantidad), 0);
    const neto = Math.round(total / (1 + CONFIG.iva));
    return { total, neto, iva: total - neto };
  }

  function agregar(codigo, cant) {
    const p = estado.porCodigo.get(codigo);
    if (!p) return;
    const item = enCarrito(codigo);
    const suma = cant ?? pasoDe(p.unidad);
    if (item) item.cantidad = redondear(item.cantidad + suma);
    else estado.carrito.push({ codigo, cantidad: suma });
    cambioCarrito();
    el.botonCarrito.classList.remove("pulso");
    void el.botonCarrito.offsetWidth;
    el.botonCarrito.classList.add("pulso");
  }

  function fijarCantidad(codigo, valor) {
    const item = enCarrito(codigo);
    if (!item) return;
    if (!(valor > 0)) return quitar(codigo);
    item.cantidad = redondear(valor);
    cambioCarrito();
  }

  function quitar(codigo) {
    estado.carrito = estado.carrito.filter((i) => i.codigo !== codigo);
    cambioCarrito();
  }

  function vaciarCarrito() {
    estado.carrito = [];
    estado.cliente = "";
    cambioCarrito();
  }

  function cambioCarrito() {
    guardarCarrito();
    pintarCarrito();
    pintarLista();
  }

  function pintarCarrito() {
    const lineas = lineasCarrito();
    const t = totales(lineas);
    const n = lineas.length;

    // Conserva el foco si se está escribiendo una cantidad.
    const activo = document.activeElement;
    const focoCodigo = activo?.dataset?.accion === "cantidad" ? activo.closest(".linea")?.dataset.codigo : null;

    const items = n === 0
      ? `<p class="carrito__vacio">El carrito está vacío.<br>Toca <strong>Agregar</strong> en un producto para sumarlo.</p>`
      : `<ul class="carrito__items">${lineas.map((l) => `
          <li class="linea" data-codigo="${escapar(l.codigo)}">
            <div>
              <p class="linea__nombre">${escapar(l.nombre)}</p>
              <p class="linea__unitario">${precio(l.precio)} / ${escapar(l.unidad)}</p>
            </div>
            <p class="linea__subtotal">${precio(Math.round(l.precio * l.cantidad))}</p>
            <div class="linea__controles">
              <div class="cantidad">
                <button type="button" data-accion="menos" aria-label="Quitar uno">${icono("menos")}</button>
                <input type="text" inputmode="decimal" value="${cantidad(l.cantidad)}" data-accion="cantidad" aria-label="Cantidad de ${escapar(l.nombre)}">
                <span class="cantidad__unidad">${escapar(l.unidad)}</span>
                <button type="button" data-accion="mas" aria-label="Agregar uno">${icono("mas")}</button>
              </div>
              <button type="button" class="boton-icono linea__quitar" data-accion="quitar" aria-label="Quitar ${escapar(l.nombre)}">${icono("cerrar")}</button>
            </div>
            ${l.cantidad > l.stock ? `<p class="linea__aviso">Stock registrado: ${l.stock > 0 ? conUnidad(l.stock, l.unidad) : "sin stock"}</p>` : ""}
          </li>`).join("")}</ul>`;

    el.contCarrito.innerHTML = `
      <div class="carrito__cabeza">
        <h2 class="carrito__titulo">Carrito ${n ? `<span class="carrito__cuenta">${n}</span>` : ""}</h2>
        ${n ? `<button type="button" class="boton boton--fantasma" data-accion="vaciar">Vaciar</button>` : ""}
        <button type="button" class="boton-icono" data-cerrar aria-label="Cerrar carrito">${icono("cerrar")}</button>
      </div>
      ${items}
      ${n ? `
      <div class="carrito__pie">
        <input class="campo" type="text" placeholder="Cliente (opcional)" value="${escapar(estado.cliente)}" data-accion="cliente" aria-label="Nombre del cliente">
        <dl class="totales">
          <dt>Neto</dt><dd>${precio(t.neto)}</dd>
          <dt>IVA ${Math.round(CONFIG.iva * 100)}%</dt><dd>${precio(t.iva)}</dd>
          <dt class="total">Total</dt><dd class="total">${precio(t.total)}</dd>
        </dl>
        <div class="carrito__acciones">
          <button type="button" class="boton boton--secundario" data-accion="cotizar">Cotizar</button>
          <button type="button" class="boton boton--primario" data-accion="vender">Vender</button>
        </div>
      </div>` : ""}`;

    if (focoCodigo) $(`.linea[data-codigo="${CSS.escape(focoCodigo)}"] [data-accion="cantidad"]`, el.contCarrito)?.focus();

    // Botón de la esquina
    const cuenta = $(".boton-carrito__cuenta", el.botonCarrito);
    const totalEl = $(".boton-carrito__total", el.botonCarrito);
    cuenta.hidden = n === 0;
    cuenta.textContent = n;
    totalEl.hidden = n === 0;
    totalEl.textContent = precio(t.total);
    el.botonCarrito.setAttribute("aria-label", n ? `Carrito: ${n} ${n === 1 ? "producto" : "productos"}, ${precio(t.total)}` : "Carrito vacío");
  }

  el.botonCarrito.addEventListener("click", () => {
    if (el.dlgCarrito.open) el.dlgCarrito.close();
    else abrir(el.dlgCarrito);
  });

  el.contCarrito.addEventListener("click", (e) => {
    const boton = e.target.closest("button[data-accion]");
    if (!boton) return;
    const codigo = boton.closest(".linea")?.dataset.codigo;
    const item = codigo && enCarrito(codigo);
    const p = codigo && estado.porCodigo.get(codigo);
    switch (boton.dataset.accion) {
      case "mas": agregar(codigo); break;
      case "menos": fijarCantidad(codigo, redondear(item.cantidad - pasoDe(p.unidad))); break;
      case "quitar": quitar(codigo); break;
      case "vaciar": vaciarCarrito(); break;
      case "cotizar": crearCotizacion(); break;
      case "vender": prepararVenta({ items: lineasCarrito(), cliente: estado.cliente, desdeCarrito: true }); break;
    }
  });

  el.contCarrito.addEventListener("input", (e) => {
    if (e.target.dataset.accion === "cliente") estado.cliente = e.target.value;
  });

  el.contCarrito.addEventListener("change", (e) => {
    if (e.target.dataset.accion === "cantidad") fijarCantidad(e.target.closest(".linea").dataset.codigo, aNumero(e.target.value));
  });

  el.contCarrito.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.dataset.accion === "cantidad") e.target.blur();
  });

  // ---------- Ficha de producto ----------

  function abrirProducto(codigo) {
    const p = estado.porCodigo.get(codigo);
    if (!p) return;
    const d = disponibilidad(p);
    const c = p.competencia;
    const dif = diferencia(p);
    const paso = pasoDe(p.unidad);
    // Mismo producto en otras marcas: mismo nombre y misma característica.
    const hermanas = estado.productos.filter((x) =>
      x.codigo !== p.codigo && x._nombre === p._nombre && normalizar(x.detalle) === normalizar(p.detalle));

    let comparativa;
    if (!c) {
      comparativa = `<p class="nota">Sin referencia en tiendas grandes. Puedes agregar una con <strong>Editar</strong>.</p>`;
    } else {
      let veredicto;
      if (c.comparable === false) veredicto = `<p class="comparativa__veredicto">No se puede comparar directamente: ${escapar(c.nota || "se vende en otro formato.")}</p>`;
      else if (!dif) veredicto = `<p class="comparativa__veredicto">Agrega nuestro precio para comparar.</p>`;
      else if (dif.pct < 0) veredicto = `<p class="comparativa__veredicto">Nuestro precio es <strong class="dif dif--barato">${Math.abs(dif.pct)}% más bajo</strong>.</p>`;
      else if (dif.pct > 0) veredicto = `<p class="comparativa__veredicto">Nuestro precio es <strong class="dif dif--caro">${dif.pct}% más alto</strong>.</p>`;
      else veredicto = `<p class="comparativa__veredicto">Mismo precio.</p>`;
      const nota = c.comparable !== false && c.nota ? ` · ${escapar(c.nota)}` : "";
      const fecha = c.fecha ? `Revisado el ${fmtFecha.format(new Date(c.fecha + "T12:00"))}` : "Sin fecha";
      comparativa = `
        <div class="comparativa">
          <span class="comparativa__tienda">${escapar(c.tienda)}</span>
          <span class="comparativa__precio">${precio(c.precio)}</span>
          ${c.nombre ? `<span class="comparativa__producto">${escapar(c.nombre)}</span>` : ""}
          ${veredicto}
          <p class="comparativa__fuente">${fecha}${nota}${c.url ? ` · <a href="${escapar(c.url)}" target="_blank" rel="noopener noreferrer">Ver en ${escapar(c.tienda)}</a>` : ""}</p>
        </div>`;
    }

    el.dlgProducto.innerHTML = `
      <div class="dialogo__cabeza">
        <div style="flex:1">
          <h2 id="producto-titulo" class="dialogo__titulo">${escapar(p.nombre)}</h2>
          ${p.detalle ? `<p class="producto__detalle">${escapar(p.detalle)}</p>` : ""}
          <p class="producto__meta">
            ${p.marca ? `<span class="marca-tag">${escapar(p.marca)}</span>` : ""}
            <span>${escapar(p.codigo)} · ${escapar(p.categoria)}</span>
          </p>
        </div>
        <button class="boton boton--fantasma" type="button" data-editar>${icono("editar")}Editar</button>
        <button class="boton-icono" type="button" data-cerrar aria-label="Cerrar">${icono("cerrar")}</button>
      </div>
      <div class="dialogo__cuerpo">
        ${p.precio > 0
          ? `<p class="detalle__precio">${precio(p.precio)} <span class="detalle__unidad">por ${escapar(p.unidad)}, IVA incluido</span></p>`
          : `<p class="detalle__precio precio--sin">Sin precio · agrégalo con Editar</p>`}
        <p class="stock stock--${d.clase}">${escapar(d.texto)}</p>
        <div class="bloque">
          <p class="bloque__titulo">Otras marcas de este producto</p>
          ${hermanas.length ? "" : `<p class="nota" style="margin-top:0">No hay otras marcas registradas.</p>`}
          <ul class="items-registro">${hermanas.map((h) => `
            <li><button type="button" class="registro__abrir" data-hermana="${escapar(h.codigo)}" style="grid-template-columns:minmax(0,1fr) auto">
              <span class="items-registro__nombre">${escapar(h.marca || "Sin marca")}${h.detalle !== p.detalle && h.detalle ? ` · ${escapar(h.detalle)}` : ""}</span>
              <span class="items-registro__total">${h.precio > 0 ? precio(h.precio) : "Sin precio"}</span>
              <span class="items-registro__calculo">${escapar(h.codigo)} · ${escapar(disponibilidad(h).texto)}</span>
            </button></li>`).join("")}
          </ul>
          <button type="button" class="boton boton--fantasma" data-otra-marca style="margin:6px 0 0 -12px">${icono("mas")}Agregar otra marca</button>
        </div>
        <div class="bloque">
          <p class="bloque__titulo">Referencia de mercado</p>
          ${comparativa}
        </div>
      </div>
      <div class="dialogo__pie">
        <div class="agregar-detalle">
          <div class="cantidad">
            <button type="button" data-paso="-1" aria-label="Menos">${icono("menos")}</button>
            <input type="text" inputmode="decimal" value="${cantidad(paso)}" aria-label="Cantidad">
            <span class="cantidad__unidad">${escapar(p.unidad)}</span>
            <button type="button" data-paso="1" aria-label="Más">${icono("mas")}</button>
          </div>
          <button type="button" class="boton boton--primario" data-agregar>Agregar al carrito</button>
        </div>
      </div>`;

    const input = $("input", el.dlgProducto);
    el.dlgProducto.onclick = (e) => {
      const b = e.target.closest("[data-paso], [data-agregar], [data-editar], [data-otra-marca], [data-hermana]");
      if (!b) return;
      if (b.dataset.editar !== undefined) { el.dlgProducto.close(); return abrirEditor(p.codigo); }
      if (b.dataset.otraMarca !== undefined) { el.dlgProducto.close(); return abrirEditor(null, p); }
      if (b.dataset.hermana) return abrirProducto(b.dataset.hermana);
      const actual = aNumero(input.value) || 0;
      if (b.dataset.paso) {
        input.value = cantidad(Math.max(paso, redondear(actual + Number(b.dataset.paso) * paso)));
      } else if (actual > 0) {
        agregar(p.codigo, redondear(actual));
        el.dlgProducto.close();
        mostrarToast(`${descripcion(p)} agregado al carrito`);
      }
    };
    abrir(el.dlgProducto);
  }

  // ---------- Editar / crear producto ----------

  // Siguiente código libre de la categoría: si usa «TF-013», propone «TF-014».
  function sugerirCodigo(categoria) {
    let prefijo = "", max = 0;
    for (const x of estado.productos) {
      if (x.categoria !== categoria) continue;
      const m = /^([A-Z]+)-(\d+)$/.exec(x.codigo);
      if (!m) continue;
      prefijo = prefijo || m[1];
      if (m[1] === prefijo) max = Math.max(max, Number(m[2]));
    }
    if (!prefijo) return "";
    let n = max + 1;
    while (estado.porCodigo.has(`${prefijo}-${String(n).padStart(3, "0")}`)) n++;
    return `${prefijo}-${String(n).padStart(3, "0")}`;
  }

  // codigo: producto a editar. base: al crear «otra marca», producto del que se copian los datos.
  function abrirEditor(codigo = null, base = null) {
    const p = codigo ? estado.porCodigo.get(codigo) : null;
    const nuevo = !p;
    const c = p?.competencia || {};
    const inicial = p || (base ? { nombre: base.nombre, detalle: base.detalle, categoria: base.categoria, unidad: base.unidad, codigo: sugerirCodigo(base.categoria) } : null);
    const categorias = [...new Set(estado.productos.map((x) => x.categoria))].sort(ordenNatural.compare);
    const marcas = [...new Set(estado.productos.map((x) => x.marca).filter(Boolean))].sort(ordenNatural.compare);
    const opciones = (lista) => lista.map((v) => `<option value="${escapar(v)}"></option>`).join("");
    const valor = (v) => (v === undefined || v === null ? "" : escapar(v));
    const titulo = p ? "Editar producto" : base ? "Otra marca" : "Nuevo producto";

    el.dlgEditar.innerHTML = `
      <form class="formulario-dialogo" novalidate style="display:contents">
        <div class="dialogo__cabeza">
          <h2 id="editar-titulo" class="dialogo__titulo">${titulo}</h2>
          <button class="boton-icono" type="button" data-cerrar aria-label="Cerrar">${icono("cerrar")}</button>
        </div>
        <div class="dialogo__cuerpo">
          <div class="formulario">
            ${base ? `<p class="nota" style="margin-top:0">Se copian nombre, característica, categoría y unidad de <strong>${escapar(descripcion(base))}</strong>. Completa la marca, el precio y el stock.</p>` : ""}
            <label class="grupo"><span>Nombre</span>
              <input class="campo" name="nombre" required value="${valor(inicial?.nombre)}" autocomplete="off" placeholder="Ej: Tubo cuadrado"></label>
            <div class="formulario__fila">
              <label class="grupo"><span>Característica o medida <small>(opcional)</small></span>
                <input class="campo" name="detalle" value="${valor(inicial?.detalle)}" autocomplete="off" placeholder="Ej: 20 x 20 x 2mm"></label>
              <label class="grupo"><span>Marca <small>(opcional)</small></span>
                <input class="campo" name="marca" list="lista-marcas" value="${valor(p?.marca)}" autocomplete="off" placeholder="Ej: Polpaico"></label>
            </div>
            <div class="formulario__fila">
              <label class="grupo"><span>Código</span>
                <input class="campo" name="codigo" required value="${valor(inicial?.codigo)}" ${nuevo ? "" : "readonly"} autocomplete="off" autocapitalize="characters">
                ${nuevo ? "<small>Se propone el siguiente libre de la categoría.</small>" : "<small>El código no se cambia, porque las ventas lo usan.</small>"}</label>
              <label class="grupo"><span>Categoría</span>
                <input class="campo" name="categoria" required list="lista-categorias" value="${valor(inicial?.categoria)}" autocomplete="off"></label>
            </div>
            <div class="formulario__fila">
              <label class="grupo"><span>Precio de venta (con IVA)</span>
                <input class="campo" name="precio" required inputmode="numeric" value="${valor(p?.precio)}" placeholder="Ej: 5490" autocomplete="off"></label>
              <label class="grupo"><span>Unidad de venta</span>
                <input class="campo" name="unidad" required list="lista-unidades" value="${valor(inicial?.unidad ?? "unidad")}" autocomplete="off"></label>
            </div>
            <div class="formulario__fila">
              <label class="grupo"><span>Stock actual</span>
                <input class="campo" name="stock" required inputmode="decimal" value="${p ? cantidad(p.stock) : ""}" autocomplete="off">
                <small>Si lo cambias, cuenta como un conteo nuevo.</small></label>
              <label class="grupo"><span>Avisar “poco stock” desde</span>
                <input class="campo" name="stock_minimo" inputmode="decimal" value="${p ? cantidad(p.stock_minimo ?? 0) : ""}" autocomplete="off"></label>
            </div>
            <label class="grupo"><span>Otros nombres para buscarlo <small>(opcional)</small></span>
              <input class="campo" name="alias" value="${valor(p?.alias)}" placeholder="Ej: pegamento cerámica" autocomplete="off"></label>

            <fieldset>
              <legend class="bloque__titulo">Referencia de mercado (opcional)</legend>
              <div class="formulario__fila">
                <label class="grupo"><span>Tienda</span>
                  <input class="campo" name="c_tienda" list="lista-tiendas" value="${valor(c.tienda)}" autocomplete="off"></label>
                <label class="grupo"><span>Precio por ${escapar(p?.unidad ?? "unidad")}</span>
                  <input class="campo" name="c_precio" inputmode="numeric" value="${valor(c.precio)}" autocomplete="off"></label>
              </div>
              <label class="grupo"><span>Producto con que se compara</span>
                <input class="campo" name="c_nombre" value="${valor(c.nombre)}" autocomplete="off"></label>
              <label class="grupo"><span>Enlace</span>
                <input class="campo" name="c_url" type="url" value="${valor(c.url)}" placeholder="https://" autocomplete="off"></label>
              <label class="grupo"><span>Nota <small>(ej.: pack de 5 a $2.450)</small></span>
                <input class="campo" name="c_nota" value="${valor(c.nota)}" autocomplete="off"></label>
              <label class="casilla casilla--form">
                <input type="checkbox" name="c_otro" ${c.comparable === false ? "checked" : ""}>
                <span>Se vende en otro formato; no calcular la diferencia</span>
              </label>
            </fieldset>
            <p class="error-form" role="alert" hidden></p>
          </div>
        </div>
        <div class="dialogo__pie">
          ${nuevo ? "" : `<button type="button" class="boton boton--fantasma boton--peligro izq" data-eliminar>Eliminar</button>`}
          <button type="button" class="boton boton--secundario" data-cerrar>Cancelar</button>
          <button type="submit" class="boton boton--primario">${nuevo ? "Crear producto" : "Guardar cambios"}</button>
        </div>
      </form>
      <datalist id="lista-categorias">${opciones(categorias)}</datalist>
      <datalist id="lista-marcas">${opciones(marcas)}</datalist>
      <datalist id="lista-unidades">${opciones(UNIDADES)}</datalist>
      <datalist id="lista-tiendas">${opciones(TIENDAS)}</datalist>`;

    const form = $("form", el.dlgEditar);
    const error = $(".error-form", el.dlgEditar);
    const fallar = (msg, campo) => {
      error.textContent = msg;
      error.hidden = false;
      if (campo) form.elements[campo].focus();
    };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      error.hidden = true;
      const f = Object.fromEntries(new FormData(form));
      const texto = (k) => String(f[k] ?? "").trim();

      const datos = {
        codigo: texto("codigo").toUpperCase(),
        nombre: texto("nombre"),
        detalle: texto("detalle"),
        marca: texto("marca"),
        categoria: texto("categoria"),
        unidad: texto("unidad"),
        precio: Math.round(aNumero(f.precio)),
        stock: aNumero(f.stock),
        stock_minimo: texto("stock_minimo") ? aNumero(f.stock_minimo) : 0,
        alias: texto("alias"),
      };

      if (!datos.nombre) return fallar("Falta el nombre.", "nombre");
      if (!datos.codigo) return fallar("Falta el código.", "codigo");
      if (!datos.categoria) return fallar("Falta la categoría.", "categoria");
      if (!(datos.precio >= 0)) return fallar("El precio debe ser un número, por ejemplo 5490.", "precio");
      if (!datos.unidad) return fallar("Falta la unidad de venta.", "unidad");
      if (Number.isNaN(datos.stock)) return fallar("El stock debe ser un número, por ejemplo 12 o 4,5.", "stock");
      if (Number.isNaN(datos.stock_minimo) || datos.stock_minimo < 0) return fallar("El aviso de poco stock debe ser un número.", "stock_minimo");
      const clave = (x) => [x.nombre, x.detalle, x.marca].map(normalizar).join("|");
      const igual = estado.productos.find((x) => x.codigo !== datos.codigo && clave(x) === clave(datos));
      if (igual && (nuevo || clave(p) !== clave(datos))) return fallar(`Ya existe ${descripcion(igual)} (${igual.codigo}). Si es otra marca, escribe la marca.`, "marca");

      // Referencia de competencia: se guarda si tiene tienda y precio.
      const cTienda = texto("c_tienda");
      const cPrecio = texto("c_precio") ? Math.round(aNumero(f.c_precio)) : NaN;
      if (cTienda || texto("c_precio")) {
        if (!cTienda) return fallar("Indica la tienda de la referencia, o borra el precio.", "c_tienda");
        if (!(cPrecio > 0)) return fallar("El precio de la referencia debe ser un número.", "c_precio");
        const referencia = {
          tienda: cTienda,
          nombre: texto("c_nombre"),
          precio: cPrecio,
          url: texto("c_url"),
          nota: texto("c_nota"),
          comparable: !f.c_otro,
        };
        const cambio = ["tienda", "nombre", "precio", "url", "nota", "comparable"].some((k) => (c[k] ?? (k === "comparable" ? true : "")) !== referencia[k]);
        referencia.fecha = cambio || !c.fecha ? hoyISO() : c.fecha;
        datos.competencia = referencia;
      } else {
        datos.competencia = null;
      }

      try {
        await window.Datos.guardarProducto(datos, { nuevo });
      } catch (err) {
        return fallar(err.message, nuevo ? "codigo" : null);
      }
      el.dlgEditar.close();
      await recargarProductos();
      pintarCategorias();
      mostrarToast(nuevo ? `Producto ${datos.codigo} creado` : "Cambios guardados");
      abrirProducto(datos.codigo);
    });

    el.dlgEditar.onclick = async (e) => {
      const b = e.target.closest("[data-eliminar]");
      if (!b) return;
      if (!confirmarConSegundoToque(b, "¿Eliminar? Toca de nuevo")) return;
      await window.Datos.eliminarProducto(p.codigo);
      estado.carrito = estado.carrito.filter((i) => i.codigo !== p.codigo);
      guardarCarrito();
      el.dlgEditar.close();
      await recargarProductos();
      pintarCategorias();
      mostrarToast(`${p.nombre} eliminado`);
    };

    // Producto nuevo: el código se propone según la categoría, salvo que se haya escrito a mano.
    if (nuevo) {
      let codigoAuto = form.elements.codigo.value;
      form.elements.categoria.addEventListener("change", () => {
        if (form.elements.codigo.value && form.elements.codigo.value !== codigoAuto) return;
        codigoAuto = sugerirCodigo(form.elements.categoria.value.trim());
        form.elements.codigo.value = codigoAuto;
      });
    }

    abrir(el.dlgEditar);
    form.elements[base ? "marca" : nuevo ? "nombre" : "precio"].focus();
  }

  $("#nuevo-producto").addEventListener("click", () => abrirEditor());

  // ---------- Cotización ----------

  let creandoCotizacion = false;
  async function crearCotizacion() {
    const items = lineasCarrito();
    if (!items.length || creandoCotizacion) return;
    creandoCotizacion = true;   // evita cotizaciones duplicadas por doble toque
    try {
      const c = await window.Datos.guardarCotizacion({ items, cliente: estado.cliente });
      mostrarCotizacion(c);
    } finally {
      creandoCotizacion = false;
    }
  }

  const LOGO_DOC = `<svg aria-hidden="true"><use href="#emblema"/></svg>`;

  function mostrarCotizacion(c) {
    estado.cotizacionAbierta = c;
    const e = CONFIG.empresa;
    const fecha = new Date(c.fecha);
    const vence = new Date(fecha.getTime() + CONFIG.validezCotizacionDias * 86400000);
    const t = totales(c.items);
    const datosEmpresa = [e.rut && `RUT ${e.rut}`, e.direccion, e.telefono, e.correo].filter(Boolean).map(escapar).join(" · ");

    el.documento.innerHTML = `
      <div class="doc__cabeza">
        <div class="doc__marca">
          ${LOGO_DOC}
          <div>
            <p class="doc__empresa">${escapar(e.nombre)}</p>
            <p class="doc__lema">Patio de la construcción</p>
            ${datosEmpresa ? `<p class="doc__datos">${datosEmpresa}</p>` : ""}
          </div>
        </div>
        <div class="doc__tipo">
          <strong>Cotización</strong>
          <span class="doc__numero">N° ${escapar(c.numero)}</span>
        </div>
      </div>
      <dl class="doc__info">
        <dt>Fecha</dt><dd>${fmtFecha.format(fecha)}</dd>
        <dt>Válida hasta</dt><dd>${fmtFecha.format(vence)}</dd>
        ${c.cliente ? `<dt>Cliente</dt><dd>${escapar(c.cliente)}</dd>` : ""}
      </dl>
      <table class="doc__tabla">
        <thead><tr><th>Producto</th><th class="der col-ancha">Cantidad</th><th class="der col-ancha">Precio unit.</th><th class="der">Total</th></tr></thead>
        <tbody>${c.items.map((i) => `
          <tr>
            <td>${escapar(i.nombre)}<span class="doc__sub">${conUnidad(i.cantidad, i.unidad)} × ${precio(i.precio)}</span></td>
            <td class="der col-ancha">${conUnidad(i.cantidad, i.unidad)}</td>
            <td class="der col-ancha">${precio(i.precio)}</td>
            <td class="der">${precio(Math.round(i.precio * i.cantidad))}</td>
          </tr>`).join("")}
        </tbody>
      </table>
      <dl class="doc__totales">
        <dt>Neto</dt><dd>${precio(t.neto)}</dd>
        <dt>IVA ${Math.round(CONFIG.iva * 100)}%</dt><dd>${precio(t.iva)}</dd>
        <dt class="total">Total</dt><dd class="total">${precio(t.total)}</dd>
      </dl>
      <p class="doc__nota">Precios en pesos chilenos, IVA incluido. Sujeto a disponibilidad de stock.</p>`;
    abrir(el.dlgCotizacion);
  }

  function textoCotizacion(c) {
    const vence = new Date(new Date(c.fecha).getTime() + CONFIG.validezCotizacionDias * 86400000);
    const lineas = c.items.map((i) =>
      `• ${i.nombre}: ${conUnidad(i.cantidad, i.unidad)} × ${precio(i.precio)} = ${precio(Math.round(i.precio * i.cantidad))}`);
    return [
      `*Cotización N° ${c.numero}* — ${CONFIG.empresa.nombre}`,
      `Fecha: ${fmtFecha.format(new Date(c.fecha))} · Válida hasta: ${fmtFecha.format(vence)}`,
      c.cliente ? `Cliente: ${c.cliente}` : null,
      "",
      ...lineas,
      "",
      `*Total: ${precio(totales(c.items).total)}* (IVA incluido)`,
    ].filter((x) => x !== null).join("\n");
  }

  $("#cot-imprimir").addEventListener("click", () => window.print());

  $("#cot-copiar").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(textoCotizacion(estado.cotizacionAbierta));
      mostrarToast("Cotización copiada. Pégala en WhatsApp o en un correo.");
    } catch {
      mostrarToast("No se pudo copiar. Usa «Imprimir o PDF».");
    }
  });

  $("#cot-vender").addEventListener("click", () => {
    const c = estado.cotizacionAbierta;
    const items = c.items.map((i) => ({ ...i, stock: estado.porCodigo.get(i.codigo)?.stock ?? 0 }));
    el.dlgCotizacion.close();
    prepararVenta({ items, cliente: c.cliente, cotizacion: c.numero, desdeCarrito: mismoQueCarrito(c.items) });
  });

  function mismoQueCarrito(items) {
    if (items.length !== estado.carrito.length) return false;
    return items.every((i) => enCarrito(i.codigo)?.cantidad === i.cantidad);
  }

  // ---------- Venta ----------

  function prepararVenta(venta) {
    if (!venta.items.length) return;
    estado.ventaPendiente = venta;
    const t = totales(venta.items);
    const excedidos = venta.items.filter((i) => i.cantidad > i.stock);

    el.ventaCuerpo.innerHTML = `
      <ul class="resumen-venta">${venta.items.map((i) => `
        <li><span>${escapar(i.nombre)} <span class="linea__unitario">× ${conUnidad(i.cantidad, i.unidad)}</span></span>
            <span class="num">${precio(Math.round(i.precio * i.cantidad))}</span></li>`).join("")}
      </ul>
      <div class="resumen-venta__total"><span>Total</span><span class="num">${precio(t.total)}</span></div>
      ${excedidos.length ? `<p class="aviso">Superan el stock registrado: ${excedidos.map((i) => `${escapar(i.nombre)} (hay ${i.stock > 0 ? conUnidad(i.stock, i.unidad) : "0"})`).join(", ")}. Si confirmas, el stock quedará negativo hasta que se corrija.</p>` : ""}
      <p class="nota">${venta.cliente ? `Cliente: ${escapar(venta.cliente)}. ` : ""}${venta.cotizacion ? `Desde la cotización ${escapar(venta.cotizacion)}. ` : ""}Se descontará del stock.</p>`;
    abrir(el.dlgVenta);
  }

  $("#venta-confirmar").addEventListener("click", async (e) => {
    const v = estado.ventaPendiente;
    const boton = e.currentTarget;
    if (!v || boton.disabled) return;
    boton.disabled = true;   // evita registrar la venta dos veces por doble toque
    let venta;
    try {
      venta = await window.Datos.registrarVenta(v);
    } finally {
      boton.disabled = false;
    }
    estado.ventaPendiente = null;
    el.dlgVenta.close();
    if (el.dlgCarrito.open) el.dlgCarrito.close();
    if (v.desdeCarrito) { estado.carrito = []; estado.cliente = ""; guardarCarrito(); }
    await recargarProductos();
    mostrarToast(`Venta ${venta.numero} registrada · ${precio(venta.total)}`, "Deshacer", async () => {
      await window.Datos.anularVenta(venta.numero);
      await recargarProductos();
      mostrarToast(`Venta ${venta.numero} anulada`);
    });
  });

  // ---------- Historial ----------

  async function pintarHistorial() {
    const todo = await window.Datos.historial();
    const lista = estado.filtroHistorial ? todo.filter((x) => x.tipo === estado.filtroHistorial) : todo;
    if (!lista.length) {
      const que = estado.filtroHistorial === "venta" ? "ventas" : estado.filtroHistorial === "cotizacion" ? "cotizaciones" : "ventas ni cotizaciones";
      el.historialLista.innerHTML = `<li style="display:block;border:0"><p class="carrito__vacio">Aún no hay ${que}.</p></li>`;
      return;
    }
    el.historialLista.innerHTML = lista.map((x) => {
      const esVenta = x.tipo === "venta";
      const n = x.items.length;
      return `
        <li class="${x.anulada ? "anulada" : ""}">
          <button type="button" class="registro__abrir" data-registro="${escapar(x.tipo)}" data-numero="${escapar(x.numero)}"
                  aria-label="Ver ${esVenta ? "venta" : "cotización"} ${escapar(x.numero)}">
            <span class="registro__titulo"><span class="registro__tipo">${esVenta ? "Venta" : "Cotización"}</span>${escapar(x.numero)}${x.anulada ? " · anulada" : ""}</span>
            <span class="registro__total">${precio(x.total)}</span>
            <span class="registro__flecha">${icono("der")}</span>
            <span class="registro__meta">${fmtFechaHora.format(new Date(x.fecha))} · ${n} ${n === 1 ? "producto" : "productos"}${x.cliente ? ` · ${escapar(x.cliente)}` : ""}</span>
          </button>
        </li>`;
    }).join("");
  }

  $("#abrir-historial").addEventListener("click", async () => {
    await pintarHistorial();
    abrir(el.dlgHistorial);
  });

  function confirmarConSegundoToque(boton, texto) {
    if (boton.dataset.confirmando) return true;
    boton.dataset.confirmando = "1";
    const original = boton.innerHTML;
    boton.textContent = texto;
    setTimeout(() => { if (boton.isConnected) { boton.innerHTML = original; delete boton.dataset.confirmando; } }, 3500);
    return false;
  }

  el.dlgHistorial.addEventListener("click", async (e) => {
    const filtro = e.target.closest("[data-filtro]");
    if (filtro) {
      estado.filtroHistorial = filtro.dataset.filtro;
      for (const b of $$("[data-filtro]", el.dlgHistorial)) b.setAttribute("aria-pressed", String(b === filtro));
      return pintarHistorial();
    }
    const b = e.target.closest("[data-registro]");
    if (b) abrirRegistro(b.dataset.registro, b.dataset.numero);
  });

  // ---------- Detalle de una venta o cotización ----------

  async function buscarRegistro(tipo, numero) {
    return (await window.Datos.historial()).find((x) => x.tipo === tipo && x.numero === numero);
  }

  async function abrirRegistro(tipo, numero) {
    const x = await buscarRegistro(tipo, numero);
    if (!x) return;
    const esVenta = tipo === "venta";
    const t = totales(x.items);
    const estadoTexto = esVenta
      ? (x.anulada
        ? `<span class="detalle-registro__estado detalle-registro__estado--anulada">Anulada${x.fechaAnulacion ? ` el ${fmtFechaHora.format(new Date(x.fechaAnulacion))}` : ""}; el stock fue repuesto</span>`
        : `<span class="detalle-registro__estado">Descontada del stock${x.cotizacion ? ` · desde la cotización ${escapar(x.cotizacion)}` : ""}</span>`)
      : `<span class="detalle-registro__estado">Válida hasta el ${fmtFecha.format(new Date(new Date(x.fecha).getTime() + CONFIG.validezCotizacionDias * 86400000))}</span>`;

    const acciones = esVenta
      ? `${x.anulada ? "" : `<button type="button" class="boton boton--fantasma boton--peligro izq" data-anular>Anular venta</button>`}
         <button type="button" class="boton boton--secundario" data-cargar>Cargar al carrito</button>`
      : `<button type="button" class="boton boton--fantasma izq" data-cargar>Cargar al carrito</button>
         <button type="button" class="boton boton--primario" data-ver>Ver, imprimir o vender</button>`;

    el.dlgRegistro.innerHTML = `
      <div class="dialogo__cabeza">
        <button class="boton-icono" type="button" data-cerrar aria-label="Volver al historial">${icono("izq")}</button>
        <div style="flex:1">
          <h2 id="registro-titulo" class="dialogo__titulo">${esVenta ? "Venta" : "Cotización"} ${escapar(x.numero)}</h2>
          <p class="detalle__codigo">${fmtFechaHora.format(new Date(x.fecha))}${x.cliente ? ` · ${escapar(x.cliente)}` : ""}</p>
          ${estadoTexto}
        </div>
      </div>
      <div class="dialogo__cuerpo">
        <ul class="items-registro">${x.items.map((i) => `
          <li>
            <span class="items-registro__nombre">${escapar(i.nombre)}</span>
            <span class="items-registro__total">${precio(Math.round(i.precio * i.cantidad))}</span>
            <span class="items-registro__calculo">${conUnidad(i.cantidad, i.unidad)} × ${precio(i.precio)} · ${escapar(i.codigo)}</span>
          </li>`).join("")}
        </ul>
        <dl class="totales" style="margin-top:14px">
          <dt>Neto</dt><dd>${precio(t.neto)}</dd>
          <dt>IVA ${Math.round(CONFIG.iva * 100)}%</dt><dd>${precio(t.iva)}</dd>
          <dt class="total">Total</dt><dd class="total">${precio(t.total)}</dd>
        </dl>
      </div>
      <div class="dialogo__pie">${acciones}</div>`;

    el.dlgRegistro.onclick = async (e) => {
      const b = e.target.closest("[data-anular], [data-ver], [data-cargar]");
      if (!b) return;
      if (b.dataset.anular !== undefined) {
        if (!confirmarConSegundoToque(b, "¿Anular? Toca de nuevo")) return;
        await window.Datos.anularVenta(x.numero);
        await recargarProductos();
        await pintarHistorial();
        mostrarToast(`Venta ${x.numero} anulada; el stock fue repuesto`);
        return abrirRegistro(tipo, numero);
      }
      if (b.dataset.ver !== undefined) {
        el.dlgRegistro.close();
        el.dlgHistorial.close();
        return mostrarCotizacion(x);
      }
      // Cargar al carrito
      const faltan = x.items.filter((i) => !estado.porCodigo.has(i.codigo));
      estado.carrito = x.items.filter((i) => estado.porCodigo.has(i.codigo)).map((i) => ({ codigo: i.codigo, cantidad: i.cantidad }));
      estado.cliente = x.cliente || "";
      cambioCarrito();
      el.dlgRegistro.close();
      el.dlgHistorial.close();
      mostrarToast(`${esVenta ? "Venta" : "Cotización"} ${x.numero} cargada al carrito${faltan.length ? ` (${faltan.length} producto${faltan.length === 1 ? " ya no existe" : "s ya no existen"})` : ""}. Precios actuales.`);
    };

    abrir(el.dlgRegistro);
  }

  // ---------- Inventario: qué falta, qué queda poco y cuánto pedir ----------
  //
  // Estado de cada producto:
  //   sin    → stock 0 o menos
  //   poco   → stock ≤ mínimo (propio o el general)
  //   pronto → todavía sobre el mínimo, pero en los últimos días se vendió más de lo que queda
  // Sugerido a pedir = lo que falta para llegar al mayor entre 2 × mínimo y lo vendido en
  // esos días (redondeado a la unidad, o a medio m³ en áridos).

  const ESTADOS_INV = {
    sin: { texto: "Sin stock", orden: 0 },
    poco: { texto: "Poco stock", orden: 1 },
    pronto: { texto: "Se acaba pronto", orden: 2 },
    ok: { texto: "Con stock", orden: 3 },
  };
  const VISTAS_INV = [
    { id: "reponer", texto: "Por reponer", incluye: ["sin", "poco", "pronto"] },
    { id: "sin", texto: "Sin stock", incluye: ["sin"] },
    { id: "poco", texto: "Poco stock", incluye: ["poco"] },
    { id: "pronto", texto: "Se acaba pronto", incluye: ["pronto"] },
    { id: "todo", texto: "Todo", incluye: ["sin", "poco", "pronto", "ok"] },
  ];
  const diasVentas = () => CONFIG.diasVentasInventario || 30;

  function filaInventario(p) {
    const vendido = estado.vendido?.get(p.codigo) || 0;
    const minimo = minimoDe(p);
    const est = p.stock <= 0 ? "sin" : p.stock <= minimo ? "poco" : vendido > p.stock ? "pronto" : "ok";
    let pedir = 0;
    if (est !== "ok") {
      const falta = Math.max(2 * minimo, vendido) - Math.max(p.stock, 0);
      const paso = pasoDe(p.unidad);
      pedir = falta > 0 ? redondear(Math.ceil(falta / paso - 1e-9) * paso) : 0;
    }
    return { p, vendido, minimo, est, pedir, valor: Math.round(p.precio * Math.max(p.stock, 0)) };
  }

  function filasInventario() {
    const cat = estado.categoriaInventario;
    return estado.productos.filter((p) => !cat || p.categoria === cat).map(filaInventario);
  }

  const porUrgencia = (a, b) => ESTADOS_INV[a.est].orden - ESTADOS_INV[b.est].orden
    || ordenNatural.compare(a.p.categoria, b.p.categoria) || ordenNatural.compare(descripcion(a.p), descripcion(b.p));
  const porCategoria = (a, b) => ordenNatural.compare(a.p.categoria, b.p.categoria) || ordenNatural.compare(a.p.codigo, b.p.codigo);

  async function cargarVendido() {
    const desde = new Date(Date.now() - diasVentas() * 86400000).toISOString();
    estado.vendido = await window.Datos.vendidoDesde(desde);
  }

  function pintarInventario() {
    const filas = filasInventario();
    const cuenta = { sin: 0, poco: 0, pronto: 0, ok: 0 };
    for (const f of filas) cuenta[f.est]++;
    const cuantos = (v) => v.incluye.reduce((s, e) => s + cuenta[e], 0);

    $("#inv-vistas").innerHTML = VISTAS_INV.map((v) => `
      <button type="button" class="inv-vista inv-vista--${v.id}" data-vista="${v.id}" aria-pressed="${v.id === estado.vistaInventario}">
        <span class="inv-vista__num">${cuantos(v)}</span><span class="inv-vista__texto">${v.texto}</span>
      </button>`).join("");

    const vista = VISTAS_INV.find((v) => v.id === estado.vistaInventario) || VISTAS_INV[0];
    const lista = filas.filter((f) => vista.incluye.includes(f.est)).sort(vista.id === "todo" ? porCategoria : porUrgencia);
    const lst = $("#inv-lista");
    if (!lista.length) {
      lst.innerHTML = `<li style="display:block;border:0"><p class="carrito__vacio">${vista.id === "todo" ? "No hay productos." : "Nada por aquí: no hay productos en esta situación."}</p></li>`;
    } else {
      lst.innerHTML = lista.map((f) => {
        const p = f.p;
        const stock = p.stock <= 0
          ? (p.stock < 0 ? `Faltan ${conUnidad(-p.stock, p.unidad)}` : "Sin stock")
          : conUnidad(p.stock, p.unidad);
        const meta = [p.codigo, p.categoria,
          `mínimo ${cantidad(f.minimo)}${p.stock_minimo > 0 ? "" : " (general)"}`,
          f.vendido ? `vendió ${conUnidad(f.vendido, p.unidad)} en ${diasVentas()} días` : ""].filter(Boolean).join(" · ");
        return `
          <li>
            <button type="button" class="registro__abrir inv-fila" data-codigo="${escapar(p.codigo)}" aria-label="Ver ${escapar(descripcion(p))}">
              <span class="registro__titulo">${escapar(descripcion(p))}</span>
              <span class="stock stock--${f.est === "pronto" ? "poco" : f.est}">${escapar(stock)}</span>
              <span class="registro__meta">${escapar(meta)}</span>
              <span class="inv-fila__pedir">${f.pedir ? `Pedir ${escapar(conUnidad(f.pedir, p.unidad))}` : ""}</span>
            </button>
          </li>`;
      }).join("");
    }

    const valor = filas.reduce((s, f) => s + f.valor, 0);
    $("#inv-pie").textContent = `${filas.length} productos${estado.categoriaInventario ? ` en ${estado.categoriaInventario}` : ""} · valor en stock ${precio(valor)} (a precio de venta)`;
    $("#inv-fecha").textContent = `Al ${fmtFechaHora.format(new Date())} · ventas de los últimos ${diasVentas()} días`;
  }

  function pintarCategoriasInventario() {
    const cats = [...new Set(estado.productos.map((p) => p.categoria))].sort(ordenNatural.compare);
    if (estado.categoriaInventario && !cats.includes(estado.categoriaInventario)) estado.categoriaInventario = "";
    $("#inv-categoria").innerHTML = `<option value="">Todas las categorías</option>` +
      cats.map((c) => `<option value="${escapar(c)}"${c === estado.categoriaInventario ? " selected" : ""}>${escapar(c)}</option>`).join("");
  }

  $("#abrir-inventario").addEventListener("click", async (e) => {
    const boton = e.currentTarget;
    if (boton.disabled) return;
    boton.disabled = true;
    try {
      await cargarVendido();
      $("#inv-umbral").value = cantidad(estado.umbral);
      pintarCategoriasInventario();
      pintarInventario();
      abrir(el.dlgInventario);
      $("#inv-lista").parentElement.scrollTop = 0;
    } finally {
      boton.disabled = false;
    }
  });

  el.dlgInventario.addEventListener("click", (e) => {
    const v = e.target.closest("[data-vista]");
    if (v) {
      estado.vistaInventario = v.dataset.vista;
      pintarInventario();
      $("#inv-lista").parentElement.scrollTop = 0;
      return;
    }
    const f = e.target.closest(".inv-fila[data-codigo]");
    if (f) abrirProducto(f.dataset.codigo);
  });

  $("#inv-categoria").addEventListener("change", (e) => {
    estado.categoriaInventario = e.target.value;
    pintarInventario();
  });

  $("#inv-umbral").addEventListener("change", (e) => {
    const n = aNumero(e.target.value);
    if (Number.isNaN(n) || n < 0) { e.target.value = cantidad(estado.umbral); return; }
    estado.umbral = n;
    localStorage.setItem("inventario.umbral", String(n));
    e.target.value = cantidad(n);
    pintarInventario();
    pintarLista();
  });

  // Excel con formato para presentar: hoja «Para reponer» e «Inventario completo».
  async function descargarInventario() {
    await cargarExcel();
    const ahora = new Date();
    const filas = filasInventario();
    const reponer = filas.filter((f) => f.est !== "ok").sort(porUrgencia);
    const completo = [...filas].sort(porCategoria);
    const cuenta = { sin: 0, poco: 0, pronto: 0 };
    for (const f of reponer) cuenta[f.est]++;
    const subtitulo = [
      `Emitido el ${fmtFecha.format(ahora)} a las ${ahora.toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" })}`,
      estado.categoriaInventario ? `Categoría: ${estado.categoriaInventario}` : "Todas las categorías",
    ].join(" · ");
    const criterio = `Poco stock: mínimo del producto o, si no tiene, ${cantidad(estado.umbral)} o menos. ` +
      `Sugerido a pedir: hasta llegar a 2 × mínimo o a lo vendido en los últimos ${diasVentas()} días (lo mayor).`;

    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hojaInventario("Productos para reponer", reponer, subtitulo,
      `Sin stock: ${cuenta.sin} · Poco stock: ${cuenta.poco} · Se acaba pronto: ${cuenta.pronto}`, criterio), "Para reponer");
    XLSX.utils.book_append_sheet(libro, hojaInventario("Inventario completo", completo, subtitulo,
      `${completo.length} productos`, criterio), "Inventario completo");
    const sufijo = estado.categoriaInventario ? ` ${estado.categoriaInventario}` : "";
    XLSX.writeFile(libro, `Inventario Áridos San Antonio${sufijo} ${hoyISO()}.xlsx`.replace(/[\\/:*?"<>|]/g, "-"));
  }

  function hojaInventario(titulo, filas, subtitulo, resumen, criterio) {
    const AZUL = "1F4AA8", AMARILLO = "F4A937", GRIS = "5A6681";
    const cab = ["Código", "Producto", "Categoría", "Unidad", "Stock actual", "Mínimo", `Vendido ${diasVentas()} días`,
      "Sugerido pedir", "Estado", "Precio venta", "Valor en stock"];
    const n = cab.length;
    const primera = 6;  // fila (base 0) donde empiezan los datos
    const aoa = [
      [CONFIG.empresa.nombre.toUpperCase()],
      [titulo],
      [subtitulo],
      [resumen],
      [criterio],
      cab,
      ...filas.map((f) => [f.p.codigo, descripcion(f.p), f.p.categoria, f.p.unidad, f.p.stock, f.minimo, f.vendido,
        f.pedir || "", ESTADOS_INV[f.est].texto, f.p.precio, f.valor]),
    ];
    const total = filas.reduce((s, f) => s + f.valor, 0);
    if (!filas.length) aoa.push(["No hay productos en esta lista."]);
    else aoa.push([], ["", "", "", "", "", "", "", "", "", "Total", total]);

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const celda = (r, c) => ws[XLSX.utils.encode_cell({ r, c })] || (ws[XLSX.utils.encode_cell({ r, c })] = { t: "s", v: "" });
    const borde = { style: "thin", color: { rgb: "DFE4EF" } };

    ws["!merges"] = [0, 1, 2, 3, 4].map((r) => ({ s: { r, c: 0 }, e: { r, c: n - 1 } }));
    ws["!cols"] = [10, 46, 24, 10, 12, 9, 13, 14, 16, 13, 15].map((wch) => ({ wch }));
    ws["!rows"] = [{ hpt: 26 }, { hpt: 20 }, {}, {}, { hpt: 30 }, { hpt: 30 }];
    if (filas.length) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: primera - 1, c: 0 }, e: { r: primera - 1 + filas.length, c: n - 1 } }) };

    celda(0, 0).s = { font: { bold: true, sz: 16, color: { rgb: AZUL } } };
    celda(1, 0).s = { font: { bold: true, sz: 13, color: { rgb: "111A2E" } } };
    celda(2, 0).s = { font: { sz: 10, color: { rgb: GRIS } } };
    celda(3, 0).s = { font: { bold: true, sz: 10, color: { rgb: "111A2E" } } };
    celda(4, 0).s = { font: { italic: true, sz: 9, color: { rgb: GRIS } }, alignment: { wrapText: true, vertical: "top" } };
    for (let c = 0; c < n; c++) {
      celda(primera - 1, c).s = {
        font: { bold: true, color: { rgb: "FFFFFF" } },
        fill: { patternType: "solid", fgColor: { rgb: AZUL } },
        alignment: { horizontal: c >= 4 && c !== 8 ? "right" : "left", vertical: "center", wrapText: true },
        border: { bottom: { style: "medium", color: { rgb: AMARILLO } } },
      };
    }
    const colorEstado = { sin: ["FBE9E7", "BF3028"], poco: ["FDEEE2", "B4500A"], pronto: ["FFF4D6", "8A6100"], ok: ["E8F5EC", "1A7F45"] };
    filas.forEach((f, i) => {
      const r = primera + i;
      for (let c = 0; c < n; c++) {
        const x = celda(r, c);
        x.s = { border: { bottom: borde }, alignment: { vertical: "top", wrapText: c === 1 } };
        if (c >= 4 && c <= 7 && typeof x.v === "number") x.z = Number.isInteger(x.v) ? "#,##0" : "#,##0.0#";
        if (c === 9 || c === 10) x.z = '"$"#,##0';
      }
      const [fondo, tinta] = colorEstado[f.est];
      celda(r, 8).s = { ...celda(r, 8).s, font: { bold: true, color: { rgb: tinta } }, fill: { patternType: "solid", fgColor: { rgb: fondo } } };
      if (f.pedir) celda(r, 7).s = { ...celda(r, 7).s, font: { bold: true } };
    });
    if (filas.length) {
      const r = primera + filas.length + 1;
      celda(r, 9).s = { font: { bold: true }, alignment: { horizontal: "right" } };
      celda(r, 10).z = '"$"#,##0';
      celda(r, 10).s = { font: { bold: true, color: { rgb: AZUL } }, border: { top: { style: "medium", color: { rgb: AZUL } } } };
    }
    return ws;
  }

  $("#inv-excel").addEventListener("click", async (e) => {
    const boton = e.currentTarget;
    if (boton.disabled) return;
    boton.disabled = true;
    const texto = boton.textContent;
    boton.textContent = "Preparando…";
    try {
      await descargarInventario();
      mostrarToast("Inventario descargado en Excel");
    } finally {
      boton.disabled = false;
      boton.textContent = texto;
    }
  });

  // ---------- Respaldo en Excel ----------

  // SheetJS con estilos (fork xlsx-js-style): negritas, colores y bordes en el Excel.
  const SHEETJS = "https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js";
  let promesaExcel = null;
  function cargarExcel() {
    if (!promesaExcel) promesaExcel = cargarScript(SHEETJS).catch((err) => { promesaExcel = null; throw err; });
    return promesaExcel;
  }
  function cargarScript(src) {
    return new Promise((resolver, fallar) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolver;
      s.onerror = () => fallar(new Error("No se pudo preparar el Excel. Revisa la conexión a internet."));
      document.head.append(s);
    });
  }

  $("#exportar-excel").addEventListener("click", async (e) => {
    const boton = e.currentTarget;
    if (boton.disabled) return;
    boton.disabled = true;
    const texto = boton.textContent;
    boton.textContent = "Preparando…";
    try {
      await cargarExcel();
      const d = await window.Datos.exportar();
      const fecha = (iso) => (iso ? new Date(iso) : "");
      const ventaPorNumero = new Map(d.ventas.map((v) => [v.numero, v]));
      const hojas = {
        Productos: d.productos.map((p) => ({
          "Código": p.codigo, "Producto": p.nombre, "Detalle": p.detalle, "Marca": p.marca, "Categoría": p.categoria,
          "Unidad": p.unidad, "Precio": Number(p.precio), "Stock actual": Number(p.stock_actual), "Aviso poco stock": Number(p.stock_minimo),
          "Último conteo": fecha(p.stock_fecha), "Otros nombres": p.alias,
          "Ref. tienda": p.competencia?.tienda || "", "Ref. precio": p.competencia?.precio ?? "", "Ref. enlace": p.competencia?.url || "",
        })),
        Ventas: d.ventas.map((v) => ({
          "Número": v.numero, "Fecha": fecha(v.fecha), "Cliente": v.cliente, "Cotización": v.cotizacion || "",
          "Total": Number(v.total), "Estado": v.anulada ? "Anulada" : "Vigente", "Fecha anulación": fecha(v.fecha_anulacion),
        })),
        "Detalle ventas": d.items.map((i) => {
          const v = ventaPorNumero.get(i.venta) || {};
          return {
            "Venta": i.venta, "Fecha": fecha(v.fecha), "Estado": v.anulada ? "Anulada" : "Vigente", "Código": i.codigo, "Producto": i.nombre,
            "Cantidad": Number(i.cantidad), "Unidad": i.unidad, "Precio": Number(i.precio), "Subtotal": Math.round(i.precio * i.cantidad),
          };
        }),
        Cotizaciones: d.cotizaciones.map((c) => ({
          "Número": c.numero, "Fecha": fecha(c.fecha), "Cliente": c.cliente, "Total": Number(c.total),
          "Productos": (c.items || []).map((i) => `${i.cantidad} × ${i.nombre}`).join("; "),
        })),
      };
      const libro = XLSX.utils.book_new();
      for (const [nombre, filas] of Object.entries(hojas)) {
        const hoja = XLSX.utils.json_to_sheet(filas.length ? filas : [{ "": "Sin datos" }], { cellDates: true, dateNF: "dd-mm-yyyy hh:mm" });
        XLSX.utils.book_append_sheet(libro, hoja, nombre);
      }
      XLSX.writeFile(libro, `Respaldo Áridos San Antonio ${hoyISO()}.xlsx`, { cellDates: true });
      mostrarToast("Respaldo descargado en Excel");
    } finally {
      boton.disabled = false;
      boton.textContent = texto;
    }
  });

  $("#cerrar-sesion").addEventListener("click", async (e) => {
    if (!confirmarConSegundoToque(e.currentTarget, "¿Salir en este equipo? Toca de nuevo")) return;
    await window.Datos.salir();
    location.reload();
  });

  // ---------- Diálogos y avisos ----------

  function abrir(dialogo) {
    if (!dialogo.open) dialogo.showModal();
  }

  for (const d of $$("dialog")) {
    d.addEventListener("click", (e) => {
      if (e.target === d || e.target.closest("[data-cerrar]")) d.close();
    });
  }

  let temporizadorToast;
  function mostrarToast(texto, accion, alHacer) {
    clearTimeout(temporizadorToast);
    $("#toast-texto").textContent = texto;
    const b = $("#toast-accion");
    b.hidden = !accion;
    b.textContent = accion || "";
    b.onclick = accion ? () => { ocultarToast(); alHacer(); } : null;
    el.toast.dataset.visible = "true";
    temporizadorToast = setTimeout(ocultarToast, accion ? 7000 : 3200);
  }
  const ocultarToast = () => { el.toast.dataset.visible = "false"; };

  // ---------- Búsqueda y filtros ----------

  el.busqueda.addEventListener("input", () => { estado.texto = el.busqueda.value; filtrar(); });

  el.limpiar.addEventListener("click", () => {
    el.busqueda.value = "";
    estado.texto = "";
    filtrar();
    el.busqueda.focus();
  });

  el.soloStock.addEventListener("change", () => { estado.soloStock = el.soloStock.checked; filtrar(); });

  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return;
    if (e.key === "/" && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      el.busqueda.focus();
      el.busqueda.select();
    } else if (e.key === "Escape" && document.activeElement === el.busqueda && el.busqueda.value) {
      el.limpiar.click();
    }
  });

  // ---------- Inicio ----------

  async function recargarProductos() {
    estado.productos = (await window.Datos.cargarProductos()).map(prepararProducto);
    estado.porCodigo = new Map(estado.productos.map((p) => [p.codigo, p]));
    pintarLista();
    pintarCarrito();
  }

  // Cambios hechos en otro equipo (o en este): se vuelve a leer el catálogo.
  // No se repinta el carrito mientras alguien escribe en él, ni las categorías si no cambiaron.
  async function alCambiarEnOtroEquipo() {
    const antes = estado.productos.map((p) => p.categoria).join("|");
    estado.productos = (await window.Datos.cargarProductos()).map(prepararProducto);
    estado.porCodigo = new Map(estado.productos.map((p) => [p.codigo, p]));
    pintarLista();
    if (!el.dlgCarrito.contains(document.activeElement)) pintarCarrito();
    if (estado.productos.map((p) => p.categoria).join("|") !== antes) pintarCategorias();
    if (el.dlgHistorial.open && !el.dlgRegistro.open) await pintarHistorial();
    if (el.dlgInventario.open) { await cargarVendido(); pintarInventario(); }
  }

  // Errores no atrapados (sin conexión, sesión vencida…): se avisan en pantalla.
  window.addEventListener("unhandledrejection", (e) => {
    console.error(e.reason);
    mostrarToast(e.reason?.message || "Ocurrió un error. Intenta de nuevo.");
  });

  // ---------- App instalable ----------

  // El service worker solo funciona en la página publicada (https) o en localhost.
  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("sw.js").catch(console.error);
  }

  // Android / computador: botón «Instalar app» cuando el navegador lo permite.
  let pedidoInstalar = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    pedidoInstalar = e;
    $("#instalar-app").hidden = false;
  });
  $("#instalar-app").addEventListener("click", async () => {
    if (!pedidoInstalar) return;
    pedidoInstalar.prompt();
    await pedidoInstalar.userChoice;
    pedidoInstalar = null;
    $("#instalar-app").hidden = true;
  });
  window.addEventListener("appinstalled", () => {
    $("#instalar-app").hidden = true;
    mostrarToast("App instalada. Búscala en la pantalla de inicio.");
  });

  // Al volver a la app después de un rato: se actualizan los datos (en el
  // celular la conexión en tiempo real se corta en segundo plano), y si pasó
  // más de una hora se recarga para tomar la última versión publicada.
  let ocultaDesde = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { ocultaDesde = Date.now(); return; }
    if (!ocultaDesde || !estado.productos.length) return;
    const fuera = Date.now() - ocultaDesde;
    ocultaDesde = 0;
    if (fuera > 60 * 60 * 1000 && !document.querySelector("dialog[open]")) return location.reload();
    if (fuera > 30 * 1000) alCambiarEnOtroEquipo().catch(console.error);
  });

  // ---------- Acceso con la clave de la empresa ----------

  function pedirClave() {
    const acceso = $("#acceso");
    const form = $("#acceso-form");
    const error = $("#acceso-error");
    acceso.hidden = false;
    form.elements.clave.focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const boton = form.querySelector("button");
      boton.disabled = true;
      error.hidden = true;
      try {
        await window.Datos.ingresar(form.elements.clave.value);
        form.reset();
        acceso.hidden = true;
        iniciar();
      } catch (err) {
        error.textContent = err.message;
        error.hidden = false;
        form.elements.clave.select();
      } finally {
        boton.disabled = false;
      }
    };
  }

  async function iniciar() {
    el.resumen.textContent = "Cargando catálogo…";
    try {
      if (!(await window.Datos.sesionActiva())) { el.resumen.textContent = ""; return pedirClave(); }
      await recargarProductos();
    } catch (err) {
      console.error(err);
      if (/sesión/i.test(err.message)) { el.resumen.textContent = ""; return pedirClave(); }
      el.resumen.textContent = err.message || "No se pudo cargar el catálogo. Recarga la página.";
      return;
    }
    el.origen.hidden = window.Datos.origen !== "ejemplo";
    pintarCategorias();
    window.Datos.alCambiar(() => alCambiarEnOtroEquipo().catch(console.error));
  }

  iniciar();
})();
