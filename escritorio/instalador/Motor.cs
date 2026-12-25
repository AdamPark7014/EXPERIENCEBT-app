using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace Ebt
{
    /// <summary>Un problema que la persona puede entender y resolver.</summary>
    public class Aviso : Exception
    {
        public Aviso(string titulo, string detalle) : base(detalle) { Titulo = titulo; }
        public string Titulo { get; }
    }

    public class Instalada
    {
        public Version Version;
        public string Carpeta;
        public string Desinstalador;
        public bool ParaTodos;
    }

    /// <summary>Lo que hace la ventana por debajo: corre el paquete (NSIS) en silencio y mide su avance real.</summary>
    public static class Motor
    {
        static readonly Assembly Yo = Assembly.GetExecutingAssembly();
        static string Dato(string clave) => Yo.GetCustomAttributes<AssemblyMetadataAttribute>().First(a => a.Key == clave).Value;

        public static readonly string Clave = Dato("Clave");
        public static readonly string Corto = Dato("Corto");
        public static readonly string Nombre = "ExperienceBT " + Corto;
        public static readonly Version Version = Tres(Yo.GetName().Version);
        public static bool EsInstalador => Yo.GetManifestResourceNames().Contains("carga");

        // Lo que pesa ya instalada, con holgura para el paquete temporal.
        const long EspacioMinimo = 750L * 1024 * 1024;
        // Lo que escribe el paquete en disco de principio a fin; medido en Windows 11. Solo mueve la barra.
        const double BytesDelPaquete = 890e6;

        static Version Tres(Version v) => new Version(v.Major, v.Minor, Math.Max(0, v.Build));

        public static Instalada Buscar()
        {
            foreach (var raiz in new[] { RegistryHive.CurrentUser, RegistryHive.LocalMachine })
            {
                using (var hive = RegistryKey.OpenBaseKey(raiz, RegistryView.Registry64))
                using (var lista = hive.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall"))
                {
                    if (lista == null) continue;
                    foreach (var id in lista.GetSubKeyNames())
                    using (var k = lista.OpenSubKey(id))
                    {
                        if (k == null || (k.GetValue("DisplayName") as string) != Nombre) continue;
                        var partes = ((k.GetValue("UninstallString") as string) ?? "").Split('"');
                        if (partes.Length < 2 || !File.Exists(partes[1])) continue;
                        Version.TryParse(k.GetValue("DisplayVersion") as string, out var v);
                        return new Instalada
                        {
                            Version = v ?? new Version(0, 0, 0),
                            Carpeta = Path.GetDirectoryName(partes[1]),
                            Desinstalador = partes[1],
                            ParaTodos = raiz == RegistryHive.LocalMachine,
                        };
                    }
                }
            }
            return null;
        }

        public static string CarpetaInicial(bool todos) => Path.Combine(
            todos ? Environment.GetEnvironmentVariable("ProgramW6432") ?? Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles)
                  : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs"),
            Nombre);

        public static string Ejecutable(string carpeta) => Path.Combine(carpeta, Nombre + ".exe");

        // ------------------------------------------------------------ aplicación abierta

        static Process[] Abiertos() => Process.GetProcessesByName(Nombre);
        public static bool EstaAbierta() => Abiertos().Length > 0;

        /// <summary>Le pide cerrarse como si la persona tocara la X, para que la taquilla pregunte si hay una venta a medias.</summary>
        public static async Task<bool> Cerrar()
        {
            foreach (var p in Abiertos())
                try { if (p.MainWindowHandle != IntPtr.Zero) p.CloseMainWindow(); } catch (InvalidOperationException) { }
            for (var i = 0; i < 40 && EstaAbierta(); i++) await Task.Delay(250);
            return !EstaAbierta();
        }

        // ------------------------------------------------------------ instalar

        [StructLayout(LayoutKind.Sequential)]
        struct Io { public ulong R, W, O, RB, WB, OB; }
        [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetProcessIoCounters(IntPtr h, out Io io);

        /// <summary>Lo que escribe la persona a una ruta usable, o el motivo por el que no lo es.</summary>
        public static string RevisarCarpeta(string texto, bool todos, out string error)
        {
            error = null;
            string ruta;
            try
            {
                ruta = Path.GetFullPath(Environment.ExpandEnvironmentVariables((texto ?? "").Trim().Trim('"')));
                if (!Path.IsPathRooted(texto.Trim().Trim('"')) || ruta.StartsWith(@"\\")) throw new ArgumentException();
            }
            catch (Exception)
            {
                error = @"Escribe la carpeta completa, como C:\ExperienceBT";
                return null;
            }
            // Al actualizar se vacía la carpeta: siempre una propia, nunca una con cosas de la persona.
            if (!string.Equals(Path.GetFileName(ruta.TrimEnd('\\')), Nombre, StringComparison.OrdinalIgnoreCase)) ruta = Path.Combine(ruta, Nombre);
            try
            {
                var disco = new DriveInfo(Path.GetPathRoot(ruta));
                if (!disco.IsReady || disco.DriveType == DriveType.CDRom) error = "Ese disco no está disponible";
                else if (disco.AvailableFreeSpace < EspacioMinimo)
                    error = $"Hacen falta {EspacioMinimo / 1048576} MB y en {disco.Name} quedan {disco.AvailableFreeSpace / 1048576} MB";
            }
            catch (Exception) { error = "Ese disco no está disponible"; }
            return error == null ? ruta : null;
        }

        public static async Task Instalar(string carpeta, bool todos, IProgress<double> avance)
        {
            var temporal = Path.Combine(Path.GetTempPath(), "ExperienceBT-" + Guid.NewGuid().ToString("N").Substring(0, 8));
            var paquete = Path.Combine(temporal, "paquete.exe");
            try
            {
                Directory.CreateDirectory(temporal);
                await Task.Run(() => Desempacar(paquete, p => avance.Report(p * 0.2)));
                var argumentos = $"/S {(todos ? "/allusers" : "/currentuser")}" + (carpeta == null ? "" : $" /D={carpeta}");
                var codigo = await Correr(paquete, argumentos, todos, w => avance.Report(0.2 + 0.78 * w));
                if (codigo != 0)
                    throw new Aviso("No se pudo instalar", $"Windows detuvo la instalación (código {codigo}). Cierra otros programas e intenta de nuevo; si sigue igual, manda ese código a soporte.");
                var quedo = Buscar();
                if (quedo == null || !File.Exists(Ejecutable(quedo.Carpeta)))
                    throw new Aviso("No se pudo instalar", "Los archivos no quedaron en su lugar. Puede que el antivirus los haya bloqueado: permítelos e intenta de nuevo.");
                avance.Report(1);
            }
            catch (IOException e)
            {
                throw new Aviso("No se pudo instalar", "No se pudieron escribir los archivos. Revisa que haya espacio en el disco e intenta de nuevo. " + e.Message);
            }
            catch (UnauthorizedAccessException)
            {
                throw new Aviso("No se pudo instalar", "Tu usuario no puede escribir en esa carpeta. Elige otra en Opciones.");
            }
            finally
            {
                try { Directory.Delete(temporal, true); } catch (Exception) { /* lo limpia Windows */ }
            }
        }

        static void Desempacar(string destino, Action<double> avance)
        {
            using (var de = Yo.GetManifestResourceStream("carga"))
            using (var a = File.Create(destino))
            {
                var bufer = new byte[1 << 20];
                int n;
                while ((n = de.Read(bufer, 0, bufer.Length)) > 0)
                {
                    a.Write(bufer, 0, n);
                    avance((double)de.Position / de.Length);
                }
            }
        }

        static async Task<int> Correr(string archivo, string argumentos, bool elevar, Action<double> avance)
        {
            Process p;
            try
            {
                p = Process.Start(new ProcessStartInfo(archivo, argumentos) { UseShellExecute = true, Verb = elevar ? "runas" : "" });
            }
            catch (Win32Exception e) when (e.NativeErrorCode == 1223)
            {
                throw new Aviso("Falta el permiso de Windows", "Cuando es para todos, Windows pide el permiso de un administrador. Intenta de nuevo y toca «Sí», o regresa y elige «Solo yo» en Opciones.");
            }
            catch (Win32Exception e)
            {
                throw new Aviso("Windows no dejó abrir el instalador", "Puede que el antivirus lo haya bloqueado: permítelo e intenta de nuevo. " + e.Message);
            }
            using (p)
            {
                var reloj = Stopwatch.StartNew();
                while (!p.HasExited)
                {
                    // El paquete pasa sus primeros segundos revisando la computadora sin escribir nada: esa parte avanza con el
                    // tiempo y el resto con lo que de verdad se escribe. Con permisos de administrador Windows puede no decirlo.
                    var t = reloj.Elapsed.TotalSeconds;
                    var w = Leer(p, out var bytes) ? 0.35 * (1 - Math.Exp(-t / 6)) + 0.65 * Math.Min(1, bytes / BytesDelPaquete) : 1 - Math.Exp(-t / 12);
                    avance(Math.Min(0.99, w));
                    await Task.Delay(80);
                }
                if (Leer(p, out var total)) UltimosBytes = total;
                return p.ExitCode;
            }
        }

        public static double UltimosBytes;

        static bool Leer(Process p, out double bytes)
        {
            bytes = 0;
            try
            {
                if (!GetProcessIoCounters(p.Handle, out var io)) return false;
                bytes = io.WB;
                return true;
            }
            catch (Exception) { return false; }
        }

        public static void Abrir()
        {
            var i = Buscar();
            if (i != null) Process.Start(new ProcessStartInfo(Ejecutable(i.Carpeta)) { UseShellExecute = true });
        }

        // ------------------------------------------------------------ quitar

        public static async Task Quitar(Instalada i, bool datos, IProgress<double> avance)
        {
            await Correr(i.Desinstalador, "/S " + (i.ParaTodos ? "/allusers" : "/currentuser"), i.ParaTodos, w => avance.Report(w * 0.2));
            // El desinstalador se copia a otra carpeta y sigue desde ahí: terminó cuando ya no están los archivos.
            var archivos = 0;
            for (var n = 0; n < 300; n++)
            {
                var quedan = Contar(i.Carpeta);
                archivos = Math.Max(archivos, quedan);
                if (!File.Exists(i.Desinstalador) && !File.Exists(Ejecutable(i.Carpeta))) break;
                avance.Report(0.2 + 0.75 * (1 - (double)quedan / Math.Max(1, archivos)));
                await Task.Delay(150);
            }
            if (File.Exists(Ejecutable(i.Carpeta)))
                throw new Aviso("No se pudo quitar", "Algo sigue usando los archivos. Cierra la aplicación e intenta de nuevo.");
            if (datos)
            {
                var carpeta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "ExperienceBT", Clave == "taquilla" ? "Taquilla" : "Administracion");
                try { if (Directory.Exists(carpeta)) await Task.Run(() => Directory.Delete(carpeta, true)); } catch (Exception) { /* queda para la próxima */ }
            }
            avance.Report(1);
        }

        static int Contar(string carpeta)
        {
            try { return Directory.EnumerateFiles(carpeta, "*", SearchOption.AllDirectories).Count(); } catch (Exception) { return 0; }
        }

        /// <summary>El desinstalador vive en la carpeta que se va a borrar: se pasa a otra y se vuelve a abrir.</summary>
        public static bool Mudarse(string[] args)
        {
            var aqui = Yo.Location;
            if (EsInstalador || args.Contains("/mudado")) return false;
            var i = Buscar();
            if (i == null || !aqui.StartsWith(i.Carpeta + "\\", StringComparison.OrdinalIgnoreCase)) return false;
            var carpeta = Path.Combine(Path.GetTempPath(), "ExperienceBT-Desinstalar");
            Directory.CreateDirectory(carpeta);
            var copia = Path.Combine(carpeta, Clave + "-" + Guid.NewGuid().ToString("N").Substring(0, 6) + ".exe");
            File.Copy(aqui, copia, true);
            Process.Start(new ProcessStartInfo(copia, string.Join(" ", args.Concat(new[] { "/mudado" }).Select(a => "\"" + a + "\""))) { UseShellExecute = true, WorkingDirectory = carpeta });
            return true;
        }

        /// <summary>Instalación sin ventana para quien administra muchas computadoras: Instalador.exe /S [/allusers]</summary>
        public static async Task<int> Callado(string[] args)
        {
            try
            {
                var previa = Buscar();
                var todos = previa?.ParaTodos ?? args.Contains("/allusers");
                await Instalar(null, todos, new Progress<double>());
                return 0;
            }
            catch (Aviso) { return 1; }
        }
    }
}
