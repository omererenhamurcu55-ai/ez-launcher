Add-Type -AssemblyName System.Drawing
$root = $args[0]
$iconPath = $args[1]
$src = [System.Drawing.Image]::FromFile($iconPath)
$sizes = @{ 'mdpi' = 48; 'hdpi' = 72; 'xhdpi' = 96; 'xxhdpi' = 144; 'xxxhdpi' = 192 }

function New-Canvas([int]$w, [int]$h) {
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    return @($bmp, $g)
}

function Draw-Round([System.Drawing.Graphics]$g, [System.Drawing.Image]$img, [int]$x, [int]$y, [int]$s) {
    $brush = New-Object System.Drawing.Drawing2D.GraphicsPath
    $brush.AddEllipse($x, $y, $s, $s)
    $g.SetClip($brush)
    $g.DrawImage($img, $x, $y, $s, $s)
    $g.ResetClip()
}

foreach ($k in $sizes.Keys) {
    $dir = Join-Path $root "res\mipmap-$k"
    if (!(Test-Path $dir)) { continue }
    $s = $sizes[$k]
    # Legacy ikon (kare)
    $c = New-Canvas $s $s
    $c[1].DrawImage($src, 0, 0, $s, $s)
    $c[1].Dispose()
    $c[0].Save((Join-Path $dir 'ic_launcher.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $c[0].Dispose()
    # Legacy yuvarlak ikon
    $c = New-Canvas $s $s
    Draw-Round $c[1] $src 0 0 $s
    $c[1].Dispose()
    $c[0].Save((Join-Path $dir 'ic_launcher_round.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $c[0].Dispose()
    # Adaptive foreground: 108dp tuval, %62 güvenli alan
    $fs = [int]($s * 1.5)
    $inner = [int]($fs * 0.62)
    $off = [int](($fs - $inner) / 2)
    $c = New-Canvas $fs $fs
    $c[1].DrawImage($src, $off, $off, $inner, $inner)
    $c[1].Dispose()
    $c[0].Save((Join-Path $dir 'ic_launcher_foreground.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $c[0].Dispose()
}
$src.Dispose()
'icons updated'
