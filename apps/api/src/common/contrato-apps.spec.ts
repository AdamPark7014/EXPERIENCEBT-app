import 'reflect-metadata';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { getMetadataStorage } from 'class-validator';
import { defaultMetadataStorage } from 'class-transformer/cjs/storage';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLE_PERMISSIONS } from '../modules/auth/role-permissions';
import { RolesGuard } from '../modules/auth/roles.guard';

/**
 * Lo que la API acepta en cada ruta y a qué puestos se la abre, tomado de los controladores y sus DTO. La API de prueba de las apps
 * (`apps/mobile-native/capturas/api-falsa.mjs`) lo usa para rechazar lo mismo que rechaza producción: sin esto, un campo
 * mal nombrado en la app pasaba en las capturas y fallaba en la taquilla de verdad.
 *
 * Si cambia un DTO: `CONTRATO=1 npx jest contrato-apps` y revisa que las apps manden lo nuevo.
 */
const ARCHIVO = join(__dirname, '../../../mobile-native/capturas/contrato.json');
const VERBOS = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'ALL', 'OPTIONS', 'HEAD', 'SEARCH'];
const BODY = 3;
const QUERY = 4;
const TIPOS: Record<string, string> = {
  isString: 'texto', isEmail: 'texto', matches: 'texto', isDateString: 'texto', isIso8601: 'texto', isUrl: 'texto',
  isNumber: 'numero', isInt: 'numero', isBoolean: 'si-no', isArray: 'lista', isObject: 'objeto',
};

type Clase = new (...args: never[]) => object;
interface Campo { pide?: true; tipo?: string; valores?: unknown[]; max?: number; desde?: number; hasta?: number; dentro?: Forma }
type Forma = Record<string, Campo>;

function forma(clase: Clase, vistas: Clase[] = []): Forma {
  const reglas = getMetadataStorage().getTargetValidationMetadatas(clase, '', false, false);
  const campos: Forma = {};
  for (const nombre of [...new Set(reglas.map((r) => r.propertyName))].sort()) {
    const suyas = reglas.filter((r) => r.propertyName === nombre);
    const campo: Campo = {};
    if (!suyas.some((r) => r.type === 'conditionalValidation')) campo.pide = true;
    for (const r of suyas) {
      if (r.each || !r.name) continue;
      if (r.name === 'isIn') campo.valores = [...(r.constraints[0] as unknown[])];
      if (r.name === 'isEnum') campo.valores = Object.values(r.constraints[0] as object);
      if (r.name === 'maxLength') campo.max = r.constraints[0] as number;
      if (r.name === 'min') campo.desde = r.constraints[0] as number;
      if (r.name === 'max') campo.hasta = r.constraints[0] as number;
      if (TIPOS[r.name]) campo.tipo = TIPOS[r.name];
    }
    if (suyas.some((r) => r.type === 'nestedValidation')) {
      const hija = defaultMetadataStorage.findTypeMetadata(clase, nombre)?.typeFunction?.() as Clase | undefined;
      if (hija && !vistas.includes(hija)) campo.dentro = forma(hija, [...vistas, clase]);
    }
    campos[nombre] = campo;
  }
  return campos;
}

function controladores(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? controladores(join(dir, e.name)) : e.name.endsWith('.controller.ts') ? [join(dir, e.name)] : [],
  );
}

const uno = (v: unknown): string => (Array.isArray(v) ? String(v[0] ?? '') : String(v ?? ''));

/** Los puestos que pasan `RolesGuard` con sus permisos de fábrica; sin dato = la ruta no pide puesto. */
function puestos(clase: Clase, metodo: unknown, verbo: string): string[] | undefined {
  const guardia = new RolesGuard(new Reflector());
  const pasa = (user?: { role: string }) =>
    guardia.canActivate({
      getHandler: () => metodo, getClass: () => clase,
      switchToHttp: () => ({ getRequest: () => ({ method: verbo, user }) }),
    } as unknown as ExecutionContext);
  return pasa() ? undefined : Object.keys(ROLE_PERMISSIONS).filter((role) => pasa({ role }));
}

function contrato() {
  const rutas: Record<string, { cuerpo?: Forma; consulta?: Forma; puestos?: string[] }> = {};
  for (const archivo of controladores(join(__dirname, '..'))) {
    const clases = Object.values(require(archivo) as object).filter(
      (c): c is Clase => typeof c === 'function' && Reflect.hasMetadata('path', c),
    );
    for (const clase of clases) {
      for (const nombre of Object.getOwnPropertyNames(clase.prototype)) {
        const metodo = (clase.prototype as Record<string, unknown>)[nombre];
        if (typeof metodo !== 'function' || !Reflect.hasMetadata('method', metodo)) continue;
        const args = (Reflect.getMetadata('__routeArguments__', clase, nombre) ?? {}) as Record<string, { index: number; data?: unknown }>;
        const tipos = (Reflect.getMetadata('design:paramtypes', clase.prototype, nombre) ?? []) as Clase[];
        const entera = (cual: number) => {
          const arg = Object.entries(args).find(([k, v]) => k.startsWith(`${cual}:`) && v.data === undefined)?.[1];
          const f = arg && typeof tipos[arg.index] === 'function' ? forma(tipos[arg.index]) : {};
          return Object.keys(f).length ? f : undefined;
        };
        const cuerpo = entera(BODY);
        const consulta = entera(QUERY);
        const ruta = [uno(Reflect.getMetadata('path', clase)), uno(Reflect.getMetadata('path', metodo))]
          .map((p) => p.replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/');
        const verbo = VERBOS[Reflect.getMetadata('method', metodo) as number]!;
        rutas[`${verbo} ${ruta}`] = { cuerpo, consulta, puestos: puestos(clase, metodo, verbo) };
      }
    }
  }
  return Object.fromEntries(Object.entries(rutas).sort(([a], [b]) => (a < b ? -1 : 1)));
}

describe('Contrato con las apps', () => {
  it('contrato.json está al día con los DTO de la API', () => {
    // Un renglón por ruta: el cambio de un DTO se ve en el diff.
    const nuevo = `{\n${Object.entries(contrato()).map(([r, v]) => `${JSON.stringify(r)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`;
    if (process.env.CONTRATO) writeFileSync(ARCHIVO, nuevo);
    expect(existsSync(ARCHIVO) ? readFileSync(ARCHIVO, 'utf8') : '').toBe(nuevo);
  }, 120_000);
});
