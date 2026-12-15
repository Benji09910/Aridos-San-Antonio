# Genera los íconos PNG de la app (Android, iPhone y pestaña) en la carpeta iconos/.
# Mismo dibujo que el logo de la página: cerro celeste sobre azul marino.
# Uso (desde la carpeta del proyecto):
#   powershell -ExecutionPolicy Bypass -File herramientas\generar-iconos.ps1
param([string]$Salida = (Join-Path $PSScriptRoot "..\iconos"))

Add-Type -AssemblyName System.Drawing
New-Item -ItemType Directory -Force $Salida | Out-Null

$azulClaro = [System.Drawing.ColorTranslator]::FromHtml("#16406f")
$azulOscuro = [System.Drawing.ColorTranslator]::FromHtml("#0b1f3a")
$celeste = [System.Drawing.ColorTranslator]::FromHtml("#7fd3fb")

# Cerro del logo, en coordenadas de un cuadro de 32 x 32.
$cerro = @(@(5, 23.5), @(13, 11), @(17.6, 17.6), @(20.2, 14.2), @(27, 23.5))

function Nuevo-Icono([int]$tam, [string]$archivo, [bool]$redondeado, [double]$escala) {
  $bmp = New-Object System.Drawing.Bitmap $tam, $tam
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $rect = New-Object System.Drawing.RectangleF 0, 0, $tam, $tam
  $fondo = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, $azulClaro, $azulOscuro, 90
  if ($redondeado) {
    $r = $tam * 9 / 32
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

  # El cerro se escala alrededor del centro (el ícono "maskable" lo achica para su zona segura).
  $puntos = foreach ($p in $cerro) {
    $x = (($p[0] - 16) * $escala + 16) * $tam / 32
    $y = (($p[1] - 17.25) * $escala + 15.9) * $tam / 32
    New-Object System.Drawing.PointF $x, $y
  }
  $g.FillPolygon((New-Object System.Drawing.SolidBrush $celeste), [System.Drawing.PointF[]]$puntos)

  $bmp.Save((Join-Path $Salida $archivo), [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
  "  $archivo ($tam px)"
}

"Íconos en $Salida"
Nuevo-Icono 192 "icono-192.png" $true 1.0
Nuevo-Icono 512 "icono-512.png" $true 1.0
Nuevo-Icono 512 "icono-maskable-512.png" $false 0.72   # Android recorta en círculo o gota
Nuevo-Icono 180 "apple-touch-icon.png" $false 0.85     # iPhone redondea las esquinas solo
Nuevo-Icono 32 "favicon-32.png" $true 1.0
