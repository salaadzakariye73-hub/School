import crypto from 'crypto';
import type { SmsProviderType } from '../models/SmsNotificationLog.js';

export interface SmsProviderStatus {
  activeProvider: SmsProviderType;
  configured: boolean;
  senderLabel: string;
}

export interface SmsDispatchResult {
  ok: boolean;
  provider: SmsProviderType;
  status: 'sent' | 'simulated' | 'failed';
  messageId: string;
  errorMessage: string;
}

const BLOCKED_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^::1$/,
  /^fc00:/i,
  /^fe80:/i,
];

function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
    if (BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(hostname))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeSomaliPhone(raw: string): {
  valid: boolean;
  normalized: string;
  reason: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { valid: false, normalized: '', reason: 'Missing parent phone number' };
  }

  // Keep leading + if present, strip spaces, dashes, parentheses, dots
  let cleaned = trimmed.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = '+' + cleaned.slice(2);
  }

  // Strip non-digits except leading +
  if (cleaned.startsWith('+')) {
    cleaned = '+' + cleaned.slice(1).replace(/\D/g, '');
  } else {
    cleaned = cleaned.replace(/\D/g, '');
  }

  if (!cleaned) {
    return { valid: false, normalized: '', reason: 'Invalid parent phone format' };
  }

  // Normalize Somalia local formats (061xxxxxxx, 61xxxxxxx, 25261xxxxxxx, +25261xxxxxxx)
  if (!cleaned.startsWith('+')) {
    if (cleaned.startsWith('252') && cleaned.length >= 11 && cleaned.length <= 13) {
      cleaned = '+' + cleaned;
    } else if (cleaned.startsWith('0') && cleaned.length >= 9 && cleaned.length <= 11) {
      cleaned = '+252' + cleaned.slice(1);
    } else if (/^[67]\d{7,9}$/.test(cleaned)) {
      cleaned = '+252' + cleaned;
    } else if (cleaned.length >= 8 && cleaned.length <= 15) {
      cleaned = '+' + cleaned;
    }
  }

  const digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (!/^\d{8,15}$/.test(digits)) {
    return {
      valid: false,
      normalized: cleaned,
      reason: 'Phone number must contain between 8 and 15 digits',
    };
  }

  return {
    valid: true,
    normalized: '+' + digits,
    reason: '',
  };
}

export function getSmsProviderStatus(): SmsProviderStatus {
  const preferred = (process.env.SMS_PROVIDER || '').trim().toLowerCase();

  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const hasTwilio = Boolean(twilioSid && twilioToken && twilioFrom);

  const atKey = (process.env.AFRICAS_TALKING_API_KEY || '').trim();
  const atUser = (process.env.AFRICAS_TALKING_USERNAME || '').trim();
  const atSender = (process.env.AFRICAS_TALKING_SENDER_ID || '').trim();
  const hasAT = Boolean(atKey && atUser);

  const webhookUrl = (process.env.SMS_WEBHOOK_URL || '').trim();
  const hasWebhook = Boolean(webhookUrl && isSafeWebhookUrl(webhookUrl));

  if ((preferred === 'twilio' || !preferred) && hasTwilio) {
    return {
      activeProvider: 'twilio',
      configured: true,
      senderLabel: twilioFrom,
    };
  }

  if ((preferred === 'africastalking' || !preferred) && hasAT) {
    return {
      activeProvider: 'africastalking',
      configured: true,
      senderLabel: atSender || atUser,
    };
  }

  if ((preferred === 'webhook' || !preferred) && hasWebhook) {
    return {
      activeProvider: 'webhook',
      configured: true,
      senderLabel: new URL(webhookUrl).hostname,
    };
  }

  return {
    activeProvider: 'simulator',
    configured: false,
    senderLabel: 'Outbox Simulator',
  };
}

export async function sendSmsMessage(options: {
  to: string;
  body: string;
  senderName?: string;
}): Promise<SmsDispatchResult> {
  const providerInfo = getSmsProviderStatus();
  const { to, body, senderName } = options;

  if (providerInfo.activeProvider === 'twilio') {
    const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const token = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const from = (process.env.TWILIO_FROM_NUMBER || '').trim();

    try {
      const form = new URLSearchParams();
      form.set('To', to);
      form.set('From', from);
      form.set('Body', body);

      const auth = Buffer.from(`${sid}:${token}`).toString('base64');
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: AbortSignal.timeout(15000),
        }
      );

      const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
      if (!res.ok) {
        return {
          ok: false,
          provider: 'twilio',
          status: 'failed',
          messageId: '',
          errorMessage: data?.message || `Twilio error (${res.status})`,
        };
      }

      return {
        ok: true,
        provider: 'twilio',
        status: 'sent',
        messageId: data?.sid || `TW-${crypto.randomUUID().slice(0, 8)}`,
        errorMessage: '',
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'twilio',
        status: 'failed',
        messageId: '',
        errorMessage: err instanceof Error ? err.message : 'Twilio request failed',
      };
    }
  }

  if (providerInfo.activeProvider === 'africastalking') {
    const apiKey = (process.env.AFRICAS_TALKING_API_KEY || '').trim();
    const username = (process.env.AFRICAS_TALKING_USERNAME || '').trim();
    const from = (process.env.AFRICAS_TALKING_SENDER_ID || '').trim();
    const endpoint =
      username.toLowerCase() === 'sandbox'
        ? 'https://api.sandbox.africastalking.com/version1/messaging'
        : 'https://api.africastalking.com/version1/messaging';

    try {
      const form = new URLSearchParams();
      form.set('username', username);
      form.set('to', to);
      form.set('message', body);
      if (from) form.set('from', from);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          apiKey,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      });

      const data = (await res.json().catch(() => ({}))) as {
        SMSMessageData?: {
          Message?: string;
          Recipients?: Array<{ status?: string; messageId?: string; statusCode?: number }>;
        };
      };

      const recipient = data?.SMSMessageData?.Recipients?.[0];
      const accepted =
        res.ok &&
        recipient &&
        (recipient.status === 'Success' || recipient.statusCode === 101 || recipient.statusCode === 100);

      if (!accepted) {
        return {
          ok: false,
          provider: 'africastalking',
          status: 'failed',
          messageId: '',
          errorMessage:
            recipient?.status ||
            data?.SMSMessageData?.Message ||
            `Africa's Talking error (${res.status})`,
        };
      }

      return {
        ok: true,
        provider: 'africastalking',
        status: 'sent',
        messageId: recipient?.messageId || `AT-${crypto.randomUUID().slice(0, 8)}`,
        errorMessage: '',
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'africastalking',
        status: 'failed',
        messageId: '',
        errorMessage: err instanceof Error ? err.message : "Africa's Talking request failed",
      };
    }
  }

  if (providerInfo.activeProvider === 'webhook') {
    const webhookUrl = (process.env.SMS_WEBHOOK_URL || '').trim();
    const webhookToken = (process.env.SMS_WEBHOOK_AUTH_TOKEN || '').trim();
    if (!isSafeWebhookUrl(webhookUrl)) {
      return {
        ok: false,
        provider: 'webhook',
        status: 'failed',
        messageId: '',
        errorMessage: 'Configured SMS_WEBHOOK_URL is not a valid public HTTP(S) endpoint',
      };
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (webhookToken) {
        headers.Authorization = `Bearer ${webhookToken}`;
      }

      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          to,
          message: body,
          sender: senderName || 'School',
        }),
        signal: AbortSignal.timeout(15000),
      });

      const data = (await res.json().catch(() => ({}))) as { messageId?: string; id?: string; error?: string };
      if (!res.ok) {
        return {
          ok: false,
          provider: 'webhook',
          status: 'failed',
          messageId: '',
          errorMessage: data?.error || `SMS webhook error (${res.status})`,
        };
      }

      return {
        ok: true,
        provider: 'webhook',
        status: 'sent',
        messageId: data?.messageId || data?.id || `WH-${crypto.randomUUID().slice(0, 8)}`,
        errorMessage: '',
      };
    } catch (err: unknown) {
      return {
        ok: false,
        provider: 'webhook',
        status: 'failed',
        messageId: '',
        errorMessage: err instanceof Error ? err.message : 'SMS webhook request failed',
      };
    }
  }

  // Simulator / Outbox mode when no external gateway secrets are set in environment
  return {
    ok: true,
    provider: 'simulator',
    status: 'simulated',
    messageId: `SIM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    errorMessage: '',
  };
}
