'use client';

import { useCallback, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, EmptyState, Input, PageHeader } from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import { DomainPurchase } from '@/components/ai-studio/DomainManager';
import {
  cropProfileDataUrl,
  downscaleToDataUrl,
  extractPalette,
  suggestProfileCrop,
} from '@/components/ai-studio/image-tools';
import { http } from '@/lib/http';
import { useAiStudioStatus, useAnalyzeBrand, type DomainInfo, type DomainMode } from '@/lib/queries/ai-studio';
import {
  useCreatePlatformClient,
  type CreatePlatformClientResult,
} from '@/lib/queries/platform-clients';
import { useSession } from '@/lib/use-session';
import { readableOn, shade } from '@/lib/brand-color';
import styles from './wizard.module.scss';
import { EmailText } from '@/components/EmailText';
import { suggestEmail } from '@/lib/email-suggest';
import { draftAge, useFormDraft } from '@/lib/use-form-draft';

/**
 * Alta de un cliente nuevo (promotor) desde la consola central.
 *
 * Un solo flujo deja todo conectado: organización + tema de marca, cuenta del
 * promotor, arte y logo guardados en el servidor, y el subdominio dado de alta
 * (DNS en GoDaddy + ruta HTTPS en Traefik cuando el DNS ya resuelve).
 */

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);
const DEFAULT_ROOT = 'experiencebt.com.mx';
/** Login universal: todos entran por admin; la marca del evento sale de su sesión, ya dentro del panel. */
const PANEL_HOST = 'admin.experiencebt.com.mx';
type SaleMode = 'subdomain' | 'own' | 'buy';
const STEPS = ['Cliente y promotor', 'Marca y arte', 'Subdominio'] as const;
const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SLUG = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

type WizardForm = {
  name: string;
  slug: string;
  email: string;
  rootDomain: string;
  promoterFirstName: string;
  promoterLastName: string;
  promoterEmail: string;
  sourceUrl: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  wordmark: string;
  tagline: string;
  supportEmail: string;
  autoDomain: boolean;
  saleMode: SaleMode;
  customDomain: string;
  domainMode: DomainMode;
  graceDays: string;
  createCashier: boolean;
  createShell: boolean;
};

const EMPTY_FORM: WizardForm = {
  name: '',
  slug: '',
  email: '',
  rootDomain: DEFAULT_ROOT,
  promoterFirstName: '',
  promoterLastName: '',
  promoterEmail: '',
  sourceUrl: '',
  primaryColor: '#0a0a0a',
  secondaryColor: '#f5f5f5',
  // Plata de la casa (docs/IDENTIDAD-MARCA.md: negro y plata, nunca dorado).
  accentColor: '#c7ccd4',
  wordmark: '',
  tagline: '',
  supportEmail: '',
  autoDomain: true,
  saleMode: 'subdomain',
  customDomain: '',
  domainMode: 'event_end',
  graceDays: '7',
  createCashier: true,
  createShell: true,
};

type Art = { dataUrl: string; name: string } | null;
type Draft = { form: WizardForm; step: number };
const EMPTY_DRAFT: Draft = { form: EMPTY_FORM, step: 0 };
type FieldErrors = Partial<Record<keyof WizardForm, string>>;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Orden en pantalla, para llevar el cursor al primer campo con error. */
const FIELD_ORDER: (keyof WizardForm)[] = ['name', 'slug', 'email', 'promoterEmail', 'primaryColor', 'supportEmail', 'customDomain'];

/** «¿Quisiste decir…?» bajo un correo con error de dedo. Sugiere, nunca corrige solo. */
function EmailFix({ value, onUse }: { value: string; onUse: (fixed: string) => void }) {
  const fixed = suggestEmail(value);
  if (!fixed) return null;
  return (
    <p className={styles.fix} role="status">
      <span>
        ¿Quisiste decir <b>{fixed}</b>?
      </span>
      <button type="button" onClick={() => onUse(fixed)}>
        Usar este
      </button>
    </p>
  );
}

type StepState = 'ok' | 'error' | 'skipped';
type FollowUp = { label: string; state: StepState; detail?: string };

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/** Mientras se escribe el subdominio: deja el guion del final para poder escribir «prueba-payasos». */
function slugTyping(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40);
}

function hostsFor(slug: string, root: string) {
  const s = slug.trim() || 'cliente';
  const r = root.trim() || DEFAULT_ROOT;
  return [{ key: 'storefront', label: 'Venta de boletos', host: `${s}.${r}` }];
}

function cleanDomain(value: string): string {
  return value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Error desconocido';
}

export default function NuevoClienteWizardPage() {
  const router = useRouter();
  const toast = useToast();
  const { role, can } = useSession();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');
  const createClient = useCreatePlatformClient();
  const status = useAiStudioStatus();
  const analyze = useAnalyzeBrand();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardForm>(EMPTY_FORM);
  const [cover, setCover] = useState<Art>(null);
  // El logo es la foto de perfil del evento: cuadrada. Si no suben uno, sale del arte.
  const [logo, setLogo] = useState<Art>(null);
  const [logoSource, setLogoSource] = useState<'manual' | 'auto' | 'ai'>('auto');
  const [coverPalette, setCoverPalette] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CreatePlatformClientResult | null>(null);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [domain, setDomain] = useState<DomainInfo | null>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  // Pasos en los que ya se intentó avanzar: ahí los errores se enseñan en su campo.
  const [tried, setTried] = useState<number[]>([]);

  // Borrador automático: solo el texto. El arte y el logo no se guardan (son archivos) y se vuelven a subir.
  const snapshot = useMemo<Draft>(() => ({ form, step: Math.min(step, 2) }), [form, step]);
  const applyDraft = useCallback((d: Draft) => {
    setForm({ ...EMPTY_FORM, ...d.form });
    setStep(Math.min(Math.max(d.step ?? 0, 0), 2));
  }, []);
  const draft = useFormDraft<Draft>(result ? null : 'cliente-nuevo', snapshot, { empty: EMPTY_DRAFT, onRestore: applyDraft });

  const root = form.rootDomain.trim() || DEFAULT_ROOT;
  const hosts = useMemo(() => hostsFor(form.slug, root), [form.slug, root]);
  const panelLogin = `${PANEL_HOST}/login`;
  const saleHost =
    form.saleMode !== 'subdomain' && cleanDomain(form.customDomain) ? cleanDomain(form.customDomain) : hosts[0].host;
  const dnsReady = Boolean(status.data?.domains.dnsProvider);
  const routesReady = Boolean(status.data?.domains.routesWriter);
  const aiReady = Boolean(status.data?.ai.configured);

  function patch(partial: Partial<WizardForm>) {
    setForm((prev) => ({ ...prev, ...partial }));
  }

  function stepErrors(index: number): FieldErrors {
    const e: FieldErrors = {};
    if (index === 0) {
      if (!form.name.trim()) e.name = 'Escribe el nombre del cliente.';
      if (!form.slug.trim()) e.slug = 'Escribe el subdominio.';
      else if (!SLUG.test(slugify(form.slug))) e.slug = 'Solo minúsculas, números y guiones.';
      if (!form.email.trim()) e.email = 'Escribe el correo de contacto.';
      else if (!EMAIL.test(form.email.trim())) e.email = 'Revisa el correo: le falta algo, por ejemplo nombre@dominio.com.';
      if (form.promoterEmail.trim() && !EMAIL.test(form.promoterEmail.trim())) {
        e.promoterEmail = 'Revisa el correo: le falta algo, por ejemplo nombre@dominio.com.';
      }
    }
    if (index === 1) {
      if (!HEX.test(form.primaryColor) || !HEX.test(form.secondaryColor) || !HEX.test(form.accentColor)) {
        e.primaryColor = 'Revisa los colores: van como #RRGGBB, por ejemplo #0A0A0A.';
      }
      if (form.supportEmail.trim() && !EMAIL.test(form.supportEmail.trim())) {
        e.supportEmail = 'Revisa el correo: le falta algo, por ejemplo nombre@dominio.com.';
      }
    }
    if (index === 2 && form.saleMode !== 'subdomain') {
      if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(cleanDomain(form.customDomain))) {
        e.customDomain = form.saleMode === 'buy' ? 'Primero compra el dominio.' : 'Escribe el dominio, por ejemplo micliente.mx.';
      }
    }
    return e;
  }

  /** Error de un campo, visible solo después de intentar avanzar en su paso. */
  const shown: FieldErrors = tried.includes(step) ? stepErrors(step) : {};

  /** Marca el paso como intentado y lleva el cursor al primer campo con error. `true` si el paso está bien. */
  function checkStep(index: number): boolean {
    const errors = stepErrors(index);
    const first = FIELD_ORDER.find((k) => errors[k]);
    if (!first) return true;
    setTried((t) => (t.includes(index) ? t : [...t, index]));
    setStep(index);
    window.setTimeout(() => {
      const el = document.getElementById(`cliente-${first}`);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus({ preventScroll: true });
    }, 60);
    if (first === 'customDomain' && form.saleMode === 'buy') toast.error(errors[first]!);
    return false;
  }

  function goNext() {
    if (!checkStep(step)) return;
    setStep((s) => Math.min(s + 1, 2));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function onPickArt(event: ChangeEvent<HTMLInputElement>, kind: 'cover' | 'logo') {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (kind === 'cover') {
        const [dataUrl, palette] = await Promise.all([downscaleToDataUrl(file, 1600), extractPalette(file)]);
        setCover({ dataUrl, name: file.name });
        setCoverPalette(palette);
        if (logoSource !== 'manual') {
          const square = await cropProfileDataUrl(dataUrl, await suggestProfileCrop(dataUrl));
          setLogo({ dataUrl: square, name: `perfil-${file.name}` });
          setLogoSource('auto');
        }
        // Con IA encendida, el arte se lee solo: colores, textos y el encuadre de la foto de perfil.
        if (aiReady) void readBrand({ dataUrl, palette });
      } else {
        // Cualquier imagen sirve: se recorta sola a un cuadrado centrado en lo importante.
        const raw = await downscaleToDataUrl(file, 1024);
        const square = await cropProfileDataUrl(raw, await suggestProfileCrop(raw));
        setLogo({ dataUrl: square, name: file.name });
        setLogoSource('manual');
      }
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  /** Colores y textos desde el arte (con IA si está encendida) o desde el link del evento. */
  async function readBrand(fresh?: { dataUrl: string; palette: string[] }) {
    try {
      const coverUrl = fresh?.dataUrl ?? cover?.dataUrl;
      const palette = fresh?.palette ?? coverPalette;
      const sent = aiReady ? (coverUrl ?? logo?.dataUrl) : undefined;
      const res = await analyze.mutateAsync({
        url: form.sourceUrl.trim() || undefined,
        imageDataUrl: sent,
        imagePalette: palette.length ? palette : undefined,
        nameHint: form.name.trim() || undefined,
      });
      const s = res.suggestion;
      patch({
        primaryColor: s.primaryColor,
        secondaryColor: s.secondaryColor,
        accentColor: s.accentColor,
        ...(form.wordmark.trim() ? {} : { wordmark: s.wordmark }),
        ...(form.tagline.trim() ? {} : { tagline: s.description }),
      });
      // La IA encuadra la foto de perfil desde el arte (si no subieron una foto propia).
      if (sent && sent === coverUrl && res.profileCrop && logoSource !== 'manual') {
        setLogo({ dataUrl: await cropProfileDataUrl(sent, res.profileCrop), name: 'perfil-ia' });
        setLogoSource('ai');
      }
      toast.success(res.mode === 'ai' ? 'La IA propuso la marca y la foto de perfil. Revísalas.' : 'Colores tomados del arte.');
    } catch (error) {
      toast.error(errorText(error) || 'No se pudo leer la marca.');
    }
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    // Enter en un campo de los pasos 1 y 2 avanza; solo el último paso crea.
    if (step < 2) {
      goNext();
      return;
    }
    for (let i = 0; i <= 2; i += 1) {
      if (!checkStep(i)) return;
    }
    setBusy(true);
    const steps: FollowUp[] = [];
    try {
      const promoterEmail = form.promoterEmail.trim().toLowerCase();
      const created = await createClient.mutateAsync({
        name: form.name.trim(),
        slug: slugify(form.slug),
        email: form.email.trim().toLowerCase(),
        country: 'MX',
        rootDomain: root,
        primaryColor: form.primaryColor,
        secondaryColor: form.secondaryColor,
        accentColor: form.accentColor,
        wordmark: (form.wordmark.trim() || form.name.trim()).toUpperCase(),
        supportEmail: (form.supportEmail.trim() || form.email.trim()).toLowerCase(),
        adminSubtitle: 'Panel del promotor',
        heroMode: 'immersive',
        createEventShell: form.createShell,
        createVenue: form.createShell,
        createCashierStubs: form.createCashier && Boolean(promoterEmail),
        ...(promoterEmail
          ? {
              invite: {
                email: promoterEmail,
                firstName: form.promoterFirstName.trim() || 'Promotor',
                lastName: form.promoterLastName.trim() || form.name.trim().slice(0, 40),
              },
            }
          : {}),
        ...(form.tagline.trim() ? { description: form.tagline.trim() } : {}),
      });
      setResult(created);
      // El alta crea al cliente, su marca y su panel; el evento (fecha, funciones, recinto y boletos) va después.
      steps.push({ label: 'Cliente y marca creados', state: 'ok' });
      steps.push({
        label: 'Evento con fecha, funciones y boletos',
        state: 'skipped',
        detail: 'Siguiente paso: «Dar de alta el evento». La página dirá «por anunciar» hasta entonces.',
      });
      steps.push(
        promoterEmail
          ? { label: `Cuenta del promotor (${promoterEmail})`, state: 'ok' }
          : { label: 'Cuenta del promotor', state: 'skipped', detail: 'No se dio correo; agrégala en Equipo.' },
      );

      const orgId = created.organization.id;
      for (const [kind, art, label] of [
        ['logo', logo, 'Foto de perfil'],
        ['cover', cover, 'Arte del cliente'],
      ] as const) {
        if (!art) {
          steps.push({ label, state: 'skipped', detail: 'No se subió imagen.' });
          continue;
        }
        try {
          await http(`/admin/platform/clients/${orgId}/assets`, {
            method: 'POST',
            body: { kind, dataUrl: art.dataUrl },
          });
          steps.push({ label, state: 'ok' });
        } catch (error) {
          steps.push({ label, state: 'error', detail: errorText(error) });
        }
      }

      if (form.autoDomain) {
        try {
          const info = await http<DomainInfo>(`/ai-studio/domains/${orgId}/provision`, {
            method: 'POST',
            body: {
              surfaces: ['storefront'],
              mode: form.domainMode,
              graceDays: Number.parseInt(form.graceDays, 10) || 7,
            },
          });
          setDomain(info);
          steps.push({
            label: 'Subdominio dado de alta en el servidor',
            state: 'ok',
            detail:
              info.state?.status === 'active'
                ? 'Activo con HTTPS.'
                : 'DNS creado. La ruta HTTPS se activa sola en cuanto el DNS se propague (minutos).',
          });
        } catch (error) {
          steps.push({ label: 'Subdominio en el servidor', state: 'error', detail: errorText(error) });
        }
      } else {
        steps.push({ label: 'Subdominio en el servidor', state: 'skipped', detail: 'Se puede dar de alta en Dominios.' });
      }

      const custom = form.saleMode !== 'subdomain' ? cleanDomain(form.customDomain) : '';
      if (custom) {
        try {
          const info = await http<DomainInfo>(`/ai-studio/domains/${orgId}/custom`, {
            method: 'PUT',
            body: { domain: custom },
          });
          setDomain(info);
          steps.push({
            label: `Dominio de venta ${custom}`,
            state: 'ok',
            detail: info.customDomainHelp ?? 'DNS en GoDaddy listo. La venta abre con HTTPS al propagarse.',
          });
        } catch (error) {
          steps.push({ label: `Dominio de venta ${custom}`, state: 'error', detail: errorText(error) });
        }
      }

      setFollowUps(steps);
      draft.clear();
      setTried([]);
      setStep(3);
      toast.success(`Cliente ${created.organization.name} creado. Falta dar de alta su evento.`);
    } catch (error) {
      toast.error(errorText(error) || 'No se pudo dar de alta al cliente');
    } finally {
      setBusy(false);
    }
  }

  if (!allowed) {
    return (
      <div className={styles.page}>
        <EmptyState
          title="Solo el equipo de ExperienceBT"
          description="Dar de alta clientes requiere el rol de administrador de plataforma."
          illustration="error"
        />
      </div>
    );
  }

  const previewVars = {
    '--ev-primary': form.primaryColor,
    '--ev-primary-deep': shade(form.primaryColor, -0.45),
    '--ev-secondary': form.secondaryColor,
    '--ev-accent': form.accentColor,
    '--ev-on-accent': readableOn(form.accentColor),
    '--ev-cover': cover ? `url("${cover.dataUrl}")` : 'none',
  } as CSSProperties;

  const loginUrl = `https://${panelLogin}`;
  const resetUrl = result?.invite?.resetPath
    ? `https://${PANEL_HOST}${result.invite.resetPath}`
    : null;

  return (
    <div className={`${styles.page} ebt-fields`}>
      <PageHeader
        title="Nuevo cliente"
        description="Da de alta al promotor, su marca y su subdominio. Después das de alta su evento con fecha, funciones y boletos."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => router.push('/clients')}>
            Volver a clientes
          </Button>
        }
      />

      {draft.restored && draft.restoredAt && step < 3 ? (
        <div className={styles.restored} role="status">
          <span>
            <b>Recuperamos lo que habías escrito</b>
            <small>
              Se guardó solo {draftAge(draft.restoredAt)} en este navegador. Las imágenes no se guardan: súbelas de
              nuevo.
            </small>
          </span>
          <span className={styles.restoredActions}>
            <button
              type="button"
              className={styles.linkButton}
              onClick={() => {
                setForm(EMPTY_FORM);
                setStep(0);
                setTried([]);
                draft.clear();
              }}
            >
              Empezar de cero
            </button>
            <Button type="button" variant="secondary" size="md" onClick={draft.dismiss}>
              Seguir con esto
            </Button>
          </span>
        </div>
      ) : null}

      <ol className={styles.steps} aria-label="Pasos">
        {STEPS.map((label, index) => {
          const state = index === step ? 'active' : index < step ? 'done' : 'idle';
          // Un paso ya hecho se puede volver a abrir con un toque; los de adelante se alcanzan con «Continuar».
          const canJump = index < step && step < 3;
          const inner = (
            <>
              <span>{index < step ? '✓' : index + 1}</span>
              <em>{label}</em>
            </>
          );
          return (
            <li key={label} data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
              {canJump ? (
                <button type="button" onClick={() => setStep(index)} aria-label={`Volver a ${label}`}>
                  {inner}
                </button>
              ) : (
                <div>{inner}</div>
              )}
            </li>
          );
        })}
      </ol>

      {step < 3 ? (
        <form className={styles.layout} onSubmit={(e) => void onCreate(e)}>
          <div className={styles.card}>
            {step === 0 && (
              <div className={styles.grid}>
                <header className={styles.head}>
                  <h2>Cliente y promotor</h2>
                  <p>El subdominio es la dirección de su venta y no se puede cambiar después.</p>
                </header>
                <Input
                  id="cliente-name"
                  inputSize="lg"
                  label="Nombre del cliente"
                  placeholder="Circo Hermanos Vázquez"
                  name="organization"
                  autoComplete="organization"
                  error={shown.name}
                  requiredMark
                  value={form.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    patch({ name, ...(form.slug && form.slug !== slugify(form.name) ? {} : { slug: slugify(name) }) });
                  }}
                />
                <Input
                  id="cliente-slug"
                  inputSize="lg"
                  label="Subdominio"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  error={shown.slug}
                  requiredMark
                  hint={`La venta queda en https://${hosts[0].host}`}
                  value={form.slug}
                  onChange={(e) => patch({ slug: slugTyping(e.target.value) })}
                  onBlur={() => patch({ slug: slugify(form.slug) })}
                />
                <div>
                  <Input
                    id="cliente-email"
                    inputSize="lg"
                    label="Correo de contacto del cliente"
                    name="email"
                    autoComplete="email"
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    error={shown.email}
                    requiredMark
                    value={form.email}
                    onChange={(e) => patch({ email: e.target.value })}
                    onBlur={() => patch({ email: form.email.trim() })}
                  />
                  <EmailFix value={form.email} onUse={(email) => patch({ email })} />
                </div>
                <div className={styles.divider}>Promotor (quien entra al panel)</div>
                <div className={styles.row}>
                  <Input
                    inputSize="lg"
                    label="Nombre"
                    name="given-name"
                    autoComplete="given-name"
                    value={form.promoterFirstName}
                    onChange={(e) => patch({ promoterFirstName: e.target.value })}
                  />
                  <Input
                    inputSize="lg"
                    label="Apellido"
                    name="family-name"
                    autoComplete="family-name"
                    value={form.promoterLastName}
                    onChange={(e) => patch({ promoterLastName: e.target.value })}
                  />
                </div>
                <div>
                  <Input
                    id="cliente-promoterEmail"
                    inputSize="lg"
                    label="Correo del promotor"
                    name="promoter-email"
                    autoComplete="off"
                    type="email"
                    inputMode="email"
                    autoCapitalize="none"
                    error={shown.promoterEmail}
                    hint="Con este correo entra a su panel. Le damos una contraseña temporal que cambia al entrar."
                    value={form.promoterEmail}
                    onChange={(e) => patch({ promoterEmail: e.target.value })}
                    onBlur={() => patch({ promoterEmail: form.promoterEmail.trim() })}
                  />
                  <EmailFix value={form.promoterEmail} onUse={(promoterEmail) => patch({ promoterEmail })} />
                </div>
              </div>
            )}

            {step === 1 && (
              <div className={styles.grid}>
                <header className={styles.head}>
                  <h2>Marca y arte</h2>
                  <p>Sube el cartel o arte del cliente y su logo. El panel del promotor y la venta toman estos colores.</p>
                </header>
                <div className={styles.row}>
                  <div>
                    <span className={styles.label}>Arte (cartel o portada)</span>
                    <button type="button" className={styles.drop} onClick={() => coverRef.current?.click()}>
                      {cover ? <img src={cover.dataUrl} alt="Arte del cliente" /> : <span>Subir imagen</span>}
                    </button>
                    <input
                      ref={coverRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => void onPickArt(e, 'cover')}
                    />
                  </div>
                  <div>
                    <span className={styles.label}>Foto de perfil</span>
                    <button
                      type="button"
                      className={`${styles.drop} ${styles.dropAvatar}`}
                      onClick={() => logoRef.current?.click()}
                    >
                      {logo ? (
                        <img src={logo.dataUrl} alt="Foto de perfil del cliente" />
                      ) : (
                        <span>Sale sola del arte, o sube el logo</span>
                      )}
                    </button>
                    {logo ? (
                      <span className={styles.hint}>
                        {logoSource === 'ai'
                          ? 'La IA eligió este recorte del arte.'
                          : logoSource === 'auto'
                            ? 'Recortada del arte. Cámbiala si quieres.'
                            : 'Ajustada a cuadrado.'}
                      </span>
                    ) : null}
                    <input
                      ref={logoRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => void onPickArt(e, 'logo')}
                    />
                  </div>
                </div>
                <Input
                  inputSize="lg"
                  label="Página o red social del cliente (opcional)"
                  placeholder="https://sitio-del-cliente.mx"
                  inputMode="url"
                  autoCapitalize="none"
                  value={form.sourceUrl}
                  onChange={(e) => patch({ sourceUrl: e.target.value })}
                />
                <div className={styles.inline}>
                  <Button
                    type="button"
                    variant="outline"
                    loading={analyze.isPending}
                    disabled={!cover && !logo && !form.sourceUrl.trim()}
                    onClick={() => void readBrand()}
                  >
                    Sacar colores del arte
                  </Button>
                  <Badge tone={aiReady ? 'success' : 'neutral'} variant="soft" size="sm">
                    {aiReady ? 'Con IA' : 'Lectura automática'}
                  </Badge>
                </div>
                <div className={styles.colors}>
                  {(
                    [
                      ['primaryColor', 'Principal'],
                      ['secondaryColor', 'Secundario'],
                      ['accentColor', 'Botones'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className={styles.color}>
                      <input
                        type="color"
                        value={HEX.test(form[key]) && form[key].length === 7 ? form[key] : '#000000'}
                        onChange={(e) => patch({ [key]: e.target.value } as Partial<WizardForm>)}
                      />
                      <span>
                        <strong>{label}</strong>
                        <input
                          value={form[key]}
                          onChange={(e) => patch({ [key]: e.target.value.trim() } as Partial<WizardForm>)}
                          id={key === 'primaryColor' ? 'cliente-primaryColor' : undefined}
                          aria-label={`Color ${label}`}
                          aria-invalid={shown.primaryColor && !HEX.test(form[key]) ? true : undefined}
                          spellCheck={false}
                        />
                      </span>
                    </label>
                  ))}
                </div>
                {shown.primaryColor ? (
                  <p className={styles.fieldError} role="alert">
                    {shown.primaryColor}
                  </p>
                ) : null}
                <div className={styles.row}>
                  <Input
                    inputSize="lg"
                    label="Nombre en pantalla"
                    hint="Si se deja vacío, el nombre del cliente."
                    value={form.wordmark}
                    onChange={(e) => patch({ wordmark: e.target.value })}
                  />
                  <div>
                    <Input
                      id="cliente-supportEmail"
                      inputSize="lg"
                      label="Correo de soporte"
                      name="support-email"
                      autoComplete="email"
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      error={shown.supportEmail}
                      hint="Si se deja vacío, el de contacto."
                      value={form.supportEmail}
                      onChange={(e) => patch({ supportEmail: e.target.value })}
                      onBlur={() => patch({ supportEmail: form.supportEmail.trim() })}
                    />
                    <EmailFix value={form.supportEmail} onUse={(supportEmail) => patch({ supportEmail })} />
                  </div>
                </div>
                <Input
                  inputSize="lg"
                  label="Frase del cliente"
                  placeholder="Magia y risas para toda la familia"
                  value={form.tagline}
                  onChange={(e) => patch({ tagline: e.target.value })}
                />
              </div>
            )}

            {step === 2 && (
              <div className={styles.grid}>
                <header className={styles.head}>
                  <h2>Dónde se venden los boletos</h2>
                  <p>
                    El promotor siempre entra a su panel en {PANEL_HOST} con su marca. Aquí solo se elige
                    la dirección de la venta.
                  </p>
                </header>
                <div className={styles.choices} role="radiogroup" aria-label="Dirección de la venta">
                  {(
                    [
                      ['subdomain', 'Subdominio', `${hosts[0].host}`],
                      ['own', 'Dominio que ya tiene', 'feriadepuebla.mx · apunta su DNS o está en nuestra cuenta'],
                      ['buy', 'Comprar dominio nuevo', 'Se compra en GoDaddy desde aquí'],
                    ] as const
                  ).map(([id, title, sub]) => (
                    <label key={id} className={styles.choice} data-active={form.saleMode === id ? 'true' : 'false'}>
                      <input
                        type="radio"
                        name="saleMode"
                        checked={form.saleMode === id}
                        onChange={() => patch({ saleMode: id })}
                      />
                      <strong>{title}</strong>
                      <small>{sub}</small>
                    </label>
                  ))}
                </div>
                {form.saleMode === 'own' ? (
                  <Input
                    id="cliente-customDomain"
                    inputSize="lg"
                    label="Dominio del cliente"
                    placeholder="micliente.mx"
                    inputMode="url"
                    autoCapitalize="none"
                    error={shown.customDomain}
                    hint="Si está en nuestra cuenta de GoDaddy se configura solo; si no, te decimos qué poner en su DNS."
                    value={form.customDomain}
                    onChange={(e) => patch({ customDomain: e.target.value })}
                  />
                ) : null}
                {form.saleMode === 'buy' ? (
                  form.customDomain ? (
                    <p className={styles.okNote}>
                      Comprado: <code>{cleanDomain(form.customDomain)}</code>. Se conecta al crear el cliente.
                    </p>
                  ) : (
                    <DomainPurchase
                      initial={form.slug ? `${form.slug}.mx` : ''}
                      onPurchased={(d) => patch({ customDomain: d })}
                    />
                  )
                ) : null}
                <ul className={styles.hosts}>
                  <li>
                    <span>Venta de boletos</span>
                    <code>{saleHost}</code>
                  </li>
                  {saleHost !== hosts[0].host ? (
                    <li>
                      <span>También en</span>
                      <code>{hosts[0].host}</code>
                    </li>
                  ) : null}
                  <li>
                    <span>Panel del promotor</span>
                    <code>{panelLogin}</code>
                  </li>
                </ul>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={form.autoDomain}
                    onChange={(e) => patch({ autoDomain: e.target.checked })}
                  />
                  <span>
                    <strong>Dar de alta la venta en el servidor ahora</strong>
                    <small>
                      {dnsReady
                        ? `DNS automático con ${status.data?.domains.dnsProvider === 'godaddy' ? 'GoDaddy' : status.data?.domains.dnsProvider}. El certificado HTTPS se pide solo cuando el DNS ya responde.`
                        : 'El servidor todavía no tiene la llave de GoDaddy: se guardará el plan y las rutas se activan cuando el DNS exista.'}
                    </small>
                  </span>
                </label>
                {!routesReady && form.autoDomain ? (
                  <p className={styles.warn}>El servidor no tiene configurada la carpeta de rutas de Traefik.</p>
                ) : null}
                {form.autoDomain ? (
                  <div className={styles.row}>
                    <label className={styles.select}>
                      <span className={styles.label}>Vigencia del subdominio</span>
                      <select
                        value={form.domainMode}
                        onChange={(e) => patch({ domainMode: e.target.value as DomainMode })}
                      >
                        <option value="event_end">Hasta que termine el evento</option>
                        <option value="indefinite">Sin fecha de baja</option>
                      </select>
                    </label>
                    {form.domainMode === 'event_end' ? (
                      <Input
                        inputSize="lg"
                        inputMode="numeric"
                        label="Días extra después del evento"
                        value={form.graceDays}
                        onChange={(e) => patch({ graceDays: e.target.value.replace(/[^\d]/g, '') })}
                      />
                    ) : (
                      <span />
                    )}
                  </div>
                ) : null}
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={form.createShell}
                    onChange={(e) => patch({ createShell: e.target.checked })}
                  />
                  <span>
                    <strong>Crear recinto y temporada en borrador</strong>
                    <small>Para que el promotor empiece a armar funciones y mapa desde su panel.</small>
                  </span>
                </label>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={form.createCashier}
                    disabled={!form.promoterEmail.trim()}
                    onChange={(e) => patch({ createCashier: e.target.checked })}
                  />
                  <span>
                    <strong>Crear usuario de taquilla</strong>
                    <small>
                      taquilla@{form.slug || 'cliente'}.{root}, con contraseña temporal. Entra a la taquilla general
                      {' '}taquilla.experiencebt.com.mx con la marca del cliente.
                    </small>
                  </span>
                </label>
              </div>
            )}

            <div className={styles.actions}>
              {step > 0 ? (
                <Button type="button" variant="outline" size="lg" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                  Atrás
                </Button>
              ) : (
                <span />
              )}
              {step < 2 ? (
                <Button key="next" type="button" size="lg" className="ebt-cta" onClick={goNext}>
                  Continuar
                </Button>
              ) : (
                <Button key="create" type="submit" size="lg" className="ebt-cta" loading={busy} loadingLabel="Dando de alta…">
                  Crear cliente
                </Button>
              )}
            </div>
          </div>

          <aside className={styles.previewCol} aria-label="Vista previa del panel del promotor">
            <span className={styles.label}>Así verá el promotor su panel</span>
            <div className={styles.loginPreview} style={previewVars}>
              <div className={styles.lpArt}>
                <div className={styles.lpBrand}>
                  {logo ? <img src={logo.dataUrl} alt="" /> : null}
                  <strong>{(form.wordmark || form.name || 'Tu marca').toUpperCase()}</strong>
                </div>
                <div>
                  <small>Panel del promotor</small>
                  <p>{form.tagline || 'Ventas, taquilla y accesos en un solo lugar.'}</p>
                </div>
              </div>
              <div className={styles.lpForm}>
                <strong>Ventas de hoy</strong>
                <span className={styles.lpField} />
                <span className={styles.lpField} />
                <span className={styles.lpButton}>Vender boletos</span>
                <small>Entra por {PANEL_HOST}</small>
              </div>
            </div>
          </aside>
        </form>
      ) : result ? (
        <div className={styles.card}>
          <header className={styles.head}>
            <h2>{result.organization.name} está dado de alta</h2>
            <p>Comparte el acceso con el promotor. La contraseña temporal solo se muestra esta vez.</p>
          </header>

          <ul className={styles.followUps}>
            {followUps.map((f) => (
              <li key={f.label} data-state={f.state}>
                <span aria-hidden>{f.state === 'ok' ? '✓' : f.state === 'error' ? '!' : '–'}</span>
                <div>
                  <strong>{f.label}</strong>
                  {f.detail ? <small>{f.detail}</small> : null}
                </div>
              </li>
            ))}
          </ul>

          <div className={styles.access}>
            <div>
              <span className={styles.label}>Entrada al panel</span>
              <code>{loginUrl}</code>
            </div>
            {result.invite ? (
              <>
                <div>
                  <span className={styles.label}>Usuario</span>
                  <code><EmailText value={result.invite.email ?? ''} /></code>
                </div>
                {result.invite.tempPassword ? (
                  <div>
                    <span className={styles.label}>Contraseña temporal</span>
                    <code>{result.invite.tempPassword}</code>
                  </div>
                ) : null}
                {resetUrl ? (
                  <div>
                    <span className={styles.label}>O que elija su contraseña (válido 7 días)</span>
                    <code className={styles.wrap}>{resetUrl}</code>
                  </div>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copyText(
                      [
                        `Hola, ya está listo el panel de ${result.organization.name}.`,
                        `Entra en ${loginUrl}`,
                        `Usuario: ${result.invite?.email ?? ''}`,
                        resetUrl ? `Elige tu contraseña aquí (válido 7 días): ${resetUrl}` : '',
                      ]
                        .filter(Boolean)
                        .join('\n'),
                    ).then((ok) => (ok ? toast.success('Mensaje copiado') : toast.error('No se pudo copiar')))
                  }
                >
                  Copiar mensaje para el promotor
                </Button>
              </>
            ) : null}
            {result.cashiers?.length ? (
              <div>
                <span className={styles.label}>Taquilla (https://taquilla.experiencebt.com.mx)</span>
                {result.cashiers.map((c) => (
                  <code key={c.userId}>
                    <EmailText value={c.email} />
                    {c.tempPassword ? ` · ${c.tempPassword}` : ''}
                  </code>
                ))}
              </div>
            ) : null}
          </div>

          {domain?.hosts?.length ? (
            <ul className={styles.hosts}>
              {domain.hosts.map((h) => (
                <li key={h.host}>
                  <span>{h.pointsHere ? 'DNS listo' : 'Propagando DNS'}</span>
                  <code>{h.host}</code>
                </li>
              ))}
            </ul>
          ) : null}

          <details className={styles.details}>
            <summary>Detalle técnico (DNS y Traefik)</summary>
            <ul>
              {result.opsKit.dnsChecklist.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <pre>{result.opsKit.traefikLabelsSnippet}</pre>
          </details>

          <p className={styles.hint}>
            Siguiente: da de alta su evento (día, funciones, recinto y boletos). Con eso la página deja de decir «por
            anunciar» y la IA la arma con los datos reales.
          </p>

          {/* Una sola acción principal: el siguiente paso real. Lo demás, secundario y a la izquierda. */}
          <div className={styles.actions}>
            <span className={styles.secondaryActions}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  setResult(null);
                  setForm(EMPTY_FORM);
                  setCover(null);
                  setLogo(null);
                  setCoverPalette([]);
                  setFollowUps([]);
                  setDomain(null);
                  setStep(0);
                }}
              >
                Otro cliente
              </Button>
              <Button type="button" variant="outline" size="lg" onClick={() => router.push(`/clients/${result.organization.id}`)}>
                Ver su ficha
              </Button>
            </span>
            <Button type="button" size="lg" className="ebt-cta" onClick={() => router.push(`/clients/${result.organization.id}/evento`)}>
              Dar de alta su evento
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
