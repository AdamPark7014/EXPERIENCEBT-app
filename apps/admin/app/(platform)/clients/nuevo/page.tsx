'use client';

import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  PageHeader,
} from '@boletera/ui';
import { useToast } from '@/components/Toast/ToastProvider';
import {
  useCreatePlatformClient,
  type CreatePlatformClientResult,
} from '@/lib/queries/platform-clients';
import { useSession } from '@/lib/use-session';
import styles from '../clients.module.scss';

const PLATFORM_ROLES = new Set(['ADMIN', 'SUPER_ADMIN']);
const DEFAULT_ROOT = 'experiencebt.com.mx';
const STEPS = ['Identidad', 'Marca', 'Hosts', 'Equipo', 'Resultado'] as const;

type WizardForm = {
  name: string;
  slug: string;
  email: string;
  country: string;
  rootDomain: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  logoUrl: string;
  wordmark: string;
  supportEmail: string;
  inviteEmail: string;
  inviteFirstName: string;
  inviteLastName: string;
  createCashierStubs: boolean;
  createEventShell: boolean;
  slotCount: string;
  slotCapacity: string;
  slotPrice: string;
};

const EMPTY_FORM: WizardForm = {
  name: '',
  slug: '',
  email: '',
  country: 'MX',
  rootDomain: DEFAULT_ROOT,
  primaryColor: '#0a0a0a',
  secondaryColor: '#f5f5f5',
  accentColor: '#c0c0c0',
  logoUrl: '',
  wordmark: '',
  supportEmail: '',
  inviteEmail: '',
  inviteFirstName: 'Admin',
  inviteLastName: 'Organizador',
  createCashierStubs: true,
  createEventShell: true,
  slotCount: '0',
  slotCapacity: '32',
  slotPrice: '180',
};

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function previewHosts(slug: string, root: string) {
  const s = slug.trim() || 'slug';
  const r = root.trim() || DEFAULT_ROOT;
  return {
    storefront: `${s}.${r}`,
    boxoffice: `taquilla.${s}.${r}`,
    manager: `manager.${s}.${r}`,
  };
}

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function NuevoClienteWizardPage() {
  const router = useRouter();
  const toast = useToast();
  const { role, can } = useSession();
  const allowed = PLATFORM_ROLES.has((role ?? '').toUpperCase()) && can('tenant:manage');
  const createClient = useCreatePlatformClient();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardForm>(EMPTY_FORM);
  const [result, setResult] = useState<CreatePlatformClientResult | null>(null);

  const hosts = useMemo(
    () => previewHosts(form.slug, form.rootDomain),
    [form.slug, form.rootDomain],
  );

  function patch(partial: Partial<WizardForm>) {
    setForm((prev) => ({ ...prev, ...partial }));
  }

  function validateStep(index: number): string | null {
    if (index === 0) {
      if (!form.name.trim()) return 'Nombre obligatorio';
      if (!form.slug.trim()) return 'Slug obligatorio';
      if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(form.slug.trim())) {
        return 'Slug inválido (minúsculas, números y guiones)';
      }
      if (!form.email.trim()) return 'Email de contacto obligatorio';
    }
    if (index === 1) {
      const hex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
      if (!hex.test(form.primaryColor.trim())) return 'Color primario inválido';
      if (!hex.test(form.secondaryColor.trim())) return 'Color secundario inválido';
      if (!hex.test(form.accentColor.trim())) return 'Accent inválido';
    }
    if (index === 3 && form.inviteEmail.trim()) {
      if (!form.inviteEmail.includes('@')) return 'Email de invitacion inválido';
    }
    return null;
  }

  function goNext() {
    const error = validateStep(step);
    if (error) {
      toast.error(error);
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function goBack() {
    setStep((s) => Math.max(s - 1, 0));
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    for (let i = 0; i <= 3; i += 1) {
      const error = validateStep(i);
      if (error) {
        toast.error(error);
        setStep(i);
        return;
      }
    }

    try {
      const slotN = Math.min(48, Math.max(0, Number.parseInt(form.slotCount, 10) || 0));
      const payload = await createClient.mutateAsync({
        name: form.name.trim(),
        slug: form.slug.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        country: form.country.trim() || 'MX',
        rootDomain: form.rootDomain.trim() || DEFAULT_ROOT,
        primaryColor: form.primaryColor.trim(),
        secondaryColor: form.secondaryColor.trim(),
        accentColor: form.accentColor.trim(),
        ...(form.logoUrl.trim() ? { logoUrl: form.logoUrl.trim() } : {}),
        wordmark: (form.wordmark.trim() || form.name.trim()).toUpperCase(),
        supportEmail: (form.supportEmail.trim() || form.email.trim()).toLowerCase(),
        createEventShell: form.createEventShell,
        createVenue: form.createEventShell,
        createCashierStubs: form.createCashierStubs && Boolean(form.inviteEmail.trim()),
        ...(form.inviteEmail.trim()
          ? {
              invite: {
                email: form.inviteEmail.trim().toLowerCase(),
                firstName: form.inviteFirstName.trim() || 'Admin',
                lastName: form.inviteLastName.trim() || 'Organizador',
              },
            }
          : {}),
        ...(slotN > 0
          ? {
              slotStubs: {
                count: slotN,
                capacity: Number.parseInt(form.slotCapacity, 10) || 32,
                basePrice: Number.parseFloat(form.slotPrice) || 180,
              },
            }
          : {}),
      });
      setResult(payload);
      setStep(4);
      toast.success(`Cliente ${payload.organization.slug} creado · kit de ops listo`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo crear el cliente');
    }
  }

  if (!allowed) {
    return (
      <div className={styles.page}>
        <EmptyState
          title="Solo operadores de plataforma"
          description="ADMIN o SUPER_ADMIN con permiso tenant:manage."
          illustration="error"
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        eyebrow="Plataforma"
        title="Nuevo cliente"
        description="Wizard: identidad → marca B/N/plata → hosts → invite/shell → kit DNS/Traefik (sin tocar GoDaddy ni ACME)."
        actions={
          <Button type="button" variant="outline" size="sm" onClick={() => router.push('/clients')}>
            Volver a clientes
          </Button>
        }
      />

      <ol className={styles.steps} aria-label="Pasos del wizard">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={
              index === step
                ? styles.stepActive
                : index < step
                  ? styles.stepDone
                  : styles.stepIdle
            }
          >
            <span className={styles.stepIndex}>{index + 1}</span>
            {label}
          </li>
        ))}
      </ol>

      {step < 4 ? (
        <form className={styles.wizardCard} onSubmit={(e) => void onCreate(e)}>
          {step === 0 && (
            <div className={styles.formGrid}>
              <div className={styles.cardHead}>
                <div>
                  <h2>Identidad</h2>
                  <p>Organization PROMOTER + slug de tenant (subdomain).</p>
                </div>
              </div>
              <Input
                label="Nombre del cliente"
                requiredMark
                required
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;
                  patch({
                    name,
                    ...(form.slug ? {} : { slug: slugify(name) }),
                    ...(form.wordmark ? {} : { wordmark: name.toUpperCase() }),
                  });
                }}
              />
              <Input
                label="Slug / subdomain"
                requiredMark
                required
                hint={`→ ${hosts.storefront}`}
                value={form.slug}
                onChange={(e) => patch({ slug: slugify(e.target.value) })}
              />
              <Input
                label="Email de contacto (org)"
                type="email"
                requiredMark
                required
                value={form.email}
                onChange={(e) => patch({ email: e.target.value })}
              />
              <div className={styles.fieldRow}>
                <Input
                  label="País"
                  value={form.country}
                  onChange={(e) => patch({ country: e.target.value.toUpperCase().slice(0, 2) })}
                />
                <Input
                  label="DNS root"
                  hint="Zona viva GoDaddy"
                  value={form.rootDomain}
                  onChange={(e) => patch({ rootDomain: e.target.value.toLowerCase() })}
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className={styles.formGrid}>
              <div className={styles.cardHead}>
                <div>
                  <h2>Marca</h2>
                  <p>Defaults negro / blanco / plata — personalizables. Se guardan en TenantTheme.</p>
                </div>
              </div>
              <div className={styles.swatchRow}>
                <label className={styles.colorField}>
                  <span>Primario</span>
                  <input
                    type="color"
                    value={form.primaryColor}
                    onChange={(e) => patch({ primaryColor: e.target.value })}
                  />
                  <Input
                    label="Hex primario"
                    value={form.primaryColor}
                    onChange={(e) => patch({ primaryColor: e.target.value })}
                  />
                </label>
                <label className={styles.colorField}>
                  <span>Secundario</span>
                  <input
                    type="color"
                    value={form.secondaryColor}
                    onChange={(e) => patch({ secondaryColor: e.target.value })}
                  />
                  <Input
                    label="Hex secundario"
                    value={form.secondaryColor}
                    onChange={(e) => patch({ secondaryColor: e.target.value })}
                  />
                </label>
                <label className={styles.colorField}>
                  <span>Accent (plata)</span>
                  <input
                    type="color"
                    value={form.accentColor}
                    onChange={(e) => patch({ accentColor: e.target.value })}
                  />
                  <Input
                    label="Hex accent"
                    value={form.accentColor}
                    onChange={(e) => patch({ accentColor: e.target.value })}
                  />
                </label>
              </div>
              <Input
                label="Wordmark"
                hint="Copy en chrome manager/taquilla/storefront"
                value={form.wordmark}
                onChange={(e) => patch({ wordmark: e.target.value })}
              />
              <Input
                label="Logo URL"
                placeholder="https://…"
                value={form.logoUrl}
                onChange={(e) => patch({ logoUrl: e.target.value })}
              />
              <Input
                label="Support email"
                type="email"
                hint="Si vacío, usa el email de contacto"
                value={form.supportEmail}
                onChange={(e) => patch({ supportEmail: e.target.value })}
              />
              <div
                className={styles.brandPreview}
                style={
                  {
                    '--preview-bg': form.primaryColor,
                    '--preview-fg': form.secondaryColor,
                    '--preview-accent': form.accentColor,
                  } as CSSProperties
                }
              >
                <strong>{(form.wordmark || form.name || 'WORDMARK').toUpperCase()}</strong>
                <span>{form.supportEmail || form.email || 'support@…'}</span>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className={styles.formGrid}>
              <div className={styles.cardHead}>
                <div>
                  <h2>Hosts</h2>
                  <p>
                    Patrón fijo: storefront / taquilla.&#123;slug&#125; / manager.&#123;slug&#125;. No toca apex ni
                    admin.
                  </p>
                </div>
              </div>
              <div className={styles.hostPreview}>
                <div>
                  <Badge tone="neutral" variant="soft" size="sm">
                    Storefront
                  </Badge>
                  <code>{hosts.storefront}</code>
                </div>
                <div>
                  <Badge tone="neutral" variant="soft" size="sm">
                    Taquilla
                  </Badge>
                  <code>{hosts.boxoffice}</code>
                </div>
                <div>
                  <Badge tone="neutral" variant="soft" size="sm">
                    Manager
                  </Badge>
                  <code>{hosts.manager}</code>
                </div>
              </div>
              <p className={styles.hint}>
                Al crear, el API genera checklist DNS A → Hetzner + snippet de labels Traefik
                (letsencrypt-staging). Adam aplica DNS/LE/secrets a mano.
              </p>
            </div>
          )}

          {step === 3 && (
            <div className={styles.formGrid}>
              <div className={styles.cardHead}>
                <div>
                  <h2>Equipo y shell</h2>
                  <p>Invite stub PROMOTER (reset token) + Venue/EventSeries DRAFT opcionales.</p>
                </div>
              </div>
              <Input
                label="Email invitacion manager (opcional)"
                type="email"
                value={form.inviteEmail}
                onChange={(e) => patch({ inviteEmail: e.target.value })}
              />
              <div className={styles.fieldRow}>
                <Input
                  label="Nombre"
                  value={form.inviteFirstName}
                  onChange={(e) => patch({ inviteFirstName: e.target.value })}
                />
                <Input
                  label="Apellido"
                  value={form.inviteLastName}
                  onChange={(e) => patch({ inviteLastName: e.target.value })}
                />
              </div>
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={form.createEventShell}
                  onChange={(e) => patch({ createEventShell: e.target.checked })}
                />
                <span>
                  Crear shell: Venue <code>{form.slug || 'slug'}-venue</code> + EventSeries{' '}
                  <code>{form.slug || 'slug'}-temporada</code> (DRAFT)
                </span>
              </label>
              <label className={styles.checkRow}>
                <input
                  type="checkbox"
                  checked={form.createCashierStubs}
                  disabled={!form.inviteEmail.trim()}
                  onChange={(e) => patch({ createCashierStubs: e.target.checked })}
                />
                <span>
                  Stub cajero TAQUILLA (<code>taquilla@{'{slug}'}.{DEFAULT_ROOT}</code>) si hay
                  invite
                </span>
              </label>
              <div className={styles.fieldRow}>
                <Input
                  label="Slots draft (0 = solo shell)"
                  hint="Eventos DRAFT + oferta General, sin tickets"
                  value={form.slotCount}
                  onChange={(e) => patch({ slotCount: e.target.value.replace(/[^\d]/g, '') })}
                  disabled={!form.createEventShell}
                />
                <Input
                  label="Cupo por slot"
                  value={form.slotCapacity}
                  onChange={(e) =>
                    patch({ slotCapacity: e.target.value.replace(/[^\d]/g, '') || '32' })
                  }
                  disabled={!form.createEventShell}
                />
              </div>
              <Input
                label="Precio base MXN"
                hint="seed-terror referencia: 32 pax / $180"
                value={form.slotPrice}
                onChange={(e) =>
                  patch({ slotPrice: e.target.value.replace(/[^\d.]/g, '') || '180' })
                }
                disabled={!form.createEventShell}
              />
              <p className={styles.hint}>
                No se envía correo. Temp password + reset path salen una sola vez en el resultado.
                Inventario full Fri–Sun: clonar seed-terror con los params del reporte (no correr
                seed-terror en otros slugs).
              </p>
            </div>
          )}

          <div className={styles.wizardActions}>
            <Button type="button" variant="outline" onClick={goBack} disabled={step === 0}>
              Atrás
            </Button>
            {step < 3 ? (
              <Button type="button" onClick={goNext}>
                Continuar
              </Button>
            ) : (
              <Button type="submit" loading={createClient.isPending} loadingLabel="Creando…">
                Crear cliente
              </Button>
            )}
          </div>
        </form>
      ) : result ? (
        <div className={styles.wizardCard}>
          <div className={styles.cardHead}>
            <div>
              <h2>Cliente creado: {result.organization.name}</h2>
              <p>
                Org <Badge tone="success" variant="soft" size="sm">{result.organization.slug}</Badge>
                {' · '}wordmark {result.brand.wordmark}
              </p>
            </div>
          </div>

          <div className={styles.hostPreview}>
            <div>
              <Badge tone="neutral" variant="soft" size="sm">
                Storefront
              </Badge>
              <code>{result.hosts.storefront}</code>
            </div>
            <div>
              <Badge tone="neutral" variant="soft" size="sm">
                Taquilla
              </Badge>
              <code>{result.hosts.boxoffice}</code>
            </div>
            <div>
              <Badge tone="neutral" variant="soft" size="sm">
                Manager
              </Badge>
              <code>{result.hosts.manager}</code>
            </div>
          </div>

          {result.eventShell && (
            <p className={styles.hint}>
              Shell: venue <code>{result.eventShell.venueSlug}</code> · series{' '}
              <code>{result.eventShell.seriesSlug}</code>
            </p>
          )}

          {result.invite && (
            <div className={styles.inviteBox}>
              <strong>Invite stub (owner)</strong>
              <p>{result.invite.note}</p>
              {result.invite.tempPassword ? (
                <p className={styles.hint}>
                  Temp password (una vez): <code>{result.invite.tempPassword}</code>
                </p>
              ) : null}
              <code className={styles.monoBlock}>{result.invite.resetPath}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  void copyText(result.invite!.resetPath).then((ok) =>
                    ok ? toast.success('Reset path copiado') : toast.error('No se pudo copiar'),
                  )
                }
              >
                Copiar reset path
              </Button>
            </div>
          )}

          {result.cashiers && result.cashiers.length > 0 ? (
            <div className={styles.inviteBox}>
              <strong>Cajeros stub</strong>
              <ul className={styles.checklist}>
                {result.cashiers.map((c) => (
                  <li key={c.userId}>
                    {c.email}
                    {c.tempPassword ? ` · temp ${c.tempPassword}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.slotStubs && result.slotStubs.length > 0 ? (
            <div className={styles.opsBox}>
              <strong>Slot stubs ({result.slotStubs.length})</strong>
              <ul className={styles.checklist}>
                {result.slotStubs.map((s) => (
                  <li key={s.eventId}>
                    <code>{s.slug}</code> · cupo {s.capacity} · ${s.basePrice}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.provisioning?.corsNote ? (
            <div className={styles.opsBox}>
              <strong>CORS</strong>
              <p className={styles.hint}>{result.provisioning.corsNote}</p>
            </div>
          ) : result.opsKit.corsNote ? (
            <div className={styles.opsBox}>
              <strong>CORS</strong>
              <p className={styles.hint}>{result.opsKit.corsNote}</p>
            </div>
          ) : null}

          {result.seedTemplate ? (
            <div className={styles.opsBox}>
              <strong>Seed template (referencia)</strong>
              <p className={styles.hint}>{result.seedTemplate.note}</p>
              <code className={styles.monoBlock}>{result.seedTemplate.commandHint}</code>
              <pre className={styles.monoBlock}>
                {JSON.stringify(result.seedTemplate.parameters, null, 2)}
              </pre>
            </div>
          ) : null}

          {(result.provisioning?.nextSteps ?? result.opsKit.nextSteps)?.length ? (
            <div className={styles.opsBox}>
              <strong>Siguientes pasos (Adam)</strong>
              <ul className={styles.checklist}>
                {(result.provisioning?.nextSteps ?? result.opsKit.nextSteps ?? []).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className={styles.opsBox}>
            <strong>DNS checklist</strong>
            <ul className={styles.checklist}>
              {result.opsKit.dnsChecklist.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          <div className={styles.opsBox}>
            <div className={styles.opsHead}>
              <strong>Traefik labels</strong>
              <div className={styles.opsActions}>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copyText(result.opsKit.traefikLabelsSnippet).then((ok) =>
                      ok ? toast.success('Labels copiados') : toast.error('No se pudo copiar'),
                    )
                  }
                >
                  Copiar labels
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    downloadText(
                      `ops-kit-${result.organization.slug}.md`,
                      result.opsKit.markdown,
                    )
                  }
                >
                  Descargar .md
                </Button>
              </div>
            </div>
            <pre className={styles.monoBlock}>{result.opsKit.traefikLabelsSnippet}</pre>
          </div>

          <div className={styles.wizardActions}>
            <Button type="button" variant="outline" onClick={() => router.push('/clients')}>
              Ir a lista
            </Button>
            <Button
              type="button"
              onClick={() => {
                setResult(null);
                setForm(EMPTY_FORM);
                setStep(0);
              }}
            >
              Crear otro
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
