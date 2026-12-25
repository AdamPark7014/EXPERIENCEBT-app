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
| `construir.js`, `recursos/asistente.nsh` | Instalador (NSIS, en español) |

```
npm ci && npm test
npm run taquilla              # en desarrollo; EBT_DIRECCION=http://localhost:3002/ abre la página local
EBT_PRODUCTO=taquilla npm run instalador
```

**Publicar una versión:** subir `version` en `package.json`, commit a `main` y correr «Escritorio · instaladores de
Windows» en GitHub con «publicar». Las computadoras la bajan solas en las siguientes 4 horas.

**Sin firma todavía:** Windows muestra «Windows protegió su PC» la primera vez (Más información → Ejecutar de todas
formas). Se quita con un certificado de firma de código a nombre de la empresa.
