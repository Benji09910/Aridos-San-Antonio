param([string]$Dir, [string]$Hoja = "sheet1", [string]$Salida)
# Convierte una hoja de un .xlsx descomprimido en TSV (valores calculados).
$ns = @{ s = "http://schemas.openxmlformats.org/spreadsheetml/2006/main" }
[xml]$ss = Get-Content -Raw -Encoding UTF8 (Join-Path $Dir "xl\sharedStrings.xml")
$strings = @()
foreach ($si in $ss.sst.si) {
  if ($si.t -ne $null) {
    if ($si.t -is [string]) { $strings += $si.t } else { $strings += $si.t.'#text' }
  } else {
    $txt = ""
    foreach ($r in $si.r) { if ($r.t -is [string]) { $txt += $r.t } else { $txt += $r.t.'#text' } }
    $strings += $txt
  }
}
[xml]$sh = Get-Content -Raw -Encoding UTF8 (Join-Path $Dir "xl\worksheets\$Hoja.xml")
function ColIdx([string]$ref) {
  $letras = ($ref -replace '[0-9]', '')
  $n = 0
  foreach ($c in $letras.ToCharArray()) { $n = $n * 26 + ([int][char]$c - 64) }
  return $n
}
$lineas = New-Object System.Collections.Generic.List[string]
foreach ($row in $sh.worksheet.sheetData.row) {
  $vals = @{}
  $max = 0
  foreach ($c in $row.c) {
    $i = ColIdx $c.r
    if ($i -gt $max) { $max = $i }
    $v = $c.v
    if ($c.t -eq "s" -and $v -ne $null) { $v = $strings[[int]$v] }
    elseif ($c.t -eq "inlineStr") { $v = $c.is.t }
    $vals[$i] = "$v" -replace "`t", " " -replace "`r?`n", " | "
  }
  $celdas = @()
  for ($k = 1; $k -le $max; $k++) { if ($vals.ContainsKey($k)) { $celdas += $vals[$k] } else { $celdas += "" } }
  $lineas.Add(("{0}`t{1}" -f $row.r, ($celdas -join "`t")))
}
[System.IO.File]::WriteAllLines($Salida, $lineas, (New-Object System.Text.UTF8Encoding $false))
"filas: $($lineas.Count)"
