#Requires -Version 5.1
<#
.SYNOPSIS
  Imprime una etiqueta de prueba en una impresora Windows (p. ej. Brother QL-800).
.DESCRIPTION
  Usado por tools/print-bridge. No hardcodea tenants: PRINTER_NAME + tamaño vienen por args.
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$PrinterName,

  [Parameter(Mandatory = $true)]
  [string]$Title,

  [string]$Body = '',

  [string]$Footer = '',

  # Hundredths of mm (Windows Print Schema / PaperSize.Width units): 62mm = 6200
  [int]$WidthHmm = 6200,

  [int]$HeightHmm = 10000,

  # Optional PaperSize.PaperName match (ES: "62mm Cinta continua"; EN: "62mm Continuous")
  [string]$MediaName = '',

  # Optional full-bleed PNG path (preferred) or base64 (small labels only)
  [string]$PngPath = '',

  [string]$PngBase64 = ''
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.PrinterSettings.PrinterName = $PrinterName
if (-not $doc.PrinterSettings.IsValid) {
  throw "Impresora no válida o no instalada: $PrinterName"
}

$doc.DocumentName = 'ExperienceBT etiqueta'
$doc.OriginAtMargins = $false
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins 40, 40, 40, 40

$matched = $false
if ($MediaName) {
  foreach ($ps in $doc.PrinterSettings.PaperSizes) {
    if ($ps.PaperName -eq $MediaName -or $ps.PaperName -like "*$MediaName*") {
      $doc.DefaultPageSettings.PaperSize = $ps
      $matched = $true
      break
    }
  }
  # Cinta continua: match by width + "continua/continuous" if exact name missed
  if (-not $matched -and ($MediaName -match 'continua|continuous|62')) {
    foreach ($ps in $doc.PrinterSettings.PaperSizes) {
      $n = $ps.PaperName
      if ($n -match '62' -and $n -match 'continua|continuous|cinta') {
        $doc.DefaultPageSettings.PaperSize = $ps
        $matched = $true
        break
      }
    }
  }
}

if (-not $matched) {
  $best = $null
  $bestDelta = [int]::MaxValue
  foreach ($ps in $doc.PrinterSettings.PaperSizes) {
    $dw = [Math]::Abs($ps.Width - $WidthHmm)
    # Continuous rolls often report a huge/odd height — prefer width match
    $isCont = $ps.PaperName -match 'continua|continuous|cinta'
    $dh = if ($isCont) { [Math]::Min([Math]::Abs($ps.Height - $HeightHmm), 500) } else { [Math]::Abs($ps.Height - $HeightHmm) }
    $delta = $dw + $dh
    if ($isCont -and $dw -lt 200) { $delta = [Math]::Min($delta, $dw) }
    if ($delta -lt $bestDelta) {
      $bestDelta = $delta
      $best = $ps
    }
  }
  if ($best -and $bestDelta -lt 1200) {
    $doc.DefaultPageSettings.PaperSize = $best
    $matched = $true
  }
}

if (-not $matched) {
  # Custom size in hundredths of mm → PaperSize ctor wants hundredths of an inch.
  # 1 mm = 3.937 hundredths of inch ≈ 100/25.4
  $wIn = [int][Math]::Round($WidthHmm * 100.0 / 2540.0)
  $hIn = [int][Math]::Round($HeightHmm * 100.0 / 2540.0)
  $custom = New-Object System.Drawing.Printing.PaperSize('ExperienceLabel', $wIn, $hIn)
  $doc.DefaultPageSettings.PaperSize = $custom
}

$script:titleText = $Title
$script:bodyText = $Body
$script:footerText = $Footer
$script:pngImage = $null
$script:pngStream = $null

if ($PngPath -and (Test-Path -LiteralPath $PngPath)) {
  $script:pngImage = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $PngPath))
}
elseif ($PngBase64) {
  $raw = $PngBase64.Trim()
  if ($raw -match '^data:image/[^;]+;base64,(.+)$') {
    $raw = $Matches[1]
  }
  $bytes = [Convert]::FromBase64String($raw)
  $ms = New-Object System.IO.MemoryStream(,$bytes)
  $script:pngImage = [System.Drawing.Image]::FromStream($ms)
  $script:pngStream = $ms
}

$doc.add_PrintPage({
  param($sender, $e)

  if ($null -ne $script:pngImage) {
    # Full page (bleed) — PaperSize already forced to 62mm continuous
    $e.Graphics.DrawImage($script:pngImage, $e.PageBounds)
    $e.HasMorePages = $false
    return
  }

  $bounds = $e.MarginBounds
  if ($bounds.Width -le 0 -or $bounds.Height -le 0) {
    $bounds = $e.PageBounds
    $bounds = New-Object System.Drawing.Rectangle(
      ($bounds.X + 8), ($bounds.Y + 8),
      [Math]::Max(8, $bounds.Width - 16),
      [Math]::Max(8, $bounds.Height - 16)
    )
  }

  $y = $bounds.Top
  $brush = [System.Drawing.Brushes]::Black
  $fontTitle = New-Object System.Drawing.Font('Segoe UI', 11, [System.Drawing.FontStyle]::Bold)
  $fontBody = New-Object System.Drawing.Font('Segoe UI', 8, [System.Drawing.FontStyle]::Regular)
  $fontFoot = New-Object System.Drawing.Font('Consolas', 7, [System.Drawing.FontStyle]::Regular)

  try {
    $e.Graphics.DrawString($script:titleText, $fontTitle, $brush, $bounds.Left, $y)
    $y += [int]($fontTitle.GetHeight($e.Graphics) + 4)

    if ($script:bodyText) {
      foreach ($line in ($script:bodyText -split "`n")) {
        $e.Graphics.DrawString($line, $fontBody, $brush, $bounds.Left, $y)
        $y += [int]($fontBody.GetHeight($e.Graphics) + 1)
        if ($y -gt ($bounds.Bottom - 18)) { break }
      }
    }

    if ($script:footerText) {
      $fh = $fontFoot.GetHeight($e.Graphics)
      $e.Graphics.DrawString(
        $script:footerText,
        $fontFoot,
        $brush,
        $bounds.Left,
        [Math]::Max($y + 2, $bounds.Bottom - $fh - 2)
      )
    }
  }
  finally {
    $fontTitle.Dispose()
    $fontBody.Dispose()
    $fontFoot.Dispose()
  }

  $e.HasMorePages = $false
})

$paperName = $doc.DefaultPageSettings.PaperSize.PaperName
try {
  $doc.Print()
}
finally {
  $doc.Dispose()
  if ($null -ne $script:pngImage) { $script:pngImage.Dispose() }
  if ($null -ne $script:pngStream) { $script:pngStream.Dispose() }
}

Write-Output (@{
  ok = $true
  printer = $PrinterName
  paper = $paperName
  mode = $(if ($script:pngImage) { 'png' } else { 'text' })
} | ConvertTo-Json -Compress)
