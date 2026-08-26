import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import { Logger } from '@nestjs/common';
import type { BadgeService } from '../badges/badge.service';
import {
  processRegistrationMailJob,
  REGISTRATION_MAIL_JOB_BADGE,
  REGISTRATION_MAIL_JOB_CONFIRMATION_LINK,
} from './mail.service';

const silentLogger = {
  log: () => undefined,
  warn: () => undefined,
  debug: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const STUDENT_REGISTRATION = {
  id: 'reg-estudiante-1',
  uuid: 'uuid-estudiante-1',
  kind: 'estudiante',
  nombre: 'Ana',
  apellidoPaterno: 'Pérez',
  email: 'ana@example.com',
  confirmationToken: 'tok-estudiante-abc',
  empresa: null,
  cargo: null,
  qrPayload: 'https://app.example/validar/uuid-estudiante-1',
};

const QR_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function createPrismaMock(registration: typeof STUDENT_REGISTRATION | null) {
  return {
    registration: {
      findUnique: mock.fn(async () => registration),
    },
  };
}

function createBadgesMock() {
  return {
    generatePreview: mock.fn(async () => ({
      kind: 'estudiante',
      nombre: 'Ana Pérez',
      qrDataUrl: QR_DATA_URL,
      color: '#1E6AE9',
    })),
  } as unknown as BadgeService & {
    generatePreview: ReturnType<typeof mock.fn>;
  };
}

function htmlFromFetch(fetchMock: ReturnType<typeof mock.fn>): string {
  assert.equal(fetchMock.mock.calls.length, 1, 'expected one Brevo fetch');
  const init = fetchMock.mock.calls[0].arguments[1] as RequestInit;
  const body = JSON.parse(String(init.body)) as { htmlContent: string };
  return body.htmlContent;
}

describe('processRegistrationMailJob', () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: ReturnType<typeof mock.fn>;

  beforeEach(() => {
    fetchMock = mock.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => '',
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    mock.restoreAll();
  });

  it('confirmation-link builds HTML with confirmar/ and does not require QR', async () => {
    const prisma = createPrismaMock(STUDENT_REGISTRATION);
    const badges = createBadgesMock();

    await processRegistrationMailJob({
      prisma: prisma as never,
      badges,
      registrationId: STUDENT_REGISTRATION.id,
      publicAppUrl: 'https://app.example',
      jobName: REGISTRATION_MAIL_JOB_CONFIRMATION_LINK,
      apiKey: 'test-brevo-key',
      senderEmail: 'noreply@example.com',
      senderName: 'Test Sender',
      logger: silentLogger,
    });

    const html = htmlFromFetch(fetchMock);

    assert.match(html, /confirmar\//);
    assert.match(
      html,
      /https:\/\/app\.example\/confirmar\/tok-estudiante-abc/,
    );
    assert.doesNotMatch(html, /data:image\/png/);
    assert.doesNotMatch(html, /Código QR/i);
    assert.equal(
      badges.generatePreview.mock.calls.length,
      0,
      'confirmation-link must not call BadgeService',
    );
  });

  it('badge job includes QR from BadgeService', async () => {
    const prisma = createPrismaMock(STUDENT_REGISTRATION);
    const badges = createBadgesMock();

    await processRegistrationMailJob({
      prisma: prisma as never,
      badges,
      registrationId: STUDENT_REGISTRATION.id,
      jobName: REGISTRATION_MAIL_JOB_BADGE,
      apiKey: 'test-brevo-key',
      senderEmail: 'noreply@example.com',
      senderName: 'Test Sender',
      logger: silentLogger,
    });

    assert.equal(badges.generatePreview.mock.calls.length, 1);

    const html = htmlFromFetch(fetchMock);
    assert.match(html, /data:image\/png/);
    assert.ok(html.includes(QR_DATA_URL));
    assert.match(html, /Código QR de registro/);
    assert.doesNotMatch(html, /confirmar\//);
  });
});
