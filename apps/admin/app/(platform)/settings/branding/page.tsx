'use client';

import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import {
  BRAND_PALETTE_PRESETS,
  findBrandPalettePreset,
  type HeroModeId,
} from '@boletera/shared';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Section,
  SegmentedControl,
  Skeleton,
  StatusDot,
} from '@boletera/ui';
import { QueryError } from '@/components/QueryStates';
import { useToast } from '@/components/Toast/ToastProvider';
import { http } from '@/lib/http';
import { useBranding, useUpdateBranding, type Branding } from '@/lib/queries';
import { useSession } from '@/lib/use-session';
import { BrandFromSource } from '@/components/ai-studio/BrandFromSource';
import { BrandPreviews, type PreviewSurface } from './BrandPreviews';
import {
  contrastRatio,
  derivePalette,
  draftsEqual,
  formatRatio,
  gradeContrast,
  gradeLabel,
  isValidHex,
  mapServerErrors,
  normalizeHex,
  readLogoFileAsDataUrl,
  toDraft,
  toPayload,
  validateBrandingDraft,
  DEFAULT_DRAFT,
  type BrandDraft,
  type FieldErrors,
  type ThemeSnapshot,
} from './branding-utils';
import styles from './branding.module.scss';

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const HERO_OPTIONS: Array<{ value: HeroModeId; label: string }> = [
  { value: 'dark', label: 'Oscuro' },
  { value: 'light', label: 'Claro' },
  { value: 'immersive', label: 'Inmersivo' },
  { value: 'minimal', label: 'Mínimo' },
];

export default function BrandingSettingsPage() {
  const toast = useToast();
  const { can } = useSession();
  const canManage = can('tenant:manage');
  const brandingQuery = useBranding();
  const updateBranding = useUpdateBranding();
  const formId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [draft, setDraft] = useState<BrandDraft>(DEFAULT_DRAFT);
  const [baseline, setBaseline] = useState<BrandDraft>(DEFAULT_DRAFT);
  const [themeMeta, setThemeMeta] = useState<ThemeSnapshot | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [logoBroken, setLogoBroken] = useState(false);
  const [previewSurface, setPreviewSurface] = useState<PreviewSurface>('storefront');
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

  useEffect(() => {
    if (!brandingQuery.data) return;
    const snapshot = brandingQuery.data as ThemeSnapshot;
    const next = toDraft(snapshot);
    setDraft(next);
    setBaseline(next);
    setThemeMeta(snapshot);
    setErrors({});
    setStatus('idle');
    setLogoBroken(false);
  }, [brandingQuery.data]);

  const dirty = !draftsEqual(draft, baseline);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const palette = derivePalette(
    draft.primaryColor,
    draft.secondaryColor,
    draft.accentColor,
  );
  const contrastOnWhite = contrastRatio(palette.primary, '#ffffff');
  const whiteGrade = gradeContrast(contrastOnWhite);

  function patch(partial: Partial<BrandDraft>) {
    if (!canManage) return;
    setDraft((current) => ({ ...current, ...partial }));
    setStatus('dirty');
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(partial) as (keyof BrandDraft)[]) {
        delete next[key as keyof FieldErrors];
      }
      delete next.form;
      return next;
    });
    if ('logoUrl' in partial) setLogoBroken(false);
  }

  function applyPalettePreset(id: string) {
    const preset = findBrandPalettePreset(id);
    if (!preset) return;
    patch({
      primaryColor: preset.primaryColor,
      secondaryColor: preset.secondaryColor,
      accentColor: preset.accentColor,
      heroMode: preset.heroMode,
      dataBrand: preset.dataBrand,
    });
  }

  function resetDraft() {
    setDraft(baseline);
    setErrors({});
    setStatus('idle');
    setLogoBroken(false);
    setConfirmDiscardOpen(false);
  }

  async function persist() {
    const nextErrors = validateBrandingDraft(draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setStatus('error');
      setConfirmSaveOpen(false);
      toast.error('Corrige los campos marcados antes de guardar');
      return;
    }

    const payload = toPayload(draft);
    setStatus('saving');
    setConfirmSaveOpen(false);
    try {
      const saved = await updateBranding.mutateAsync(payload).catch(async (putError: unknown) => {
        const fallback = await http<Branding>('/admin/branding', {
          method: 'POST',
          body: payload,
        });
        if (!fallback) throw putError;
        return fallback;
      });
      const snapshot = saved as ThemeSnapshot;
      const next = toDraft(snapshot);
      setDraft(next);
      setBaseline(next);
      setThemeMeta(snapshot);
      setStatus('saved');
      toast.success('Marca publicada');
    } catch (err) {
      const mapped = mapServerErrors(err);
      setErrors(mapped);
      setStatus('error');
      toast.error(mapped.form ?? 'No se pudo guardar la marca');
    }
  }

  async function onLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canManage) return;
    try {
      const dataUrl = await readLogoFileAsDataUrl(file);
      patch({ logoUrl: dataUrl });
      toast.success('Logo cargado · se guardará con la marca');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo cargar el logo');
    }
  }

  if (brandingQuery.isPending) {
    return (
      <div className={styles.page} aria-busy="true">
        <PageHeader bordered={false}
          title="Marca"
          description="Nombre, colores, logo y portada."
        />
        <div className={styles.skeletonLayout} aria-hidden="true">
          <Skeleton height={220} radius={12} />
          <Skeleton height={320} radius={12} />
        </div>
      </div>
    );
  }

  if (brandingQuery.error && !brandingQuery.data) {
    return (
      <div className={styles.page}>
        <PageHeader bordered={false} title="Marca" />
        <QueryError error={brandingQuery.error} onRetry={() => void brandingQuery.refetch()} />
      </div>
    );
  }

  if (!brandingQuery.data && !dirty) {
    return (
      <div className={styles.page}>
        <PageHeader bordered={false} title="Marca" />
        <EmptyState
          title="Sin marca configurada"
          description="Empieza en negro y plata y cámbiala cuando quieras."
          illustration="inbox"
          action={
            <Button
              disabled={!canManage}
              onClick={() => {
                setDraft(DEFAULT_DRAFT);
                setBaseline(DEFAULT_DRAFT);
                setStatus('dirty');
              }}
            >
              Empezar en negro y plata
            </Button>
          }
        />
      </div>
    );
  }

  const statusLabel =
    status === 'saving'
      ? 'Publicando cambios…'
      : status === 'saved' && !dirty
        ? 'Marca publicada'
        : dirty
          ? 'Hay cambios sin guardar'
          : status === 'error'
            ? 'Revisa los campos marcados'
            : 'Sin cambios pendientes';

  const liveWordmark =
    draft.wordmark || draft.displayName.toUpperCase() || draft.subdomain.toUpperCase();

  return (
    <div className={styles.page}>
      <PageHeader bordered={false}
        title="Marca"
        description="Nombre, colores, logo y portada."
        actions={
          <>
            <Button
              variant="outline"
              disabled={!dirty || status === 'saving' || !canManage}
              onClick={() => setConfirmDiscardOpen(true)}
            >
              Deshacer
            </Button>
            <Button
              loading={status === 'saving' || updateBranding.isPending}
              loadingLabel="Guardando…"
              disabled={!dirty || !canManage}
              onClick={() => setConfirmSaveOpen(true)}
            >
              Guardar marca
            </Button>
          </>
        }
      />

      {!canManage && (
        <div className={styles.permissionBanner} role="status">
          <StatusDot tone="warning" label="Solo lectura" />
          <span>Tu cuenta no puede editar la marca; pídeselo a quien administra tu cuenta.</span>
        </div>
      )}

      <div
        className={`${styles.statusBanner} ${
          status === 'error'
            ? styles.statusError
            : status === 'saved' && !dirty
              ? styles.statusSaved
              : dirty
                ? styles.statusDirty
                : ''
        }`}
        role="status"
        aria-live="polite"
      >
        <StatusDot
          tone={
            status === 'error'
              ? 'danger'
              : status === 'saved' && !dirty
                ? 'success'
                : dirty
                  ? 'warning'
                  : 'neutral'
          }
          label={statusLabel}
        />
        {dirty ? (
          <Badge tone="warning" variant="soft">
            Borrador
          </Badge>
        ) : (
          <Badge tone="success" variant="soft">
            Publicado
          </Badge>
        )}
      </div>
      {errors.form ? (
        <p className={styles.formError} role="alert">
          {errors.form}
        </p>
      ) : null}

      <div className={styles.layout}>
        <div className={styles.editorCol}>
          <BrandFromSource
            disabled={!canManage}
            onApply={(s) => {
              patch({
                displayName: s.displayName,
                wordmark: s.wordmark,
                primaryColor: s.primaryColor,
                secondaryColor: s.secondaryColor,
                accentColor: s.accentColor,
                heroMode: s.heroMode,
                adminSubtitle: s.adminSubtitle,
                boxofficeSubtitle: s.boxofficeSubtitle,
                ...(s.logoUrl && s.logoUrl.length <= 500 ? { logoUrl: s.logoUrl } : {}),
              });
              toast.success('Marca aplicada al borrador. Revisa la vista previa y guarda.');
            }}
          />
          <Section
            title="Identidad"
            description="Aparece en la página de venta, el panel, la taquilla y los boletos."
          >
            <div className={styles.fields}>
              <Input autoComplete="off"
                id={`${formId}-display`}
                label="Nombre de marca"
                value={draft.displayName}
                disabled={!canManage}
                onChange={(e) =>
                  patch({
                    displayName: e.target.value,
                    ...(draft.wordmark
                      ? {}
                      : { wordmark: e.target.value.toUpperCase() }),
                  })
                }
              />
              <Input autoComplete="off"
                id={`${formId}-wordmark`}
                label="Nombre corto"
                hint="Como va impreso en los boletos, en mayúsculas"
                value={draft.wordmark}
                error={errors.wordmark}
                requiredMark
                disabled={!canManage}
                onChange={(e) => patch({ wordmark: e.target.value })}
              />
              <Input autoComplete="off"
                id={`${formId}-support`}
                label="Correo para dudas"
                type="email"
                hint="A donde te escriben tus compradores"
                value={draft.supportEmail}
                error={errors.supportEmail}
                disabled={!canManage}
                onChange={(e) => patch({ supportEmail: e.target.value })}
              />
            </div>
          </Section>

          <Section
            title="Colores"
            description="Empieza con una combinación lista o elige los tuyos."
          >
            <div className={styles.fields}>
              <div className={styles.presetRow}>
                {BRAND_PALETTE_PRESETS.filter((preset) => preset.id !== 'terror' && preset.id !== 'feria').map((preset) => (
                  <Button
                    key={preset.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!canManage}
                    onClick={() => applyPalettePreset(preset.id)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              <div className={styles.colorTriple}>
                {(
                  [
                    ['primaryColor', 'Principal', draft.primaryColor, errors.primaryColor],
                    [
                      'secondaryColor',
                      'Secundario',
                      draft.secondaryColor,
                      errors.secondaryColor,
                    ],
                    ['accentColor', 'Acento', draft.accentColor, errors.accentColor],
                  ] as const
                ).map(([key, label, value, error]) => (
                  <div key={key} className={styles.colorRow}>
                    <div className={styles.swatchWrap}>
                      <label className={styles.swatchLabel} htmlFor={`${formId}-${key}-sw`}>
                        {label}
                      </label>
                      <input
                        id={`${formId}-${key}-sw`}
                        className={styles.swatch}
                        type="color"
                        value={isValidHex(value) ? normalizeHex(value) : '#0a0a0a'}
                        disabled={!canManage}
                        onChange={(e) => patch({ [key]: e.target.value })}
                      />
                    </div>
                    <Input autoComplete="off"
                      id={`${formId}-${key}`}
                      label="Código"
                      value={value}
                      error={error}
                      disabled={!canManage}
                      spellCheck={false}
                      onChange={(e) => patch({ [key]: e.target.value })}
                      onBlur={() => {
                        if (isValidHex(value)) patch({ [key]: normalizeHex(value) });
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className={styles.checks} aria-label="Accesibilidad del color">
                <div
                  className={`${styles.check} ${
                    whiteGrade === 'fail' ? styles.checkBad : styles.checkOk
                  }`}
                >
                  <Badge
                    tone={whiteGrade === 'fail' ? 'danger' : 'success'}
                    size="sm"
                    variant="soft"
                  >
                    {formatRatio(contrastOnWhite)} · {gradeLabel(whiteGrade)}
                  </Badge>
                  <div>
                    <span className={styles.checkTitle}>El color principal se lee sobre blanco</span>
                  </div>
                </div>
              </div>
            </div>
          </Section>

          <Section title="Portada" description="Cómo se ve la portada de la página de venta.">
            <SegmentedControl
              label="Estilo de portada"
              size="sm"
              fullWidth
              value={draft.heroMode}
              onValueChange={(value) => patch({ heroMode: value as HeroModeId })}
              options={HERO_OPTIONS}
            />
          </Section>

          <Section
            title="Logo y dirección"
            description="El logo de tu marca y la dirección de tu página de venta."
          >
            <div className={styles.fields}>
              <div className={styles.logoRow}>
                <div className={styles.logoPreviewBox} aria-hidden="true">
                  {draft.logoUrl && !logoBroken ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={draft.logoUrl} alt="" onError={() => setLogoBroken(true)} />
                  ) : (
                    <span>{(liveWordmark || 'B').slice(0, 1)}</span>
                  )}
                </div>
                <div className={styles.logoFields}>
                  <Input autoComplete="off"
                    id={`${formId}-logo`}
                    label="Liga del logo"
                    value={draft.logoUrl.startsWith('data:') ? '' : draft.logoUrl}
                    error={errors.logoUrl}
                    type="url"
                    disabled={!canManage || draft.logoUrl.startsWith('data:')}
                    placeholder={
                      draft.logoUrl.startsWith('data:')
                        ? 'Logo cargado desde archivo'
                        : 'https://'
                    }
                    onChange={(e) => patch({ logoUrl: e.target.value })}
                  />
                  <div className={styles.logoActions}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/svg+xml,image/jpeg,image/webp"
                      className={styles.srOnly}
                      tabIndex={-1}
                      onChange={(e) => void onLogoFile(e)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!canManage}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Cargar archivo
                    </Button>
                    {draft.logoUrl ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={!canManage}
                        onClick={() => patch({ logoUrl: '' })}
                      >
                        Quitar logo
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
              <Input autoComplete="off"
                id={`${formId}-subdomain`}
                label="Dirección de tu página"
                hint={`${draft.subdomain || 'tu-marca'}.experiencebt.com.mx`}
                spellCheck={false}
                value={draft.subdomain}
                error={errors.subdomain}
                requiredMark
                disabled={!canManage}
                onChange={(e) => patch({ subdomain: e.target.value.toLowerCase() })}
              />
              {themeMeta?.customDomain ? (
                <div className={styles.domainReadonly}>
                  <StatusDot tone="success" label="Dirección propia activa" />
                  <code>{themeMeta.customDomain}</code>
                </div>
              ) : null}
            </div>
          </Section>
        </div>

        <aside className={styles.previewCol}>
          <div className={styles.previewSticky}>
            <div className={styles.previewHeader}>
              <div>
                <h2 id={`${formId}-preview`}>Vista previa</h2>
                <p>Página de venta, panel y taquilla.</p>
              </div>
              <Badge tone="info" variant="outline" dot>
                En vivo
              </Badge>
            </div>
            <SegmentedControl
              label="Dónde se ve"
              size="sm"
              fullWidth
              value={previewSurface}
              onValueChange={(value) => setPreviewSurface(value)}
              options={[
                { value: 'storefront', label: 'Página de venta' },
                { value: 'manager', label: 'Panel' },
                { value: 'taquilla', label: 'Taquilla' },
              ]}
            />
            <div className={styles.previewFrame}>
              <BrandPreviews
                surface={previewSurface}
                palette={palette}
                subdomain={draft.subdomain}
                logoUrl={draft.logoUrl}
                logoBroken={logoBroken}
                onLogoError={() => setLogoBroken(true)}
                customDomain={themeMeta?.customDomain}
                wordmark={liveWordmark}
                displayName={draft.displayName}
                adminSubtitle={draft.adminSubtitle}
                boxofficeSubtitle={draft.boxofficeSubtitle}
                supportEmail={draft.supportEmail}
                heroMode={draft.heroMode}
              />
            </div>
          </div>
        </aside>
      </div>

      <Modal
        open={confirmSaveOpen}
        onClose={() => setConfirmSaveOpen(false)}
        title="¿Publicar marca?"
        description="Se aplicará al panel, la taquilla y la página de venta de este cliente."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmSaveOpen(false)}>
              Seguir editando
            </Button>
            <Button
              loading={status === 'saving'}
              loadingLabel="Publicando…"
              onClick={() => void persist()}
            >
              Publicar
            </Button>
          </>
        }
      >
        <p className={styles.confirmCopy}>Tu público verá los cambios en cuanto publiques.</p>
      </Modal>

      <Modal
        open={confirmDiscardOpen}
        onClose={() => setConfirmDiscardOpen(false)}
        title="¿Descartar cambios?"
        description="Se restaurará la última marca publicada."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmDiscardOpen(false)}>
              Conservar borrador
            </Button>
            <Button variant="danger" onClick={resetDraft}>
              Descartar
            </Button>
          </>
        }
      >
        <p className={styles.confirmCopy}>Tienes cambios sin guardar.</p>
      </Modal>
    </div>
  );
}
