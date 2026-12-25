#Requires -Version 5.1
# Manda un archivo de bytes (ESC/POS) tal cual a una impresora de Windows. Lo usa server.mjs en POST /print.
param(
  [Parameter(Mandatory = $true)][string]$PrinterName,
  [Parameter(Mandatory = $true)][string]$Path
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class EbtRaw {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DocInfo { public string Name; public string Output; public string DataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool OpenPrinterW(string name, out IntPtr handle, IntPtr defaults);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern int StartDocPrinterW(IntPtr handle, int level, [In] DocInfo info);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr handle, byte[] data, int count, out int written);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr handle);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr handle);
  public static void Send(string printer, byte[] data) {
    IntPtr h;
    if (!OpenPrinterW(printer, out h, IntPtr.Zero)) throw new Win32Exception();
    try {
      var doc = new DocInfo { Name = "ExperienceBT-Boleto", DataType = "RAW" };
      if (StartDocPrinterW(h, 1, doc) == 0) throw new Win32Exception();
      try {
        if (!StartPagePrinter(h)) throw new Win32Exception();
        int written;
        if (!WritePrinter(h, data, data.Length, out written)) throw new Win32Exception();
        if (written != data.Length) throw new Exception("La impresora no recibio el boleto completo.");
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@

try {
  $printer = Get-CimInstance Win32_Printer | Where-Object { $_.Name -eq $PrinterName } | Select-Object -First 1
  if (-not $printer) { throw "Windows no encuentra la impresora $PrinterName." }
  # Apagada, Windows guarda el boleto en cola y saldria mas tarde, repetido: mejor avisar ahora.
  if ($printer.WorkOffline) { throw "La impresora $PrinterName esta apagada o desconectada." }
  [EbtRaw]::Send($PrinterName, [IO.File]::ReadAllBytes($Path))
  exit 0
}
catch {
  [Console]::Error.WriteLine($_.Exception.Message)
  exit 1
}
