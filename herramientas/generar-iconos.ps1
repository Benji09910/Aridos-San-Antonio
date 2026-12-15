# Genera los íconos PNG de la app (Android, iPhone y pestaña) en la carpeta iconos/.
# Dibuja el emblema de la empresa (el mismo del símbolo #emblema de index.html y de
# iconos/favicon-v2.svg): "A" amarilla con un cargador frontal, sobre el azul de la empresa.
# Uso (desde la carpeta del proyecto):
#   powershell -ExecutionPolicy Bypass -File herramientas\generar-iconos.ps1
param([string]$Salida = (Join-Path $PSScriptRoot "..\iconos"))

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Salida | Out-Null

$azul = [System.Drawing.ColorTranslator]::FromHtml("#1f4aa8")
$azulClaro = [System.Drawing.ColorTranslator]::FromHtml("#2a5bc6")
$amarillo = [System.Drawing.ColorTranslator]::FromHtml("#f4a937")

# Piezas del emblema en un cuadro de 32 x 32 (copiadas del SVG).
$letraA = @(@(1, 30), @(12.5, 3), @(19, 3), @(30.5, 30), @(23.3, 30), @(15.7, 11.6), @(8.2, 30))
$piezas = @(
  @(@(3.2, 6.4), @(8.6, 5.2), @(9.6, 10.3), @(5, 11.6)),          # pala
  @(@(8.2, 8.3), @(15.6, 14.2), @(14.2, 16.4), @(7.2, 10.6)),     # brazo
  @(@(12.6, 15.2), @(23.8, 15.2), @(25.4, 22.6), @(11.2, 22.6)),  # cuerpo
  @(@(15.2, 15.2), @(15.2, 10.6), @(21.8, 10.6), @(23.2, 15.2))   # cabina
)
$ruedas = @(@(14.2, 25.3), @(22.8, 25.3))
$ventana = @(@(16.6, 11.8), @(21, 11.8), @(21.9, 14.8), @(16.6, 14.8))

function Nuevo-Icono([int]$tam, [string]$archivo, [bool]$redondeado, [double]$escala) {
  $bmp = New-Object System.Drawing.Bitmap $tam, $tam
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $rect = New-Object System.Drawing.RectangleF 0, 0, $tam, $tam
  $fondo = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, $azulClaro, $azul, 90
  if ($redondeado) {
    $r = $tam * 7 / 32
    $ruta = New-Object System.Drawing.Drawing2D.GraphicsPath
    $ruta.AddArc(0, 0, 2 * $r, 2 * $r, 180, 90)
    $ruta.AddArc($tam - 2 * $r, 0, 2 * $r, 2 * $r, 270, 90)
    $ruta.AddArc($tam - 2 * $r, $tam - 2 * $r, 2 * $r, 2 * $r, 0, 90)
    $ruta.AddArc(0, $tam - 2 * $r, 2 * $r, 2 * $r, 90, 90)
    $ruta.CloseFigure()
    $g.FillPath($fondo, $ruta)
  } else {
    $g.FillRectangle($fondo, $rect)
  }

  # Cuadro de 32 x 32 escalado y centrado (el emblema ocupa de y=3 a y=30).
  $k = $tam / 32 * $escala
  $dx = ($tam - 32 * $k) / 2
  $dy = ($tam - 27 * $k) / 2 - 3 * $k
  $P = { param($p) New-Object System.Drawing.PointF ($dx + $p[0] * $k), ($dy + $p[1] * $k) }

  $rellenoA = New-Object System.Drawing.SolidBrush $amarillo
  $rellenoB = New-Object System.Drawing.SolidBrush $azul
  $borde = New-Object System.Drawing.Pen $azul, ([single](1.1 * $k))
  $borde.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

  $g.FillPolygon($rellenoA, [System.Drawing.PointF[]]($letraA | ForEach-Object { & $P $_ }))
  foreach ($pieza in $piezas) {
    $pts = [System.Drawing.PointF[]]($pieza | ForEach-Object { & $P $_ })
    $g.FillPolygon($rellenoA, $pts); $g.DrawPolygon($borde, $pts)
  }
  foreach ($c in $ruedas) {
    $o = & $P $c
    $g.FillEllipse($rellenoA, $o.X - 3.3 * $k, $o.Y - 3.3 * $k, 6.6 * $k, 6.6 * $k)
    $g.DrawEllipse($borde, $o.X - 3.3 * $k, $o.Y - 3.3 * $k, 6.6 * $k, 6.6 * $k)
    $g.FillEllipse($rellenoB, $o.X - 1.1 * $k, $o.Y - 1.1 * $k, 2.2 * $k, 2.2 * $k)
  }
  $g.FillPolygon($rellenoB, [System.Drawing.PointF[]]($ventana | ForEach-Object { & $P $_ }))

  $bmp.Save((Join-Path $Salida $archivo), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  "  $archivo ($tam px)"
}

"Íconos en $Salida"
Nuevo-Icono 192 "icono-192-v2.png" $true 0.8
Nuevo-Icono 512 "icono-512-v2.png" $true 0.8
Nuevo-Icono 512 "icono-maskable-512-v2.png" $false 0.6   # Android recorta en círculo o gota
Nuevo-Icono 180 "apple-touch-icon-v2.png" $false 0.72    # iPhone redondea las esquinas solo
Nuevo-Icono 32 "favicon-32-v2.png" $true 0.86
