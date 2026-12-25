using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Automation.Provider;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace Ebt
{
    /// <summary>
    /// La corre GitHub: «/prueba=carpeta /muestras» dibuja todas las pantallas en claro y oscuro sin instalar nada;
    /// «/prueba=carpeta» toca los botones de verdad, de principio a fin.
    /// </summary>
    class Prueba
    {
        readonly Ventana v;
        readonly string carpeta;
        readonly string[] args;

        public Prueba(Ventana v, string carpeta, string[] args) { this.v = v; this.carpeta = carpeta; this.args = args; }

        public async Task<int> Correr()
        {
            Directory.CreateDirectory(carpeta);
            try
            {
                if (args.Contains("/muestras"))
                {
                    foreach (var claro in new[] { true, false })
                    {
                        v.PonerTema(claro);
                        foreach (var p in new[] { "bienvenida", "opciones", "opciones-error", "avance", "listo", "actualizar", "abierta", "error", "quitar" })
                        {
                            v.Muestra(p);
                            await Task.Delay(p == "listo" ? 1900 : 450);
                            Foto($"{p}-{(claro ? "claro" : "oscuro")}");
                        }
                    }
                    return 0;
                }
                await Task.Delay(2500);
                Foto("vivo-1");
                Anotar("empieza: " + v.TituloActual);
                Tocar();
                var limite = DateTime.Now.AddMinutes(3);
                var fotos = 0;
                while (DateTime.Now < limite)
                {
                    await Task.Delay(700);
                    if (v.TituloActual.EndsWith("ando")) { Anotar(v.Porcentaje.Text); if (fotos++ % 5 == 1) Foto("vivo-2-" + fotos); continue; }
                    break;
                }
                await Task.Delay(1500);
                Foto("vivo-3");
                Anotar($"termina: {v.TituloActual} · bytes del paquete {Motor.UltimosBytes:0}");
                return new[] { "Todo listo", "Quedó al día", "Ya se quitó" }.Contains(v.TituloActual) ? 0 : 1;
            }
            catch (Exception e) { Anotar(e.ToString()); return 2; }
        }

        void Tocar() => ((IInvokeProvider)new ButtonAutomationPeer(v.BotonActual)).Invoke();
        void Anotar(string t) => File.AppendAllText(Path.Combine(carpeta, "ventana.log"), $"{DateTime.Now:HH:mm:ss.f} {t}\r\n");

        void Foto(string nombre)
        {
            var g = (FrameworkElement)VisualTreeHelper.GetParent(v.Dibujo);
            v.UpdateLayout();
            const double e = 2;
            var mapa = new RenderTargetBitmap((int)(v.ActualWidth * e), (int)(v.ActualHeight * e), 96 * e, 96 * e, PixelFormats.Pbgra32);
            mapa.Render((Visual)v.Content);
            var png = new PngBitmapEncoder();
            png.Frames.Add(BitmapFrame.Create(mapa));
            using (var a = File.Create(Path.Combine(carpeta, nombre + ".png"))) png.Save(a);
        }
    }
}
