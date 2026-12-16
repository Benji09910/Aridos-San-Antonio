// Datos de la empresa que aparecen en las cotizaciones. Completar.
window.CONFIG = {
  empresa: {
    nombre: "Áridos San Antonio",
    rut: "",
    direccion: "",
    telefono: "",
    correo: "",
  },
  iva: 0.19,                // los precios del catálogo incluyen IVA
  validezCotizacionDias: 7,
  // «Poco stock» para productos sin mínimo propio (cada equipo lo puede cambiar en Inventario).
  pocoStock: 5,
  diasVentasInventario: 30, // ventas que se miran para sugerir cuánto pedir

  // Base de datos compartida. La clave "publishable" es pública por diseño:
  // lo que protege los datos es la clave de la empresa (contraseña de la
  // cuenta `correo`, creada en Supabase → Authentication → Users) y las
  // reglas RLS de supabase/esquema.sql. NUNCA poner aquí la "secret key".
  supabase: {
    url: "https://gkksinfbxurikjexyjzi.supabase.co",
    clave: "sb_publishable_AnbLv3cg9uaj0BefsxVhww_U3paZU0d",
    correo: "equipo@aridossanantonio.cl",
  },
};
