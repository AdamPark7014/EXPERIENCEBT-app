using System;
using System.Linq;
using System.Windows;

namespace Ebt
{
    public partial class App : Application
    {
        protected override async void OnStartup(StartupEventArgs e)
        {
            base.OnStartup(e);
            if (Motor.EsInstalador && e.Args.Contains("/S"))
            {
                ShutdownMode = ShutdownMode.OnExplicitShutdown;
                Shutdown(await Motor.Callado(e.Args));
                return;
            }
            if (Motor.Mudarse(e.Args)) { Shutdown(); return; }
            var ventana = new Ventana();
            MainWindow = ventana;
            ventana.Show();
            var prueba = e.Args.FirstOrDefault(a => a.StartsWith("/prueba=", StringComparison.Ordinal));
            if (prueba != null) Shutdown(await new Prueba(ventana, prueba.Substring(8), e.Args).Correr());
        }
    }
}
