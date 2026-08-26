# Audit 02 — Email flow parity (legacy Flask ↔ Nest mail queue)

**Date:** 2026-07-30  
**Scope:** `backend/app.py` (`enviar_correo_confirmacion`, `enviar_correo_gafete`, confirm routes), `apps/api/src/mail/mail.service.ts`, `apps/api/src/worker.ts`, `apps/api/src/registrations/registrations.service.ts`  
**Deploy:** none (audit + local fix only)

## Verdict

**FAIL (critical) — mitigated in-repo**

Nest collapsed both emails into one BullMQ job (`confirmation`) that always rendered the **QR / gafete** HTML. That job was enqueued on **create**, so registrants could receive a boleto before confirming. `confirmByToken` set `confirmado=true` but **never** enqueued badge mail.

**Mitigation applied (this change set):**

- Split jobs: `confirmation-link` vs `badge`
- `enqueueConfirmationLink` on create; `enqueueBadge` after confirm
- Confirmation HTML builds `PUBLIC_APP_URL/confirmar/{token}` or `/confirmar_generico/{token}`
- Badge HTML keeps QR + GABOR brand + canje leyenda

---

## Legacy flow (`backend/app.py`)

| Step | When | What |
|------|------|------|
| 1 | Register (alumno / empresario / elisa) | Persist `confirmado=False`; build signed token URL; call `enviar_correo_confirmacion` |
| 2 | User clicks link | `/confirmar/<token>` (alumnos) or `/confirmar_generico/<token>` (empresario / elisa) |
| 3 | Confirm handler | Set `confirmado=True`; generate QR bytes; call `enviar_correo_gafete` (PDF attachment) |

### Confirmation email (legacy)

- Subject: `Confirma tu registro - {titulo_evento}`
- Body: greeting + CTA button to confirmation URL
- **No QR, no PDF**

### Gafete email (legacy)

- Subject varies by tipo (empresario / elisa / alumno)
- Body: short success copy + folio
- Attachment: PDF gafete with embedded QR

### Confirmation URL paths (legacy)

| Kind | Route |
|------|-------|
| Alumno (`estudiante`) | `/confirmar/{token}` |
| Empresario / Elisa | `/confirmar_generico/{token}` |

---

## Nest before (broken)

| Step | Behavior | Parity |
|------|----------|--------|
| Create → `finalizeCreate` | `enqueueConfirmation(id)` → job name `confirmation` | Wrong |
| Worker / `processRegistrationMailJob` | Always built **badge HTML with QR** + canje | Wrong for create |
| Confirmation link in email | **Absent** | Fail |
| `confirmByToken` | `confirmado=true` only; **no mail enqueue** | Fail |

**User-visible failure modes:**

1. QR / boleto arrives before the user confirms attendance.
2. After clicking confirm, **no** gafete/boleto email is sent.
3. No clickable confirm link in the first email (cannot complete the loop via mail alone).

---

## Nest after (this fix)

| Step | Behavior |
|------|----------|
| Create → `finalizeCreate` | `mail.enqueueConfirmationLink(id)` → job `confirmation-link` |
| Worker on `confirmation-link` | `processConfirmationLinkMailJob` — CTA only |
| Confirm URL | `{PUBLIC_APP_URL}/{confirmar\|confirmar_generico}/{confirmationToken}` |
| `confirmByToken` (first time) | `confirmado=true` then `mail.enqueueBadge(id)` → job `badge` |
| Worker on `badge` | `processBadgeMailJob` — QR + GABOR + canje leyenda HTML (primary) + optional pdfkit PDF (name+QR) |
| Re-confirm | No second badge enqueue (already confirmed branch) |

### Job names

| Constant | Job name | Enqueued from |
|----------|----------|---------------|
| `REGISTRATION_MAIL_JOB_CONFIRMATION_LINK` | `confirmation-link` | create |
| `REGISTRATION_MAIL_JOB_BADGE` | `badge` | `confirmByToken` |

Legacy Redis jobs named `confirmation` (old create enqueue) are processed as **confirmation-link** so leftover create-time jobs do not send QR early.

### Confirmation path by `kind`

| `kind` | Path |
|--------|------|
| `estudiante` | `/confirmar/{token}` |
| `empresa`, `elisa` | `/confirmar_generico/{token}` |

Helper: `confirmationPathForKind()` in `mail.service.ts`.

---

## Intentional deltas (not bugs)

| Topic | Note |
|-------|------|
| Badge delivery | Nest sends **inline QR HTML** (primary) + optional **simple PDF** attachment (name + QR via pdfkit). Legacy used a richer ReportLab PDF with cartel image; Nest PDF is intentionally minimal. |
| QR payload | Nest QR encodes `{PUBLIC_APP_URL}/validar/{uuid}` (see audit 03). Legacy used numeric / tagged ids. |
| Brand / canje | Nest badge mail includes GABOR header + `PLACEHOLDER_CANJE_LEYENDA` (boceto). Legacy PDF did not have that copy. |

### PDF attachment (pdfkit)

- Dependency: `pdfkit` already in `apps/api` → implemented in `BadgeService.generateSimplePdf`.
- Worker `processBadgeMailJob` builds HTML first, then attempts PDF; on PDF failure logs a warning and still sends HTML-only.
- Brevo payload uses `attachment: [{ name, content: base64 }]` (same shape as legacy).
- **ACCEPTED:** HTML digital boleto is the source of truth; PDF is a convenience printout, not a pixel-perfect legacy clone.

---

## Files touched

- `apps/api/src/mail/mail.service.ts` — split enqueue + processors + HTML builders; Brevo attachment on badge
- `apps/api/src/badges/badge.service.ts` — `generateSimplePdf` (pdfkit name+QR)
- `apps/api/src/worker.ts` — dispatch by job name
- `apps/api/src/registrations/registrations.service.ts` — create → link; confirm → badge
- `scripts/audits/02-email-flow.md` — this document

---

## Manual check (local, no deploy)

1. Register estudiante / empresa / elisa with `API_KEYY` empty → worker logs confirmation-link HTML containing the expected path.
2. Hit confirm endpoint / web `/confirmar…` → `confirmado=true` and worker logs badge HTML with QR data URL + canje block; log notes PDF attachment filename when generated.
3. Confirm again → no second badge job.
