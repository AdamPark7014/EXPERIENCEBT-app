param([Parameter(Mandatory = $true)][string]$Destino)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace Ebt -Name Dpi -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[void][Ebt.Dpi]::SetProcessDPIAware()
$b = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$i = New-Object Drawing.Bitmap $b.Width, $b.Height
$g = [Drawing.Graphics]::FromImage($i)
$g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size)
$i.Save($Destino, [Drawing.Imaging.ImageFormat]::Png)
