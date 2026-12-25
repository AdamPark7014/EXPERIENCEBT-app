using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;

namespace Ebt
{
    public partial class Ventana : Window
    {
        const double AltoBoleto = 292; // lo que recorre el boleto para esconderse completo en la impresora
        const string TrazoListo = "M5,12.6 L10,17.4 L19.2,7";
        const string TrazoOjo = "M12,4 L21,19.5 H3 Z M12,10.2 V14 M12,16.8 V16.9";
        const string TrazoQuitar = "M4.5,7 H19.5 M9.5,7 V4.5 H14.5 V7 M6.5,7 L7.4,19.5 H16.6 L17.5,7 M10.3,11 V15.6 M13.7,11 V15.6";

        static readonly bool Taquilla = Motor.Clave == "taquilla";
        // Quien pidió a Windows menos movimiento ve los mismos pasos sin animación.
        readonly bool movimiento = SystemParameters.ClientAreaAnimation;
        readonly DispatcherTimer consejos = new DispatcherTimer { Interval = TimeSpan.FromSeconds(5) };
        readonly string[] textosConsejo =
        {
            "Con F11 la aplicación ocupa toda la pantalla, sin nada que distraiga.",
            "Tu impresora se elige y se prueba en «Esta computadora», arriba a la derecha.",
            Taquilla ? "Puede abrirse sola al encender la computadora: actívalo en «Esta computadora»." : "Si tu evento tiene su propio panel, pon su dirección en «Esta computadora».",
        };
        int consejo;
        Instalada previa;
        bool trabajando;
        double meta, visible;
        Action si, no;

        public UIElement Pantalla { get; private set; }
        public UIElement Dibujo => Marco;

        public Ventana()
        {
            InitializeComponent();
            Title = Motor.EsInstalador ? "Instalar " + Motor.Nombre : "Quitar " + Motor.Nombre;
            PonerColores();
            PonerTema(TemaDeWindows());
            previa = Motor.Buscar();
            Carpeta.Text = previa?.Carpeta ?? Motor.CarpetaInicial(false);
            consejos.Tick += (s, e) => SiguienteConsejo();
            CompositionTarget.Rendering += AlDibujar;
            MouseLeftButtonDown += (s, e) => { if (e.ButtonState == MouseButtonState.Pressed) DragMove(); };
            KeyDown += (s, e) => { if (e.Key == Key.Escape && !trabajando) Close(); };
            Closing += (s, e) => { if (trabajando) e.Cancel = true; };
            Loaded += (s, e) => Destello(0.5);
            if (Motor.EsInstalador) Inicio(); else PreguntarQuitar();
        }

        // ------------------------------------------------------------ colores y tema

        static Color C(string hex) => (Color)ColorConverter.ConvertFromString(hex);
        static Brush Dos(string a, string b) => new LinearGradientBrush(C(a), C(b), new Point(0, 0), new Point(1, 1));

        void PonerColores()
        {
            string a = Taquilla ? "#0F9D6B" : "#4B45E0", b = Taquilla ? "#1769D2" : "#B0359F";
            Resources["Color"] = new LinearGradientBrush(C(a), C(b), new Point(0, 0.5), new Point(1, 0.5));
            Resources["MosaicoA"] = Taquilla ? Dos("#19B37D", "#0B8557") : Dos("#6A64F5", "#4038CF");
            Resources["MosaicoB"] = Taquilla ? Dos("#2E8BF0", "#1558BC") : Dos("#9A55EE", "#7030C4");
            Resources["MosaicoC"] = Taquilla ? Dos("#7A6BF2", "#5140CC") : Dos("#DA4FB6", "#AB2A8B");
            Resources["HazA"] = Haz(a);
            Resources["HazB"] = Haz(b);
            Resources["PisoA"] = Piso(a);
            Resources["PisoB"] = Piso(b);
        }

        static Brush Haz(string c)
        {
            var k = C(c);
            return new LinearGradientBrush(Color.FromArgb(120, k.R, k.G, k.B), Color.FromArgb(0, k.R, k.G, k.B), new Point(0.5, 0), new Point(0.5, 0.95));
        }

        static Brush Piso(string c)
        {
            var k = C(c);
            var r = new RadialGradientBrush(Color.FromArgb(170, k.R, k.G, k.B), Color.FromArgb(0, k.R, k.G, k.B));
            r.GradientStops.Insert(1, new GradientStop(Color.FromArgb(70, k.R, k.G, k.B), 0.5));
            return r;
        }

        static bool TemaDeWindows()
        {
            var v = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
            return !(v is int n) || n != 0;
        }

        public void PonerTema(bool claro)
        {
            void P(string k, string v) => Resources[k] = new SolidColorBrush(C(v));
            P("Fondo", claro ? "#FFFFFF" : "#121318");
            P("Texto", claro ? "#0D0E12" : "#F5F5F7");
            P("Suave", claro ? "#5A5E69" : "#A9ADB9");
            P("Plano", claro ? "#F0F1F4" : "#22242C");
            P("Error", claro ? "#B3261E" : "#FF9A94");
        }

        // ------------------------------------------------------------ pantallas

        void Mostrar(UIElement cual)
        {
            foreach (UIElement p in new UIElement[] { Bienvenida, Opciones, Avance, Mensaje }) p.Visibility = p == cual ? Visibility.Visible : Visibility.Collapsed;
            Pantalla = cual;
            consejos.IsEnabled = cual == Avance;
            BotonCerrar.IsEnabled = !trabajando;
            BotonCerrar.Opacity = trabajando ? 0.3 : 1;
            if (!movimiento) return;
            cual.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(220)));
        }

        public void Inicio()
        {
            var actualiza = previa != null && previa.Version < Motor.Version;
            var igual = previa != null && previa.Version == Motor.Version;
            BienvenidaTitulo.Text = actualiza ? $"Actualiza tu {Motor.Corto}" : Motor.Corto;
            BienvenidaTexto.Text = actualiza ? $"Tienes la versión {previa.Version} y esta es la {Motor.Version}. Tu sesión y tu impresora se quedan como están."
                : igual ? "Ya está en esta computadora. Vuelve a instalarla si algo no funciona bien; tu sesión y tu impresora se quedan como están."
                : Taquilla ? "Vende en mostrador, imprime el boleto y cierra tu turno, todo en una ventana."
                : "Eventos, ventas, clientes y accesos de ExperienceBT, en una ventana propia.";
            BotonInstalar.Content = BotonInstalarOpciones.Content = actualiza ? "Actualizar" : igual ? "Volver a instalar" : "Instalar";
            // Al actualizar se respeta dónde y para quién quedó.
            BotonOpciones.Visibility = previa == null ? Visibility.Visible : Visibility.Collapsed;
            Pie.Text = $"Versión {Motor.Version}";
            IrA(1);
            Mostrar(Bienvenida);
            if (previa != null && previa.Version > Motor.Version)
                Decir(TrazoOjo, false, "Ya tienes una versión más nueva", $"En esta computadora está la {previa.Version} y este instalador trae la {Motor.Version}. No hace falta instalar nada.",
                    "Abrir " + Motor.Corto, () => { Motor.Abrir(); Close(); }, "Cerrar", Close);
        }

        void Decir(string trazo, bool bien, string titulo, string texto, string botonSi, Action alSi, string botonNo, Action alNo)
        {
            MensajeTrazo.Data = Geometry.Parse(trazo);
            MensajeMosaico.Background = bien ? Dos("#1DB584", "#0B8557") : trazo == TrazoQuitar ? Dos("#F0605A", "#C22F3B") : Dos("#F6A23A", "#D9711B");
            MensajeTitulo.Text = titulo;
            MensajeTexto.Text = texto;
            MensajeSi.Content = botonSi;
            MensajeNo.Content = botonNo;
            MensajeNo.Visibility = botonNo == null ? Visibility.Collapsed : Visibility.Visible;
            BorrarDatos.Visibility = Visibility.Collapsed;
            si = alSi;
            no = alNo;
            var borra = trazo == TrazoQuitar;
            MensajeSi.Resources.Remove("Color");
            if (borra) MensajeSi.Resources["Color"] = new SolidColorBrush(C("#C9353B"));
            Mostrar(Mensaje);
            // Enter nunca borra nada por accidente.
            (borra ? MensajeNo : MensajeSi).Focus();
        }

        void AlOpciones(object s, RoutedEventArgs e) { Mostrar(Opciones); RevisarCarpeta(); }
        void AlInicio(object s, RoutedEventArgs e) => Mostrar(Bienvenida);
        void AlSi(object s, RoutedEventArgs e) => si?.Invoke();
        void AlNo(object s, RoutedEventArgs e) => no?.Invoke();
        void AlCerrar(object s, RoutedEventArgs e) => Close();
        void AlMinimizar(object s, RoutedEventArgs e) => WindowState = WindowState.Minimized;

        // ------------------------------------------------------------ opciones

        bool carpetaPropia;

        void AlCambiarQuien(object s, RoutedEventArgs e)
        {
            if (!IsInitialized || carpetaPropia || Carpeta == null) return;
            Carpeta.Text = Motor.CarpetaInicial(Todos.IsChecked == true);
            carpetaPropia = false;
            RevisarCarpeta();
        }

        void AlEscribirCarpeta(object s, System.Windows.Controls.TextChangedEventArgs e)
        {
            if (Carpeta.IsKeyboardFocused) carpetaPropia = true;
            if (AvisoCarpeta != null) RevisarCarpeta();
        }

        void AlCambiarCarpeta(object s, RoutedEventArgs e)
        {
            using (var d = new CarpetaDialogo())
            {
                var elegida = d.Elegir(this, "¿Dónde la instalamos?");
                if (elegida == null) return;
                carpetaPropia = true;
                Carpeta.Text = Motor.RevisarCarpeta(elegida, false, out _) ?? elegida;
            }
        }

        string RevisarCarpeta()
        {
            var ruta = Motor.RevisarCarpeta(Carpeta.Text, Todos.IsChecked == true, out var error);
            AvisoCarpeta.Text = error ?? (string.Equals(ruta, Carpeta.Text.Trim(), StringComparison.OrdinalIgnoreCase) ? "Ocupa 320 MB." : "Quedará en " + ruta);
            AvisoCarpeta.SetResourceReference(System.Windows.Controls.TextBlock.ForegroundProperty, error == null ? "Suave" : "Error");
            CajaCarpeta.SetResourceReference(System.Windows.Controls.Border.BorderBrushProperty, error == null ? "Plano" : "Error");
            BotonInstalarOpciones.IsEnabled = error == null;
            BotonInstalarOpciones.Opacity = error == null ? 1 : 0.45;
            return ruta;
        }

        // ------------------------------------------------------------ instalar

        void AlInstalar(object s, RoutedEventArgs e) => _ = Instalar();

        async Task Instalar()
        {
            string ruta = null;
            var todos = previa?.ParaTodos ?? Todos.IsChecked == true;
            if (previa == null)
            {
                ruta = RevisarCarpeta();
                if (ruta == null) { Mostrar(Opciones); return; }
            }
            if (Motor.EstaAbierta()) { PedirCerrar(() => _ = Instalar(), Inicio); return; }
            await Trabajar(previa == null ? "Instalando" : "Actualizando", true, a => Motor.Instalar(ruta, todos, a),
                () => Decir(TrazoListo, true, previa == null ? "Todo listo" : "Quedó al día",
                    Taquilla ? "Abre tu turno con tu cuenta de cajero. La encuentras en el escritorio y en el menú Inicio." : "Entra con tu correo de trabajo. La encuentras en el escritorio y en el menú Inicio.",
                    "Abrir " + Motor.Corto, () => { Motor.Abrir(); Close(); }, "Cerrar", Close),
                () => _ = Instalar(), Inicio);
        }

        void PedirCerrar(Action seguir, Action regresar) =>
            Decir(TrazoOjo, false, $"{Motor.Corto} está abierta",
                Taquilla ? "Hay que cerrarla para seguir. Si tienes una venta a medias, termínala antes." : "Hay que cerrarla para seguir. Guarda lo que estés haciendo.",
                "Cerrarla y seguir", async () =>
                {
                    MensajeSi.IsEnabled = false;
                    var cerro = await Motor.Cerrar();
                    MensajeSi.IsEnabled = true;
                    if (cerro) seguir();
                    else MensajeTexto.Text = "Sigue abierta. Ve a su ventana, termina lo que tengas pendiente y ciérrala; luego vuelve aquí.";
                }, "Regresar", regresar);

        async Task Trabajar(string titulo, bool sale, Func<IProgress<double>, Task> tarea, Action alFinal, Action otraVez, Action regresar)
        {
            trabajando = true;
            AvanceTitulo.Text = titulo;
            Consejo.Visibility = sale ? Visibility.Visible : Visibility.Collapsed;
            ConsejoTexto.Text = textosConsejo[consejo];
            meta = visible = 0;
            Paso(0, sale);
            Mostrar(Avance);
            Encender(true);
            // El boleto entra a la impresora y sale al ritmo real de la instalación. Al quitar, es al revés.
            if (sale) await Mover(0, 420);
            boletoSale = sale;
            boletoSigue = true;
            try
            {
                await tarea(new Progress<double>(p => { meta = Math.Max(meta, p); }));
                meta = 1;
                while (visible < 0.999) await Task.Delay(30);
                await Task.Delay(movimiento ? 350 : 0);
                Terminar();
                if (sale) Cortar();
                alFinal();
            }
            catch (Aviso a)
            {
                Terminar();
                IrA(1);
                Decir(TrazoOjo, false, a.Titulo, a.Message, "Intentar de nuevo", otraVez, "Regresar", regresar);
            }
            catch (Exception ex)
            {
                Terminar();
                IrA(1);
                Decir(TrazoOjo, false, "Algo no salió bien", "Intenta de nuevo. Si vuelve a pasar, manda este texto a soporte: " + ex.Message, "Intentar de nuevo", otraVez, "Regresar", regresar);
            }
        }

        void Terminar()
        {
            trabajando = boletoSigue = false;
            Encender(false);
        }

        void Encender(bool si)
        {
            var a = new DoubleAnimation(si ? 1 : 0, TimeSpan.FromMilliseconds(movimiento ? 350 : 0));
            LuzRanura.BeginAnimation(OpacityProperty, a);
            Sombra.BeginAnimation(OpacityProperty, a);
        }

        bool boletoSigue, boletoSale;

        /// <summary>El número y la barra alcanzan el avance real sin brincos.</summary>
        void AlDibujar(object s, EventArgs e)
        {
            if (!trabajando || !boletoSigue) return;
            visible = movimiento ? visible + (meta - visible) * 0.09 : meta;
            if (meta - visible < 0.0008) visible = meta;
            Pintar(visible);
        }

        void Pintar(double v)
        {
            Porcentaje.Text = $"{Math.Floor(v * 100 + 0.001):0} %";
            Barra.Width = Math.Max(10, Riel.ActualWidth * v);
            Paso(v, boletoSale);
            IrA(boletoSale ? v : 1 - v);
        }

        void Paso(double v, bool sale) => AvancePaso.Text = !sale ? "Quitando los archivos de esta computadora"
            : v < 0.2 ? "Preparando los archivos" : v < 0.9 ? "Copiando la aplicación" : "Creando tus accesos directos";

        void SiguienteConsejo()
        {
            consejo = (consejo + 1) % textosConsejo.Length;
            ConsejoTexto.Text = textosConsejo[consejo];
            if (movimiento) ConsejoTexto.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(400)));
        }

        // ------------------------------------------------------------ boleto

        /// <summary>1 = afuera completo, 0 = adentro de la impresora.</summary>
        void IrA(double v)
        {
            Salida.BeginAnimation(TranslateTransform.YProperty, null);
            Giro.BeginAnimation(RotateTransform.AngleProperty, null);
            Giro.Angle = 0;
            Salida.Y = -AltoBoleto * (1 - v);
        }

        async Task Mover(double v, int ms)
        {
            if (movimiento)
            {
                Salida.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(-AltoBoleto * (1 - v), TimeSpan.FromMilliseconds(ms)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseInOut } });
                await Task.Delay(ms);
            }
            IrA(v);
        }

        /// <summary>Terminó de imprimirse: se corta, cae un poco y queda de lado.</summary>
        void Cortar()
        {
            const double angulo = -7, cae = 12;
            if (movimiento)
            {
                var suelta = new BackEase { Amplitude = 0.9, EasingMode = EasingMode.EaseOut };
                var dura = TimeSpan.FromMilliseconds(620);
                Giro.BeginAnimation(RotateTransform.AngleProperty, new DoubleAnimation(0, angulo, dura) { EasingFunction = suelta });
                Salida.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimation(0, cae, dura) { EasingFunction = suelta });
                Destello(0.35);
                return;
            }
            Giro.Angle = angulo;
            Salida.Y = cae;
        }

        void Destello(double espera)
        {
            if (!movimiento) return;
            Brillo.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(-30, 62, TimeSpan.FromMilliseconds(1300)) { BeginTime = TimeSpan.FromSeconds(espera), EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut } });
        }

        // ------------------------------------------------------------ quitar

        public void PreguntarQuitar()
        {
            IrA(1);
            if (previa == null)
            {
                Decir(TrazoListo, true, "Ya no está instalada", $"{Motor.Nombre} no está en esta computadora.", "Cerrar", Close, null, null);
                return;
            }
            Decir(TrazoQuitar, false, $"¿Quitar {Motor.Corto}?", "Solo se borra de esta computadora. Tus ventas y tu cuenta siguen en ExperienceBT, y puedes volver a instalarla cuando quieras.",
                "Quitar", () => _ = Quitar(), "Conservarla", Close);
            BorrarDatos.Visibility = Visibility.Visible;
        }

        async Task Quitar()
        {
            if (Motor.EstaAbierta()) { PedirCerrar(() => _ = Quitar(), PreguntarQuitar); return; }
            await Trabajar("Quitando", false, a => Motor.Quitar(previa, BorrarDatos.IsChecked == true, a),
                () => Decir(TrazoListo, true, "Ya se quitó", $"{Motor.Nombre} ya no está en esta computadora.", "Cerrar", Close, null, null),
                () => _ = Quitar(), PreguntarQuitar);
        }

        // ------------------------------------------------------------ para revisar el diseño

        /// <summary>Pone una pantalla con datos de muestra, sin instalar nada. Solo la usa la prueba.</summary>
        public void Muestra(string cual)
        {
            previa = null;
            switch (cual)
            {
                case "bienvenida": Inicio(); break;
                case "actualizar": IrA(1); previa = new Instalada { Version = new Version(0, 9, 4), Carpeta = Motor.CarpetaInicial(false) }; Inicio(); previa = null; break;
                case "opciones": Inicio(); Mostrar(Opciones); RevisarCarpeta(); break;
                case "opciones-error": Mostrar(Opciones); Carpeta.Text = "mis cosas"; RevisarCarpeta(); break;
                case "avance": AvanceTitulo.Text = "Instalando"; ConsejoTexto.Text = textosConsejo[1]; Consejo.Visibility = Visibility.Visible; Encender(true); boletoSale = true; Mostrar(Avance); UpdateLayout(); Pintar(0.62); break;
                case "listo": Encender(false); IrA(1); Cortar(); Decir(TrazoListo, true, "Todo listo", Taquilla ? "Abre tu turno con tu cuenta de cajero. La encuentras en el escritorio y en el menú Inicio." : "Entra con tu correo de trabajo. La encuentras en el escritorio y en el menú Inicio.", "Abrir " + Motor.Corto, null, "Cerrar", null); break;
                case "abierta": PedirCerrar(null, null); break;
                case "error": Decir(TrazoOjo, false, "Falta el permiso de Windows", "Cuando es para todos, Windows pide el permiso de un administrador. Intenta de nuevo y toca «Sí», o regresa y elige «Solo yo» en Opciones.", "Intentar de nuevo", null, "Regresar", null); break;
                case "quitar": previa = new Instalada(); PreguntarQuitar(); previa = null; break;
            }
        }

        public void Refrescar() => previa = Motor.Buscar();
        public string TituloActual => Pantalla == Mensaje ? MensajeTitulo.Text : Pantalla == Avance ? AvanceTitulo.Text : Pantalla == Opciones ? "Opciones" : BienvenidaTitulo.Text;
        public System.Windows.Controls.Button BotonActual => Pantalla == Mensaje ? MensajeSi : Pantalla == Opciones ? BotonInstalarOpciones : BotonInstalar;
    }
}
