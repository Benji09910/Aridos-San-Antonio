// Capa de datos: el único lugar que sabe dónde se guardan productos, ventas
// y cotizaciones. Los datos viven en Supabase (tablas en supabase/esquema.sql),
// así que todos los equipos ven lo mismo. Solo el carrito queda en cada equipo.
//
// Acceso: una cuenta de la empresa (CONFIG.supabase.correo) cuya contraseña es
// la "clave de la empresa". Se ingresa una vez por equipo y la sesión queda
// guardada. Sin sesión, la base no entrega ni acepta nada (RLS).
//
// Stock: cada producto guarda un stock base y la fecha del conteo
// (stock_fecha). El stock actual = stock base − ventas no anuladas
// posteriores a esa fecha; lo calcula la vista productos_con_stock.
// Corregir el stock a mano equivale a un conteo físico.

(() => {
  const cfg = (window.CONFIG && window.CONFIG.supabase) || {};
  const LIMITE_HISTORIAL = 500;

  let db = null;
  function cliente() {
    if (db) return db;
    if (!window.supabase || !cfg.url || !cfg.clave) throw new Error("No se pudo conectar con la base de datos. Revisa la conexión a internet y recarga la página.");
    db = window.supabase.createClient(cfg.url, cfg.clave, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "aridos.sesion" },
    });
    return db;
  }

  // Lanza un error legible si Supabase respondió con error.
  function ok({ data, error }, que = "la operación") {
    if (error) {
      console.error(error);
      if (error.code === "23505") throw new Error("Ya existe un registro con ese código.");
      if (/JWT|session|not authenticated/i.test(error.message)) throw new Error("La sesión expiró. Recarga la página e ingresa la clave.");
      throw new Error(`No se pudo completar ${que}. Revisa la conexión e intenta de nuevo.`);
    }
    return data;
  }

  // Lee todas las filas de una consulta, de a 1.000 (límite de Supabase).
  async function todas(consulta, que) {
    const filas = [];
    for (let desde = 0; ; desde += 1000) {
      const parte = ok(await consulta().range(desde, desde + 999), que);
      filas.push(...parte);
      if (parte.length < 1000) return filas;
    }
  }

  const redondear = (n) => Math.round(n * 1000) / 1000;
  const totalDe = (items) => items.reduce((s, i) => s + Math.round(i.precio * i.cantidad), 0);
  const limpiarItems = (items) => items.map(({ codigo, nombre, unidad, precio, cantidad }) =>
    ({ codigo, nombre, unidad: unidad || "", precio: Number(precio), cantidad: redondear(Number(cantidad)) }));

  // ---------- Conversión fila ⇄ producto de la app ----------

  const COLUMNAS = ["codigo", "nombre", "detalle", "marca", "categoria", "unidad", "precio", "stock_minimo", "alias", "competencia"];

  function aFila(p) {
    const fila = {};
    for (const k of COLUMNAS) fila[k] = p[k] ?? (k === "competencia" ? null : k === "precio" || k === "stock_minimo" ? 0 : "");
    return fila;
  }

  function desdeFila(f) {
    return {
      codigo: f.codigo,
      nombre: f.nombre,
      detalle: f.detalle || "",
      marca: f.marca || "",
      categoria: f.categoria || "",
      unidad: f.unidad || "unidad",
      precio: Number(f.precio),
      stock: Number(f.stock_actual),
      stock_minimo: Number(f.stock_minimo),
      stock_fecha: f.stock_fecha,
      alias: f.alias || "",
      competencia: f.competencia ?? null,
    };
  }

  const desdeVenta = (v) => ({
    tipo: "venta",
    numero: v.numero,
    fecha: v.fecha,
    cliente: v.cliente || "",
    cotizacion: v.cotizacion,
    total: Number(v.total),
    anulada: v.anulada,
    fechaAnulacion: v.fecha_anulacion,
    items: (v.venta_items || []).sort((a, b) => a.linea - b.linea)
      .map((i) => ({ codigo: i.codigo, nombre: i.nombre, unidad: i.unidad, precio: Number(i.precio), cantidad: Number(i.cantidad) })),
  });

  const desdeCotizacion = (c) => ({
    tipo: "cotizacion", numero: c.numero, fecha: c.fecha, cliente: c.cliente || "", items: c.items || [], total: Number(c.total),
  });

  // ---------- Primera carga: si la base está vacía, se sube el catálogo del Excel ----------
  // (js/productos.js + referencias de js/competencia.js). Solo ocurre una vez.
  async function subirCatalogoInicial() {
    const refs = window.COMPETENCIA || {};
    const filas = (window.PRODUCTOS || []).map((p) => ({ ...aFila({ ...p, competencia: refs[p.codigo] || null }), stock: p.stock, stock_fecha: null }));
    for (let i = 0; i < filas.length; i += 400) {
      ok(await cliente().from("productos").upsert(filas.slice(i, i + 400), { onConflict: "codigo", ignoreDuplicates: true }), "la carga inicial del catálogo");
    }
    return filas.length;
  }

  window.Datos = {
    origen: "supabase",

    // ---------- Acceso ----------

    async sesionActiva() {
      const { data } = await cliente().auth.getSession();
      return Boolean(data && data.session);
    },

    async ingresar(clave) {
      const { error } = await cliente().auth.signInWithPassword({ email: cfg.correo, password: clave });
      if (error) {
        if (/invalid/i.test(error.message)) throw new Error("Clave incorrecta.");
        throw new Error("No se pudo conectar. Revisa la conexión a internet.");
      }
    },

    async salir() {
      await cliente().auth.signOut();
    },

    // Avisa cuando otro equipo (o este) cambia productos, ventas o cotizaciones.
    alCambiar(fn) {
      let espera = null;
      const avisar = () => { clearTimeout(espera); espera = setTimeout(fn, 400); };
      const canal = cliente().channel("cambios");
      for (const table of ["productos", "ventas", "venta_items", "cotizaciones"]) {
        canal.on("postgres_changes", { event: "*", schema: "public", table }, avisar);
      }
      canal.subscribe();
    },

    // ---------- Productos ----------

    async cargarProductos() {
      let filas = await todas(() => cliente().from("productos_con_stock").select("*").order("codigo"), "la carga del catálogo");
      if (!filas.length && (window.PRODUCTOS || []).length) {
        await subirCatalogoInicial();
        filas = await todas(() => cliente().from("productos_con_stock").select("*").order("codigo"), "la carga del catálogo");
      }
      return filas.map(desdeFila);
    },

    // Crea o actualiza un producto. `producto.stock` es el stock ACTUAL que
    // se quiere dejar; si cambió, se registra como nuevo conteo.
    async guardarProducto(producto, { nuevo = false } = {}) {
      const fila = aFila(producto);
      if (nuevo) {
        const { error } = await cliente().from("productos").insert({ ...fila, stock: producto.stock, stock_fecha: new Date().toISOString() });
        if (error && error.code === "23505") throw new Error(`Ya existe un producto con el código ${producto.codigo}.`);
        ok({ error }, "el guardado del producto");
        return;
      }
      const actual = ok(await cliente().from("productos_con_stock").select("stock_actual, stock_fecha").eq("codigo", producto.codigo).maybeSingle(), "el guardado del producto");
      if (!actual) throw new Error(`No se encontró el producto ${producto.codigo}.`);
      const cambioStock = Math.abs(Number(actual.stock_actual) - producto.stock) > 1e-9;
      // Si cambió el stock, se manda una fecha distinta y la base pone la hora del servidor.
      if (cambioStock) Object.assign(fila, { stock: producto.stock, stock_fecha: new Date().toISOString() });
      ok(await cliente().from("productos").update(fila).eq("codigo", producto.codigo), "el guardado del producto");
    },

    async eliminarProducto(codigo) {
      ok(await cliente().from("productos").delete().eq("codigo", codigo), "la eliminación del producto");
    },

    // ---------- Ventas y cotizaciones ----------

    async registrarVenta({ items, cliente: nombreCliente = "", cotizacion = null }) {
      const limpios = limpiarItems(items);
      const r = ok(await cliente().rpc("registrar_venta", { p_items: limpios, p_cliente: nombreCliente.trim(), p_cotizacion: cotizacion }), "el registro de la venta");
      return { tipo: "venta", numero: r.numero, fecha: r.fecha, cliente: nombreCliente.trim(), cotizacion, items: limpios, total: Number(r.total), anulada: false };
    },

    async anularVenta(numero) {
      const filas = ok(await cliente().from("ventas")
        .update({ anulada: true, fecha_anulacion: new Date().toISOString() })
        .eq("numero", numero).eq("anulada", false).select("numero"), "la anulación de la venta");
      return filas.length > 0;
    },

    async guardarCotizacion({ items, cliente: nombreCliente = "" }) {
      const limpios = limpiarItems(items);
      const c = ok(await cliente().from("cotizaciones")
        .insert({ cliente: nombreCliente.trim(), items: limpios, total: totalDe(limpios) })
        .select().single(), "el guardado de la cotización");
      return desdeCotizacion(c);
    },

    // Últimas ventas y cotizaciones (las más recientes primero).
    async historial() {
      const [ventas, cotizaciones] = await Promise.all([
        cliente().from("ventas").select("*, venta_items(*)").order("fecha", { ascending: false }).limit(LIMITE_HISTORIAL),
        cliente().from("cotizaciones").select("*").order("fecha", { ascending: false }).limit(LIMITE_HISTORIAL),
      ]);
      return [...ok(ventas, "la carga del historial").map(desdeVenta), ...ok(cotizaciones, "la carga del historial").map(desdeCotizacion)]
        .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    },

    // Cantidad vendida de cada producto desde una fecha (ventas no anuladas): Map codigo → cantidad.
    async vendidoDesde(desdeISO) {
      const filas = await todas(() => cliente().from("venta_items")
        .select("codigo, cantidad, ventas!inner(fecha, anulada)")
        .gte("ventas.fecha", desdeISO).eq("ventas.anulada", false).order("id"), "la carga de las ventas");
      const suma = new Map();
      for (const f of filas) suma.set(f.codigo, redondear((suma.get(f.codigo) || 0) + Number(f.cantidad)));
      return suma;
    },

    // Todo, para el respaldo en Excel.
    async exportar() {
      const [productos, ventas, items, cotizaciones] = await Promise.all([
        todas(() => cliente().from("productos_con_stock").select("*").order("codigo"), "la exportación"),
        todas(() => cliente().from("ventas").select("*").order("fecha"), "la exportación"),
        todas(() => cliente().from("venta_items").select("*").order("id"), "la exportación"),
        todas(() => cliente().from("cotizaciones").select("*").order("fecha"), "la exportación"),
      ]);
      return { productos, ventas, items, cotizaciones };
    },

    async reiniciar() {
      throw new Error("Con la base compartida no se borran datos desde la app.");
    },
  };
})();
