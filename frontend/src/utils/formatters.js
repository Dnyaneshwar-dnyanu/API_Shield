export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatPrice(priceCents, monthlyPrice) {
  const num =
    priceCents != null
      ? Number(priceCents) / 100
      : monthlyPrice != null
      ? Number(monthlyPrice)
      : 0;
  if (!Number.isFinite(num) || num <= 0) return '₹0';
  return Number.isInteger(num) ? `₹${num}` : `₹${num.toFixed(2)}`;
}

export function maskApiKey(rawKey, prefixFallback = '') {
  if (rawKey && rawKey.length > 16) {
    return `${rawKey.slice(0, 13)}...${rawKey.slice(-4)}`;
  }
  if (prefixFallback) {
    const clean = prefixFallback.replace(/^ash_live_/, '');
    return `ash_live_${clean}...••••`;
  }
  return '••••••••••••';
}

export function getStatusCodeBadgeClass(statusCode) {
  const code = Number(statusCode);
  if (code >= 200 && code < 300) {
    return 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30';
  }
  if (code >= 300 && code < 400) {
    return 'bg-sky-500/10 text-sky-400 border border-sky-500/30';
  }
  if (code === 429) {
    return 'bg-amber-500/10 text-amber-400 border border-amber-500/30';
  }
  return 'bg-rose-500/10 text-rose-400 border border-rose-500/30';
}

export function formatNotificationBody(item, lookup = {}) {
  const { apisById = {}, plansById = {} } = lookup;
  let parsed = {};
  const raw = item?.contentPayload;

  if (typeof raw === 'string' && raw.trim().startsWith('{')) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
  } else if (raw && typeof raw === 'object') {
    parsed = raw;
  }

  const apiName =
    parsed.apiName ||
    (parsed.apiId && apisById[parsed.apiId]?.name) ||
    null;
  const planName =
    parsed.planName ||
    (parsed.planId && plansById[parsed.planId]?.name) ||
    null;
  const quotaVal = parsed.quotaMonthly ?? (parsed.planId && plansById[parsed.planId]?.quotaMonthly);
  const quotaNum = quotaVal != null && !Number.isNaN(Number(quotaVal))
    ? Number(quotaVal).toLocaleString()
    : null;

  switch (item?.templateKey) {
    case 'SUBSCRIPTION_ACTIVATED': {
      const apiPart = apiName ? apiName : 'your API';
      const planDetail = [planName, quotaNum ? `${quotaNum} req/mo` : null].filter(Boolean).join(' — ');
      return `Your subscription to ${apiPart}${planDetail ? ` (${planDetail})` : ''} is now active.`;
    }
    case 'SUBSCRIPTION_CANCELLED':
      return `Your subscription${apiName ? ` to ${apiName}` : ''} has been cancelled and associated API keys have been deactivated.`;
    case 'PAYMENT_SUCCESS': {
      const currency = parsed.currency || 'INR';
      const amount = parsed.amount || '0.00';
      const symbol = currency === 'INR' ? '₹' : `${currency} `;
      return `Payment of ${symbol}${amount}${apiName ? ` for ${apiName}` : ''} succeeded. Your subscription is active.`;
    }
    case 'PAYMENT_FAILED':
      return `Payment failed${parsed.reason ? `: ${parsed.reason}` : ''}. Please retry from My Subscriptions.`;
    case 'KEY_GENERATED':
      return `A new API key${parsed.prefix ? ` (${parsed.prefix}...)` : ''} was generated${apiName ? ` for ${apiName}` : ''}.`;
    case 'KEY_REVOKED':
      return `An API key was revoked${parsed.reason ? ` (${parsed.reason})` : ''} and will no longer authenticate requests.`;
    case 'WELCOME_EMAIL':
      return `Welcome to APIShield${parsed.name ? `, ${parsed.name}` : ''}! Your account is ready to browse APIs and generate keys.`;
    case 'DIRECT_ALERT':
      return parsed.message || item?.message || item?.title || 'System notification received.';
    default:
      if (item?.message && !item.message.trim().startsWith('{')) {
        return item.message;
      }
      if (parsed.message) return parsed.message;
      if (typeof raw === 'string' && !raw.trim().startsWith('{')) return raw;
      return item?.title || 'Notification update received.';
  }
}
