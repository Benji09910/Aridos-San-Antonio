# Convierte el Excel de inventario (ya pasado a TSV con leer-xlsx.ps1) en js/productos.js.
# Uso:
#   powershell -File herramientas\importar-inventario.ps1 -Tsv <hoja1.tsv> -Salida js\productos.js -Revisar inventario-revisar.md
# Columnas del Excel: A PRODUCTO · B CARACTERISTICAS · C STOCK · D NETO · E TOTAL.
# Las filas con solo PRODUCTO son títulos de sección (categoría).
param(
  [Parameter(Mandatory)][string]$Tsv,
  [Parameter(Mandatory)][string]$Salida,
  [string]$Revisar,
  [string]$Version = "inventario-2025-1"
)
$ErrorActionPreference = "Stop"

# ---------- Secciones del Excel → categoría de la app ----------
# sufijo: se agrega al nombre si el nombre no contiene «clave» (p. ej. "Codo" → "Codo PVC hidráulico").
$SECCIONES = @{
  "HERRAMIENTAS MANUALES"                            = @{ cat = "Herramientas manuales" }
  "CLAVOS"                                           = @{ cat = "Clavos y alambres" }
  "ALAMBRE"                                          = @{ cat = "Clavos y alambres" }
  "VARIOS FERRETERIA"                                = @{ cat = "Ferretería general" }
  "POLIETILENO & MALLA RACHEL"                       = @{ cat = "Polietileno y malla raschel" }
  "SILICONAS & PEGAMENTO"                            = @{ cat = "Siliconas y adhesivos" }
  "IMPLEMENTO SEGURIDAD"                             = @{ cat = "Seguridad" }
  "PUERTAS - VANTANAS"                               = @{ cat = "Puertas y ventanas" }
  "VENTANAS"                                         = @{ cat = "Puertas y ventanas" }
  "MARCOS & MOLDURAS"                                = @{ cat = "Marcos y molduras" }
  "MADERAS & TABLEROS"                               = @{ cat = "Maderas y tableros" }
  "PERFILERIAS"                                      = @{ cat = "Perfiles de acero" }
  "METALCON"                                         = @{ cat = "Metalcon" }
  "BISAGRAS Y POMELES"                               = @{ cat = "Bisagras y pomeles" }
  "CHAPA & CERRADURAS"                               = @{ cat = "Cerraduras y quincallería" }
  "SOLDADURAS & ACCESO."                             = @{ cat = "Soldadura" }
  "DISCOS CORTE - LIJAS"                             = @{ cat = "Discos y lijas" }
  "BROCAS"                                           = @{ cat = "Brocas y puntas" }
  "ACCESORIOS PINTURAS"                              = @{ cat = "Accesorios de pintura" }
  "ESTANQUES & FOSAS"                                = @{ cat = "Estanques y fosas" }
  "MATERIALES CONCRETO"                              = @{ cat = "Ladrillos, bloques y concreto" }
  "CERAMICAS - PISOS FLOTANTE - VINILO - PEGAMENTOS" = @{ cat = "Pegamentos y yeso" }
  "TECHUMBRES & CABALLETES"                          = @{ cat = "Techumbre y aislación" }
  "FIERROS - MALLAS"                                 = @{ cat = "Fierros y mallas" }
  "FIJACIONES"                                       = @{ cat = "Tornillos y fijaciones" }
  "ELECTRICIDAD"                                     = @{ cat = "Electricidad" }
  "CUNDUIT NARANJO"                                  = @{ cat = "Electricidad"; sufijo = "conduit"; clave = "CONDUIT|CUNDUIT|DUFLEX" }
  "PVC CAFE"                                         = @{ cat = "Canaletas y bajadas"; sufijo = "PVC café"; clave = "CAFE" }
  "PVC BLANCO"                                       = @{ cat = "Canaletas y bajadas"; sufijo = "PVC blanco"; clave = "BLANC" }
  "HIDRAULICOS"                                      = @{ cat = "PVC hidráulico"; sufijo = "PVC hidráulico"; clave = "HIDRAUL|PVC" }
  "PPR"                                              = @{ cat = "PPR termofusión"; sufijo = "PPR"; clave = "PPR|TERMOFUSION" }
  "PLANSA"                                           = @{ cat = "Plansa y riego" }
  "HERRAMIENTAS ELECTRICAS & BATERIAS"               = @{ cat = "Herramientas eléctricas" }
  "PINTURAS"                                         = @{ cat = "Pinturas" }
  "HERRAMIENTAS"                                     = @{ cat = "Herramientas varias" }
  "ARIDOS"                                           = @{ cat = "Áridos y cemento" }
}
# Filas sin título propio en el Excel (quedaron bajo otra sección).
$CAMBIOS_FILA = @{
  66  = @{ cat = "Gasfitería y baño" }   # receptáculo, muebles lavaplatos
  69  = @{ cat = "Siliconas y adhesivos" }
  385 = @{ cat = "Gasfitería y baño" }   # cobre, llaves, flexibles, duchas
  360 = @{ cat = "Electricidad" }        # fin del bloque conduit
  497 = @{ cat = "PVC sanitario" }       # tubos y fittings PVC gris
}
$PREFIJOS = @{
  "Herramientas manuales" = "HM"; "Clavos y alambres" = "CL"; "Ferretería general" = "FG"
  "Polietileno y malla raschel" = "PM"; "Siliconas y adhesivos" = "SA"; "Seguridad" = "SE"
  "Puertas y ventanas" = "PV"; "Marcos y molduras" = "MO"; "Maderas y tableros" = "MT"
  "Perfiles de acero" = "PA"; "Metalcon" = "ME"; "Bisagras y pomeles" = "BP"
  "Cerraduras y quincallería" = "CE"; "Soldadura" = "SO"; "Discos y lijas" = "DL"
  "Brocas y puntas" = "BR"; "Accesorios de pintura" = "AP"; "Estanques y fosas" = "EF"
  "Ladrillos, bloques y concreto" = "LB"; "Pegamentos y yeso" = "PY"; "Techumbre y aislación" = "TA"
  "Fierros y mallas" = "FM"; "Tornillos y fijaciones" = "TF"; "Electricidad" = "EL"
  "Gasfitería y baño" = "GB"; "PVC sanitario" = "PS"; "Canaletas y bajadas" = "CB"
  "PVC hidráulico" = "PH"; "PPR termofusión" = "PP"; "Plansa y riego" = "PR"
  "Herramientas eléctricas" = "HE"; "Pinturas" = "PI"; "Herramientas varias" = "HV"
  "Áridos y cemento" = "AR"
}

# ---------- Limpieza de textos ----------
$ERRATAS = [ordered]@{
  "CARRETILLLA" = "CARRETILLA"; "COMPESADA" = "COMPENSADA"; "LITRS" = "LITROS"; "MEZA" = "MESA"
  "CHUSOS" = "CHUZOS"; "VALDE" = "BALDE"; "OBEROLES" = "OVEROLES"; "AMARRILLO" = "AMARILLO"
  "CORNIZA" = "CORNISA"; "POLICARBNATO" = "POLICARBONATO"; "PALALELO" = "PARALELO"; "CUNDUIT" = "CONDUIT"
  "HIDRAULIO" = "HIDRAULICO"; "INALABRICO" = "INALAMBRICO"; "AUTOSEBANTE" = "AUTOCEBANTE"
  "CONECCION" = "CONEXION"; "ENGLETADORA" = "INGLETADORA"; "SINCELES" = "CINCELES"; "RACHEL" = "RASCHEL"
  "OSCURESIMIENTO" = "OSCURECIMIENTO"; "MUZGO" = "MUSGO"; "REVALSE" = "REBALSE"; "TTE" = "TEE"
  "VULCANITA" = "VOLCANITA"; "VANTANAS" = "VENTANAS"; "ATOR\." = "ATORNILLADOR"; "ATORNILL\." = "ATORNILLADOR"
  "CERR\." = "CERRADURA"; "SOBREP\." = "SOBREPONER"; "CAL\." = "CALADORA"; "INYEC\." = "INYECCION"
}
$TILDES = @{
  "METALICA" = "METÁLICA"; "METALICO" = "METÁLICO"; "PLASTICA" = "PLÁSTICA"; "PLASTICO" = "PLÁSTICO"
  "ELECTRICO" = "ELÉCTRICO"; "ELECTRICA" = "ELÉCTRICA"; "ELECTRICAS" = "ELÉCTRICAS"; "HIDRAULICO" = "HIDRÁULICO"
  "HIDRAULICA" = "HIDRÁULICA"; "HIDRAULICOS" = "HIDRÁULICOS"; "VALVULA" = "VÁLVULA"; "CERAMICO" = "CERÁMICO"; "CERAMICA" = "CERÁMICA"
  "TERMICO" = "TÉRMICO"; "ACUSTICO" = "ACÚSTICO"; "GALON" = "GALÓN"; "UNION" = "UNIÓN"; "REDUCCION" = "REDUCCIÓN"
  "CONEXION" = "CONEXIÓN"; "INSPECCION" = "INSPECCIÓN"; "DERIVACION" = "DERIVACIÓN"; "CAÑERIA" = "CAÑERÍA"
  "INALAMBRICO" = "INALÁMBRICO"; "AUTOMATICO" = "AUTOMÁTICO"; "AUTOMATICA" = "AUTOMÁTICA"; "LAPIZ" = "LÁPIZ"
  "MAQUINA" = "MÁQUINA"; "SINTETICO" = "SINTÉTICO"; "OLEO" = "ÓLEO"; "MARMOL" = "MÁRMOL"; "INSTALACION" = "INSTALACIÓN"
  "REPARACION" = "REPARACIÓN"; "RETENCION" = "RETENCIÓN"; "COMBINACION" = "COMBINACIÓN"; "PRESION" = "PRESIÓN"
  "COMBUSTION" = "COMBUSTIÓN"; "SEPTICA" = "SÉPTICA"; "MAGNETICA" = "MAGNÉTICA"; "ESTANDAR" = "ESTÁNDAR"
  "AGUARRAS" = "AGUARRÁS"; "CAFE" = "CAFÉ"; "CAMARA" = "CÁMARA"; "NEUMATICO" = "NEUMÁTICO"; "EXCENTRICO" = "EXCÉNTRICO"
  "ANGULO" = "ÁNGULO"; "POLIN" = "POLÍN"; "SIMPLISIMA" = "SIMPLÍSIMA"; "MONOFASICO" = "MONOFÁSICO"; "MONOFASICA" = "MONOFÁSICA"
  "SIFON" = "SIFÓN"; "DESAGUE" = "DESAGÜE"; "CAPUCHON" = "CAPUCHÓN"; "HIDROFUGAS" = "HIDRÓFUGAS"; "GEOLOGOS" = "GEÓLOGOS"
  "SILLON" = "SILLÓN"; "PANAMA" = "PANAMÁ"; "CARBONILEO" = "CARBONÍLEO"; "FUNCION" = "FUNCIÓN"; "TEFLON" = "TEFLÓN"
  "RAPIDO" = "RÁPIDO"; "TERMOFUSION" = "TERMOFUSIÓN"; "JARDIN" = "JARDÍN"; "MASCARA" = "MÁSCARA"; "AUDIFONOS" = "AUDÍFONOS"
  "BOLON" = "BOLÓN"; "LAMPARA" = "LÁMPARA"; "PORTALAMPARA" = "PORTALÁMPARA"; "PLAFON" = "PLAFÓN"; "TUBERIAS" = "TUBERÍAS"
  "TUBERIA" = "TUBERÍA"; "TAPON" = "TAPÓN"; "PORTON" = "PORTÓN"; "GUIAS" = "GUÍAS"; "DANES" = "DANÉS"; "RUSTICA" = "RÚSTICA"
  "ARIDOS" = "ÁRIDOS"; "BIDON" = "BIDÓN"; "INYECCION" = "INYECCIÓN"; "VOLCANITA" = "VOLCANITA"; "ESTAÑO" = "ESTAÑO"
  "ELECTROGALVANIZADA" = "ELECTROGALVANIZADA"; "DIAMANTADO" = "DIAMANTADO"; "AISLACION" = "AISLACIÓN"; "MEDIACAÑAS" = "MEDIACAÑAS"
  "CORREDERA" = "CORREDERA"; "PIEZ." = "PIEZAS"; "FAC." = "FACHADAS"; "OXID." = "ÓXIDO"; "CONCR." = "CONCRETO"; "MAD." = "MADERA"
  "DISTR." = "DISTRIBUCIÓN"; "HORIZ." = "HORIZONTAL"; "AMER." = "AMERICANO"; "INDUS." = "INDUSTRIAL"; "CUAD." = "CUADRADA"
}
$SIGLAS = @("PVC","PPR","OSB","LED","WC","SDS","THN","HI","HE","SS","S/S","XPS","DIN","KVA","IPV","HP","RVK","KV","MEC","TPI",
            "TORX","EDR","STD","XP","AC","PET","M","L","XL","XXL","HI-HI","HE-HE","HI-HE","SS-HE","SS-HI","CTT-1","EMOS","ST.","ENR.","Y/O")
$MARCAS_PALABRA = @{
  "SIKA" = "Sika"; "SIKAFLEX" = "Sikaflex"; "MASISA" = "Masisa"; "ECOPLAC" = "Ecoplac"; "PERMANIT" = "Permanit"; "VOLCANITA" = "Volcanita"
  "AISLAPOL" = "Aislapol"; "FISITERM" = "Fisiterm"; "BIOTECH" = "Biotech"; "CERELUXE" = "Cereluxe"; "CERESTEIN" = "Cerestein"
  "ACRIZINC" = "Acrizinc"; "CARBONÍLEO" = "Carboníleo"; "LINOLIN" = "Linolin"; "DUFLEX" = "Duflex"; "MOTTO" = "Motto"
  "URSUS" = "Ursus"; "ECOSOL" = "Ecosol"; "ACMA" = "Acma"; "PROVIDUS" = "Providus"; "PANAMÁ" = "Panamá"; "WELCOME" = "Welcome"
  "HELIJARDIN" = "Helijardin"; "STORZ" = "Storz"; "REGIO" = "Regio"; "LOA" = "Loa"; "SIMPLÍSIMA" = "Simplísima"
  "ESMARPANEL" = "Esmarpanel"; "DUCO" = "Duco"; "METALCON" = "Metalcon"; "GOTITA" = "Gotita"; "BANANA" = "Banana"; "BOAT" = "Boat"
  "AUTO-PUMP" = "Auto-Pump"; "STEIN" = "Stein"; "EMOS" = "EMOS"; "PLANSA" = "plansa"
}
$UNIDAD_MEDIDA = '^[\(\d.,/\-"x]*\d[\d.,/\-"x]*(MM|CM|MTS?|MTRS?|LTS|LTRS|LITROS|KLS|KG|KILOS?|W|WT|WTS|V|VOL|VLTS|GRS|ML|CC|LB|OZ|G|DB|LT)\.?\)?$'

function Limpiar-Espacios([string]$s) { return (($s -replace '\s+', ' ').Trim()) }

function Corregir([string]$s) {
  $t = Limpiar-Espacios $s.ToUpperInvariant()
  foreach ($k in $ERRATAS.Keys) { $t = [regex]::Replace($t, "(?<![\p{L}])$k(?![\p{L}])", $ERRATAS[$k]) }
  return $t
}

function Formatear-Token([string]$tok) {
  if ($tok -eq "") { return $tok }
  if ($SIGLAS -contains $tok) { return $tok }
  $sinPunto = $tok.TrimEnd('.', ',')
  if ($TILDES.ContainsKey($tok)) { $tok = $TILDES[$tok]; $sinPunto = $tok.TrimEnd('.', ',') }
  elseif ($TILDES.ContainsKey($sinPunto)) { $tok = $TILDES[$sinPunto] + $tok.Substring($sinPunto.Length); $sinPunto = $TILDES[$sinPunto] }
  if ($tok -match '\d') {
    if ($tok -match $UNIDAD_MEDIDA) { return $tok.ToLowerInvariant() }
    return $tok
  }
  if ($MARCAS_PALABRA.ContainsKey($sinPunto)) { return $MARCAS_PALABRA[$sinPunto] + $tok.Substring($sinPunto.Length) }
  if ($SIGLAS -contains $sinPunto) { return $tok }
  # Palabras con / o - (p. ej. P/REJA, C/BLANCO): cada parte por separado.
  if ($tok -match '[/\-]' -and $tok.Length -gt 1) {
    $partes = [regex]::Split($tok, '([/\-])')
    return (($partes | ForEach-Object { if ($_ -match '^[/\-]$') { $_ } else { Formatear-Token $_ } }) -join '')
  }
  return $tok.ToLowerInvariant()
}

function Formatear([string]$s, [bool]$mayusculaInicial = $true) {
  $t = Corregir $s
  if ($t -eq "" -or $t -eq "-") { return "" }
  $tokens = $t.Split(' ') | ForEach-Object { Formatear-Token $_ }
  $r = ($tokens -join ' ')
  $r = $r -replace ' ,', ','
  if ($mayusculaInicial -and $r.Length -gt 0) { $r = $r.Substring(0, 1).ToUpperInvariant() + $r.Substring(1) }
  return $r
}

function Marca([string]$nombre, [string]$detalle, [string]$cat) {
  $t = "$nombre $detalle".ToUpperInvariant()
  if ($t -match '\bSIKA') { return "Sika" }
  if ($t -match 'GOTITA') { return "La Gotita" }
  if ($t -match 'BANANA BOAT') { return "Banana Boat" }
  if ($t -match 'MASISA') { return "Masisa" }
  if ($t -match '\bACMA\b') { return "Acma" }
  if ($t -match 'DHP483|HR2230') { return "Makita" }
  if ($t -match 'GST75|GHO ?26|GSB 18') { return "Bosch" }
  if ($cat -eq "Herramientas varias" -and $detalle.ToUpperInvariant() -match '^T[A-Z]{1,4}\d') { return "Total" }
  return ""
}

function Unidad([string]$nombre, [string]$detalle, [string]$cat, [double]$precio) {
  $n = $nombre.ToUpperInvariant(); $d = $detalle.ToUpperInvariant(); $t = "$n $d"
  if ($cat -eq "Áridos y cemento") { if ($n -match 'CEMENTO') { return "saco" } else { return "m³" } }
  if ($t -match '25 KILOS' -and $n -match 'PEGAMENTO (CERAMICO|PORCELANATO)|^YESO') { return "saco" }
  if ($n -match 'CAJAS? 25|CAJA 25') { return "caja" }
  if ($n -match 'BOLSA KL') { return "bolsa" }
  if ($n -match '\(1 ?KILO\)|\(KILO\)') { return "kg" }
  if ($n -match '\(25 ?KILOS\)') { return "rollo" }
  if ($n -match '^FIERRO (LISO|ESTRIADO)') { return "barra" }
  if ($n -match ' MTS\.?$' -or $d -match 'X ?MT$' -or $n -match '^MALLA RACHEL') { return "metro" }
  if ($t -match '100 ?MTS|100 ?MTRS|500 ?MTRS|25 MTS|50 ?MTS|350 ?MTS|ROLLO') { if ($precio -ge 4000 -or $precio -eq 0) { return "rollo" } else { return "metro" } }
  if ($n -match '^CALECO|^CABLE') { return "metro" }
  if ($t -match 'TINETA') { return "tineta" }
  if ($t -match 'BIDON') { return "bidón" }
  if ($t -match 'GALON') { return "galón" }
  if ($t -match '\bLITRO\b' -and $cat -eq "Pinturas") { return "litro" }
  if ($cat -eq "Maderas y tableros" -and $n -match 'ESTRUCTURAL|TERCIADO|OSB|MASISA|VULCANITA|VOLCANITA|PERMANIT|BASE CERAMICA|SIMPLISIMA|ESMARPANEL') { return "plancha" }
  if ($n -match '^ZINC|^POLICARBONATO|^POLICARBNATO') { return "plancha" }
  if ($cat -in @("Perfiles de acero", "Metalcon")) { return "tira" }
  if ($n -match '^TUBO PVC|^TUBERIA PPR|^CONDUIT|^CUNDUIT') { return "tira" }
  return "unidad"
}

function Json([string]$s) { return '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' }

# ---------- Lectura ----------
$filas = Get-Content -Encoding UTF8 $Tsv
$categoria = $null; $seccion = $null
$contador = @{}
$productos = New-Object System.Collections.Generic.List[object]
$avisos = New-Object System.Collections.Generic.List[string]

foreach ($linea in $filas) {
  $cel = $linea.Split("`t")
  $fila = [int]$cel[0]
  if ($fila -lt 4) { continue }
  $A = if ($cel.Count -gt 1) { Limpiar-Espacios $cel[1] } else { "" }
  $B = if ($cel.Count -gt 2) { Limpiar-Espacios $cel[2] } else { "" }
  $C = if ($cel.Count -gt 3) { $cel[3].Trim() } else { "" }
  $D = if ($cel.Count -gt 4) { $cel[4].Trim() } else { "" }
  $E = if ($cel.Count -gt 5) { $cel[5].Trim() } else { "" }
  if ($A -eq "") { continue }
  if ($A -match '^TOTAL NETO') { break }

  if ($CAMBIOS_FILA.ContainsKey($fila)) { $seccion = $CAMBIOS_FILA[$fila]; $categoria = $seccion.cat }

  if ($B -eq "" -and $C -eq "" -and $D -eq "") {
    $clave = $A.ToUpperInvariant()
    if ($SECCIONES.ContainsKey($clave)) { $seccion = $SECCIONES[$clave]; $categoria = $seccion.cat; continue }
    $avisos.Add("Fila ${fila}: «$A» no tiene stock ni precio; se omitió.")
    continue
  }

  $nombre = Formatear $A
  $sinTildes = (Corregir $A)
  if ($seccion.sufijo -and $sinTildes -notmatch $seccion.clave) { $nombre = "$nombre $($seccion.sufijo)" }
  $detalle = Formatear $B
  # En áridos la columna dice la unidad (M2, BOLSA), no una característica.
  if ($categoria -eq "Áridos y cemento" -and $B.ToUpperInvariant() -match '^(M2|M3|BOLSA)$') { $detalle = "" }
  $stock = 0.0; if ($C -ne "") { $stock = [double]::Parse($C, [Globalization.CultureInfo]::InvariantCulture) }
  $precio = 0.0; if ($D -ne "") { $precio = [math]::Round([double]::Parse($D, [Globalization.CultureInfo]::InvariantCulture)) }

  $pref = $PREFIJOS[$categoria]
  if (-not $pref) { throw "Sin prefijo para la categoría «$categoria» (fila $fila)" }
  $contador[$pref] = 1 + [int]$contador[$pref]
  $codigo = "{0}-{1:000}" -f $pref, $contador[$pref]

  $marca = Marca $A $B $categoria
  $unidad = Unidad (Corregir $A) (Corregir $B) $categoria $precio

  if ($precio -le 0) { $avisos.Add("Fila ${fila} ($codigo): «$nombre $detalle» no tiene precio.") }
  if ($E -ne "" -and $precio -gt 0 -and $stock -gt 0) {
    $total = [double]::Parse($E, [Globalization.CultureInfo]::InvariantCulture)
    $esperado = $stock * $precio
    if ([math]::Abs($total - $esperado) -gt [math]::Max(2, 0.02 * $esperado)) {
      $avisos.Add(("Fila ${fila} ($codigo): «$nombre $detalle»: stock {0} × precio {1} = {2:N0}, pero el Excel dice TOTAL {3:N0}." -f $stock, $precio, $esperado, $total))
    }
  }
  if ($A.ToUpperInvariant() -match '^(ARENA|GRAVA|GRAVILLA|REVUELTO|BASE ESTABILIZADA|BOLON)$' -and $B -eq "M2") {
    $avisos.Add("Fila ${fila} ($codigo): «$nombre» dice M2; se cargó como m³.")
  }

  $productos.Add([pscustomobject]@{
    codigo = $codigo; nombre = $nombre; detalle = $detalle; marca = $marca; categoria = $categoria
    unidad = $unidad; precio = $precio; stock = $stock; fila = $fila
  })
}

# Nombres repetidos (posibles marcas distintas).
$productos | Group-Object { "$($_.nombre)|$($_.detalle)" } | Where-Object Count -gt 1 | ForEach-Object {
  $cods = ($_.Group | ForEach-Object { "$($_.codigo) ($('{0:N0}' -f $_.precio))" }) -join ", "
  $avisos.Add("Repetido: «$($_.Group[0].nombre) $($_.Group[0].detalle)» aparece $($_.Count) veces: $cods. ¿Son marcas distintas?")
}

# ---------- Salida ----------
$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("// Catálogo real, generado desde «INVENTARIO AÑO 2025.xlsx» con herramientas/importar-inventario.ps1.")
[void]$sb.AppendLine("// Precio = columna NETO del Excel, tomada como precio final al cliente (se corrige después en la app).")
[void]$sb.AppendLine("// Si cambia CATALOGO_VERSION, cada equipo descarta sus ediciones locales y parte de esta lista.")
[void]$sb.AppendLine("window.CATALOGO_VERSION = $(Json $Version);")
[void]$sb.AppendLine("window.PRODUCTOS = [")
foreach ($p in $productos) {
  $stockTxt = ([double]$p.stock).ToString([Globalization.CultureInfo]::InvariantCulture)
  $partes = @(
    "codigo: $(Json $p.codigo)", "nombre: $(Json $p.nombre)", "detalle: $(Json $p.detalle)", "marca: $(Json $p.marca)",
    "categoria: $(Json $p.categoria)", "unidad: $(Json $p.unidad)", "precio: $([int]$p.precio)", "stock: $stockTxt", "stock_minimo: 0"
  )
  [void]$sb.AppendLine("  { " + ($partes -join ", ") + " },")
}
[void]$sb.AppendLine("];")
[System.IO.File]::WriteAllText($Salida, $sb.ToString(), (New-Object System.Text.UTF8Encoding $false))

if ($Revisar) {
  $md = New-Object System.Text.StringBuilder
  [void]$md.AppendLine("# Inventario: puntos a revisar")
  [void]$md.AppendLine("")
  [void]$md.AppendLine("Generado al cargar el Excel en la app. Ninguno impide usarla: se corrigen desde la ficha de cada producto con **Editar**.")
  [void]$md.AppendLine("")
  $grupos = [ordered]@{
    "Sin precio" = { $_ -match 'no tiene precio' }
    "Unidad de los áridos" = { $_ -match 'se cargó como m³' }
    "Productos repetidos (¿marcas distintas?)" = { $_ -match '^Repetido' }
    "Stock × precio no calza con el TOTAL del Excel (puede estar mal el stock o el precio)" = { $_ -match 'pero el Excel dice TOTAL' }
    "Otros" = { $_ -notmatch 'no tiene precio|se cargó como m³|^Repetido|pero el Excel dice TOTAL' }
  }
  foreach ($titulo in $grupos.Keys) {
    $lista = @($avisos | Where-Object $grupos[$titulo])
    if (-not $lista.Count) { continue }
    [void]$md.AppendLine("## $titulo ($($lista.Count))")
    [void]$md.AppendLine("")
    foreach ($a in $lista) { [void]$md.AppendLine("- $a") }
    [void]$md.AppendLine("")
  }
  [System.IO.File]::WriteAllText($Revisar, $md.ToString(), (New-Object System.Text.UTF8Encoding $false))
}

"Productos: $($productos.Count) · Avisos: $($avisos.Count)"
$productos | Group-Object categoria | ForEach-Object { "  {0,-32} {1}" -f $_.Name, $_.Count }
