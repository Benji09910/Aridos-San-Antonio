# Genera js/competencia.js a partir de las referencias de tiendas grandes revisadas a mano.
# Entrada (texto, una por línea):  CODIGO|cantidad_pack|precio_tienda|enlace|nombre en la tienda|nota opcional
#   - cantidad_pack: unidades que trae el producto de la tienda (1 si es unitario).
#   - enlace: número de artículo de Sodimac, o el enlace completo (easy.cl, construmart.cl…);
#     la tienda se deduce del enlace.
#   - el precio que se guarda es por NUESTRA unidad: precio_tienda / cantidad_pack.
#   - la nota opcional marca la referencia como «otro formato» (sin % de diferencia).
# Si el precio por unidad es muy distinto al nuestro (menos de 0,15× o más de 2,5×),
# también se marca como «no comparable»: suele ser otro formato o tamaño. Ojo: nuestros precios
# del inventario son NETO (sin IVA) y los de las tiendas llevan IVA; por eso la mayoría sale bajo.
# Si un código aparece dos veces, vale la última línea.
param(
  [Parameter(Mandatory)][string[]]$Referencias,   # uno o más archivos; si un código se repite, vale el último
  [Parameter(Mandatory)][string]$Productos,
  [Parameter(Mandatory)][string]$Salida,
  [string]$Fecha = (Get-Date -Format "yyyy-MM-dd")
)
$ErrorActionPreference = "Stop"

$precios = @{}
foreach ($l in Get-Content -Encoding UTF8 $Productos) {
  $m = [regex]::Match($l, 'codigo: "([^"]+)".*?precio: (\d+)')
  if ($m.Success) { $precios[$m.Groups[1].Value] = [double]$m.Groups[2].Value }
}

function Json([string]$s) { return '"' + ($s -replace '\\', '\\' -replace '"', '\"') + '"' }

function Tienda([string]$url) {
  if ($url -match 'easy\.cl') { return "Easy" }
  if ($url -match 'construmart\.cl') { return "Construmart" }
  if ($url -match 'sodimac\.cl') { return "Sodimac" }
  return ([Uri]$url).Host -replace '^www\.', ''
}

$lineas = [ordered]@{}
$porTienda = @{}
$noComp = 0
foreach ($l in ($Referencias | ForEach-Object { Get-Content -Encoding UTF8 $_ })) {
  if ($l.Trim() -eq "" -or $l.StartsWith("#")) { continue }
  $c = $l.Split("|", 6)
  $cod = $c[0].Trim(); $pack = [double]$c[1]; $pT = [double]$c[2]; $ref = $c[3].Trim(); $nom = $c[4].Trim()
  $notaManual = if ($c.Count -ge 6) { $c[5].Trim() } else { "" }
  if (-not $precios.ContainsKey($cod)) { Write-Warning "Código desconocido: $cod"; continue }
  $url = if ($ref -match '^https?://') { $ref } else { "https://www.sodimac.cl/sodimac-cl/articulo/$ref" }
  $tienda = Tienda $url
  $unit = [math]::Round($pT / $pack)
  $nuestro = $precios[$cod]
  $comparable = $true
  $notas = @()
  if ($pack -gt 1) { $notas += ("pack de {0} a `${1:N0}" -f $pack, $pT).Replace(",", ".") }
  if ($notaManual) { $comparable = $false; $notas += $notaManual }
  elseif ($nuestro -gt 0) {
    $r = $nuestro / $unit
    if ($r -lt 0.15 -or $r -gt 2.5) { $comparable = $false; $notas += "precio muy distinto al nuestro: puede ser otro formato o tamaño, revisar" }
  }
  $nota = ($notas -join "; ")
  if ($nota) { $nota = $nota.Substring(0, 1).ToUpper() + $nota.Substring(1) + "." }
  $lineas[$cod] = @{ comparable = $comparable; tienda = $tienda; texto = ("  {0}: {{ tienda: {1}, nombre: {2}, precio: {3}, url: {4}, fecha: {5}, comparable: {6}, nota: {7} }}," -f (Json $cod), (Json $tienda), (Json $nom), $unit, (Json $url), (Json $Fecha), $comparable.ToString().ToLower(), (Json $nota)) }
}

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine("// Referencias de precio en tiendas grandes (Sodimac, Easy, Construmart), buscadas el $Fecha y revisadas a mano.")
[void]$sb.AppendLine("// Generado con herramientas/generar-competencia.ps1. Precio = por nuestra unidad (packs divididos).")
[void]$sb.AppendLine("// datos.js las agrega a los productos que no tienen referencia propia.")
[void]$sb.AppendLine("window.COMPETENCIA = {")
foreach ($e in $lineas.Values) {
  [void]$sb.AppendLine($e.texto)
  if (-not $e.comparable) { $noComp++ }
  $porTienda[$e.tienda] = 1 + [int]$porTienda[$e.tienda]
}
[void]$sb.AppendLine("};")
[IO.File]::WriteAllText($Salida, $sb.ToString(), (New-Object Text.UTF8Encoding $false))
"Referencias: $($lineas.Count) (no comparables: $noComp) · " + (($porTienda.GetEnumerator() | Sort-Object Name | ForEach-Object { "$($_.Name) $($_.Value)" }) -join ", ")
