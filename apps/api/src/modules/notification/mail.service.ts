import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

import { aTexto, envolver } from './correo-plantilla';

type MailAttachment = { filename: string; content: Buffer };

/**
 * Envío transaccional: Brevo API (BREVO_API_KEY) o SMTP clásico.
 * La clave xkeysib- de Brevo es de API; no sirve sola como password SMTP.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    if (host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get('SMTP_PORT') ?? 587),
        secure: false,
        auth: {
          user: this.config.get('SMTP_USER'),
          pass: this.config.get('SMTP_PASSWORD'),
        },
      });
    }
  }

  private brevoKey() {
    return this.config.get<string>('BREVO_API_KEY')?.trim() || '';
  }

  /** True when Brevo API or SMTP can actually deliver (not log-only /dev). */
  isConfigured(): boolean {
    return Boolean(this.brevoKey() || this.transporter);
  }

  /** Channel staff/UI can surface when mail is missing. */
  deliveryChannel(): 'brevo' | 'smtp' | 'none' {
    if (this.brevoKey()) return 'brevo';
    if (this.transporter) return 'smtp';
    return 'none';
  }

  private fromAddress() {
    return (
      this.config.get<string>('MAIL_FROM')?.trim() ||
      this.config.get<string>('SMTP_FROM')?.trim() ||
      'noreply@experiencebt.com.mx'
    );
  }

  private fromName() {
    return this.brandName();
  }

  private brandName() {
    const branded = this.config.get<string>('MAIL_BRAND')?.trim();
    if (branded) return branded;
    return 'ExperienceBT';
  }

  async send(opts: {
    to: string;
    subject: string;
    html: string;
    attachments?: MailAttachment[];
    wrap?: boolean;
    /** Nombre de la tienda: encabeza el correo y firma el remitente. */
    marca?: string | null;
    /** Lo que se lee junto al asunto en la bandeja. */
    avance?: string;
  }) {
    const marca = opts.marca?.trim();
    const html =
      opts.wrap !== false
        ? envolver({ cuerpo: opts.html, asunto: opts.subject, marca: marca || this.brandName(), avance: opts.avance })
        : opts.html;
    const text = aTexto(opts.html);
    const fromName = marca || this.fromName();
    const key = this.brevoKey();

    if (key) {
      return this.sendViaBrevo({
        key,
        to: opts.to,
        subject: opts.subject,
        html,
        text,
        fromName,
        attachments: opts.attachments,
      });
    }

    if (!this.transporter) {
      this.logger.log(`[MAIL DEV] → ${opts.to}: ${opts.subject}`);
      return { sent: false, dev: true };
    }

    await this.transporter.sendMail({
      from: { name: fromName, address: this.fromAddress() },
      to: opts.to,
      subject: opts.subject,
      html,
      text,
      attachments: opts.attachments,
    });
    return { sent: true };
  }

  private async sendViaBrevo(opts: {
    key: string;
    to: string;
    subject: string;
    html: string;
    text: string;
    fromName: string;
    attachments?: MailAttachment[];
  }) {
    const payload: Record<string, unknown> = {
      sender: { email: this.fromAddress(), name: opts.fromName },
      to: [{ email: opts.to }],
      subject: opts.subject,
      htmlContent: opts.html,
      textContent: opts.text,
    };

    if (opts.attachments?.length) {
      payload.attachment = opts.attachments.map((a) => ({
        name: a.filename,
        content: a.content.toString('base64'),
      }));
    }

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': opts.key,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      this.logger.error(`Brevo ${res.status}: ${detail.slice(0, 400)}`);
      throw new Error(`Brevo mail failed (${res.status})`);
    }

    return { sent: true };
  }
}
