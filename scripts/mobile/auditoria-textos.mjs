// Pasa la tabla de nombres de la auditoria del panel a las dos apps.
// La fuente es labels.ts; tras cambiarla: node scripts/mobile/auditoria-textos.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const RAIZ = new URL('../../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), 'utf8');
const fuente = leer('apps/admin/app/(platform)/settings/audit/_lib/labels.ts');
const filas = [...fuente.matchAll(/^  '?([\w.]+)'?: \['([^']+)', '(\w+)'(, true)?\],/gm)]
  .map(([, clave, texto, tema, revisar]) => ({ clave: clave.toUpperCase(), texto, tema, revisar: Boolean(revisar) }));
if (filas.length < 100) throw new Error(`Solo se leyeron ${filas.length} acciones: cambio el formato de labels.ts`);

const repetidas = filas.map((f) => f.clave).filter((c, i, todas) => todas.indexOf(c) !== i);
if (repetidas.length) throw new Error(`Claves repetidas: ${repetidas.join(', ')}`);

const TEMA = { money: 'dinero', event: 'eventos', gate: 'puerta', people: 'cuentas', system: 'sistema' };
const AVISO = 'Generado por scripts/mobile/auditoria-textos.mjs desde el panel. No se edita a mano.';
const mayuscula = (s) => s[0].toUpperCase() + s.slice(1);

writeFileSync(new URL('apps/mobile-native/android/app/src/main/java/mx/experiencebt/mobile/ui/util/AuditoriaTextos.kt', RAIZ), `package mx.experiencebt.mobile.ui.util

// ${AVISO}

enum class TemaAuditoria { Dinero, Eventos, Puerta, Cuentas, Sistema }

class AccionAuditada(val texto: String, val tema: TemaAuditoria, val revisar: Boolean = false)

internal val AccionesAuditadas: Map<String, AccionAuditada> = mapOf(
${filas.map((f) => `    "${f.clave}" to AccionAuditada("${f.texto}", TemaAuditoria.${mayuscula(TEMA[f.tema])}${f.revisar ? ', true' : ''}),`).join('\n')}
)
`);

writeFileSync(new URL('apps/mobile-native/ios/ExperienceBTApp/Util/AuditoriaTextos.swift', RAIZ), `import Foundation

// ${AVISO}

enum TemaAuditoria { case dinero, eventos, puerta, cuentas, sistema }

struct AccionAuditada {
    let texto: String
    let tema: TemaAuditoria
    let revisar: Bool

    init(_ texto: String, _ tema: TemaAuditoria, revisar: Bool = false) {
        self.texto = texto
        self.tema = tema
        self.revisar = revisar
    }

    static let todas: [String: AccionAuditada] = [
${filas.map((f) => `        "${f.clave}": AccionAuditada("${f.texto}", .${TEMA[f.tema]}${f.revisar ? ', revisar: true' : ''}),`).join('\n')}
    ]
}
`);
console.log(`${filas.length} acciones`);
