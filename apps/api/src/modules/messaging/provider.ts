import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

export interface SendMessagePayload {
  toPhone: string;
  body: string;
  templateName?: string;
}

export interface SendMessageResult {
  accepted: boolean;
  provider: string;
  providerMessageId?: string;
  error?: string;
}

export interface MessagingProvider {
  readonly name: string;
  sendText(payload: SendMessagePayload): Promise<SendMessageResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean;
}

export class MockMessagingProvider implements MessagingProvider {
  readonly name = 'mock';

  async sendText(payload: SendMessagePayload): Promise<SendMessageResult> {
    const providerMessageId = `wamid.mock_${crypto.randomBytes(8).toString('hex')}`;
    logger.info({ to: payload.toPhone, providerMessageId }, 'Mock WhatsApp message accepted');
    return {
      accepted: true,
      provider: this.name,
      providerMessageId,
    };
  }

  verifyWebhookSignature(): boolean {
    return true;
  }
}

export class WhatsAppCloudProvider implements MessagingProvider {
  readonly name = 'cloud';

  async sendText(payload: SendMessagePayload): Promise<SendMessageResult> {
    if (!env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || !env.WHATSAPP_CLOUD_ACCESS_TOKEN) {
      return {
        accepted: false,
        provider: this.name,
        error: 'WhatsApp Cloud API credentials are not configured',
      };
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${env.WHATSAPP_CLOUD_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_CLOUD_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: payload.toPhone.replace(/\D/g, ''),
            type: 'text',
            text: { body: payload.body },
          }),
        },
      );
      const data = (await res.json()) as {
        messages?: Array<{ id: string }>;
        error?: { message: string };
      };
      if (!res.ok || !data.messages?.[0]?.id) {
        return {
          accepted: false,
          provider: this.name,
          error: data.error?.message ?? `HTTP ${res.status}`,
        };
      }
      return {
        accepted: true,
        provider: this.name,
        providerMessageId: data.messages[0].id,
      };
    } catch (err) {
      return {
        accepted: false,
        provider: this.name,
        error: err instanceof Error ? err.message : 'Network error calling WhatsApp Cloud API',
      };
    }
  }

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
    if (!env.WHATSAPP_CLOUD_APP_SECRET) return false;
    if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
    const expected = crypto
      .createHmac('sha256', env.WHATSAPP_CLOUD_APP_SECRET)
      .update(rawBody)
      .digest('hex');
    const provided = signatureHeader.slice(7);
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
  }
}

export function getActiveMessagingProvider(): MessagingProvider {
  if (
    env.WHATSAPP_PROVIDER === 'cloud' &&
    env.WHATSAPP_CLOUD_PHONE_NUMBER_ID &&
    env.WHATSAPP_CLOUD_ACCESS_TOKEN
  ) {
    return new WhatsAppCloudProvider();
  }
  return new MockMessagingProvider();
}
