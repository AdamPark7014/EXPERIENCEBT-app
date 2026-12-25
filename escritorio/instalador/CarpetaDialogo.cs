using System;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace Ebt
{
    /// <summary>El selector de carpetas moderno de Windows (WPF en .NET Framework no lo trae).</summary>
    sealed class CarpetaDialogo : IDisposable
    {
        [ComImport, Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7")] class Dialogo { }

        [ComImport, Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IDialogo
        {
            [PreserveSig] int Show(IntPtr dueno);
            void SetFileTypes(uint n, IntPtr t); void SetFileTypeIndex(uint i); void GetFileTypeIndex(out uint i);
            void Advise(IntPtr e, out uint c); void Unadvise(uint c);
            void SetOptions(uint o); void GetOptions(out uint o);
            void SetDefaultFolder(IElemento e); void SetFolder(IElemento e); void GetFolder(out IElemento e); void GetCurrentSelection(out IElemento e);
            void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string n); void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string n);
            void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string t);
            void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string t); void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string t);
            void GetResult(out IElemento e);
        }

        [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IElemento
        {
            void BindToHandler(IntPtr b, ref Guid h, ref Guid r, out IntPtr p); void GetParent(out IElemento p);
            void GetDisplayName(uint tipo, [MarshalAs(UnmanagedType.LPWStr)] out string nombre);
        }

        readonly IDialogo d = (IDialogo)new Dialogo();

        public string Elegir(Window dueno, string titulo)
        {
            d.SetOptions(0x20 | 0x40 | 0x800); // carpetas, solo de esta computadora, que exista
            d.SetTitle(titulo);
            d.SetOkButtonLabel("Elegir");
            if (d.Show(new WindowInteropHelper(dueno).Handle) != 0) return null;
            d.GetResult(out var e);
            e.GetDisplayName(0x80058000, out var ruta);
            return ruta;
        }

        public void Dispose() => Marshal.ReleaseComObject(d);
    }
}
