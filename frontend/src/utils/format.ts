/**
 * Safely converts any value (string, number, null, undefined) to a number,
 * then formats it with the given number of decimal places.
 *
 * PostgreSQL NUMERIC/DECIMAL columns are serialised as strings by the `pg`
 * driver, so never call `.toFixed()` directly on a value from the API.
 *
 * Usage:
 *   fmt(invoice.total_amount)        → "150.00"
 *   fmt(invoice.total_amount, 0)     → "150"
 *   fmt(undefined)                   → "0.00"
 */
export const fmt = (value: unknown, decimals = 2): string => {
  const num = parseFloat(String(value ?? 0));
  return (isNaN(num) ? 0 : num).toFixed(decimals);
};

/**
 * Returns a numeric value safely coerced from any API response field.
 * Useful when you need to do arithmetic on the result before formatting.
 *
 * Usage:
 *   const total = toNum(inv.total_amount) - toNum(inv.amount_paid);
 */
export const toNum = (value: unknown): number => {
  const num = parseFloat(String(value ?? 0));
  return isNaN(num) ? 0 : num;
};

/**
 * Capitalizes the first letter of each space-separated word in a person's name.
 * Pass `trim = true` before submitting to clean leading/trailing whitespace.
 */
export const capitalizeName = (value: string, trim = false): string => {
  const normalized = (value || '').replace(/(^|\s+)([a-z\u00e0-\u00ff])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
  return trim ? normalized.trim().replace(/\s+/g, ' ') : normalized;
};

/**
 * Resolves a human-friendly display name for the logged-in user (never falling back to role labels).
 */
export const getUserDisplayName = (
  user?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null,
  fallback = 'User'
): string => {
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim();
  if (fullName) return fullName;
  const emailPrefix = user?.email?.split('@')[0]?.replace(/[._-]+/g, ' ').trim();
  if (emailPrefix) return capitalizeName(emailPrefix, true);
  return fallback;
};

/**
 * Computes two-letter initials from the user's first name and last name.
 */
export const getUserInitials = (
  user?: { firstName?: string | null; lastName?: string | null; email?: string | null } | null,
  fallback = 'U'
): string => {
  const first = (user?.firstName || '').trim().replace(/^Dr\.?\s+/i, '');
  const last = (user?.lastName || '').trim();
  if (first && last) {
    return `${first[0]}${last[0]}`.toUpperCase();
  }
  if (first) {
    const parts = first.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return first.slice(0, 2).toUpperCase();
  }
  const emailPrefix = user?.email?.split('@')[0]?.replace(/[^a-zA-Z0-9]+/g, ' ').trim();
  if (emailPrefix) {
    const parts = emailPrefix.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return emailPrefix.slice(0, 2).toUpperCase();
  }
  return fallback;
};
