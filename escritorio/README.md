# ExperienceBT para Windows

Dos aplicaciones de escritorio con el mismo código: **Taquilla** y **Administración**. Abren las páginas de producción
en una ventana propia y agregan lo que un navegador no puede: impresión incluida, arranque con Windows, actualizaciones
solas y aviso cuando se va el internet. Un cambio en la taquilla o el panel web se ve aquí sin reinstalar nada.

| Archivo | Qué hace |
|---|---|
| `src/productos.js` | Nombre, dirección y qué páginas puede abrir cada aplicación |
| `src/main.js` | Ventana, navegación, permisos y atajos |
| `src/impresion.js` | Levanta `tools/print-bridge/server.mjs` dentro de la aplicación (puerto 9631 o el siguiente libre) |
| `src/actualizador.js` | Baja la versión nueva y espera a que la persona la instale |
| `instalador/` | La ventana de instalar, actualizar y quitar (WPF; no pide nada extra en Windows 10 y 11) |
| `construir.js`, `recursos/asistente.nsh` | El paquete NSIS que la ventana corre por debajo y que bajan las actualizaciones |
| `armar.js` | Junta todo en `salida/<producto>/ExperienceBT-<Producto>-Instalador.exe` |

```
npm ci && npm test
npm run taquilla              # en desarrollo; EBT_DIRECCION=http://localhost:3002/ abre la página local
EBT_PRODUCTO=taquilla npm run instalador
```

Para poner muchas computadoras sin tocar pantallas: `ExperienceBT-Taquilla-Instalador.exe /S` (con `/allusers` para todos
los usuarios, desde una consola de administrador).

Revisar el diseño: `…Instalador.exe /prueba=C:\capturas /muestras` guarda todas las pantallas en claro y oscuro.

**Publicar una versión:** subir `version` en `package.json` (y `npm install` para el candado), commit a `main` y correr «Escritorio · instaladores de
Windows» en GitHub con «publicar». Las computadoras la bajan solas en las siguientes 4 horas.

**Sin firma todavía:** Windows muestra «Windows protegió su PC» la primera vez (Más información → Ejecutar de todas
formas). Se quita con un certificado de firma de código a nombre de la empresa.
