/**
 * Indian Vehicle Registration, E.164 Phone, INR Paise & IST Date Utilities.
 * All money is strictly integer paise (never floating-point rupees).
 */

const STANDARD_PLATE_REGEX = /^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{1,4})$/;
const BH_PLATE_REGEX = /^(\d{2})(BH)(\d{4})([A-Z]{1,2})$/;
const OLD_PLATE_REGEX = /^([A-Z]{2,3})(\d{1,4})$/;

/**
 * Strips spaces/hyphens and uppercases an Indian vehicle registration plate.
 */
export function normalizeIndianPlate(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase().trim();
}

/**
 * Validates whether a raw or normalized plate matches standard Indian, BH-series, or legacy formats.
 */
export function isValidIndianPlate(raw: string): boolean {
  const norm = normalizeIndianPlate(raw);
  return (
    STANDARD_PLATE_REGEX.test(norm) ||
    BH_PLATE_REGEX.test(norm) ||
    OLD_PLATE_REGEX.test(norm)
  );
}

/**
 * Formats a normalized plate for display: e.g. "KL05AB1234" -> "KL 05 AB 1234", "22BH1234AA" -> "22 BH 1234 AA".
 */
export function formatIndianPlate(raw: string): string {
  const norm = normalizeIndianPlate(raw);
  const std = STANDARD_PLATE_REGEX.exec(norm);
  if (std) {
    return `${std[1]} ${std[2]} ${std[3]} ${std[4]?.padStart(4, '0')}`;
  }
  const bh = BH_PLATE_REGEX.exec(norm);
  if (bh) {
    return `${bh[1]} ${bh[2]} ${bh[3]} ${bh[4]}`;
  }
  const old = OLD_PLATE_REGEX.exec(norm);
  if (old) {
    return `${old[1]} ${old[2]}`;
  }
  return norm;
}

/**
 * Normalizes an Indian mobile number or international E.164 number.
 * Defaults bare 10-digit numbers starting with 6-9 to +91.
 */
export function normalizePhoneE164(raw: string, defaultCountryCode = '+91'): string {
  const cleaned = raw.replace(/[\s()-]+/g, '').trim();
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  if (cleaned.startsWith('00')) {
    return `+${cleaned.slice(2)}`;
  }
  if (cleaned.length === 10 && /^[6-9]\d{9}$/.test(cleaned)) {
    return `${defaultCountryCode}${cleaned}`;
  }
  if (cleaned.length === 11 && cleaned.startsWith('0') && /^0[6-9]\d{9}$/.test(cleaned)) {
    return `${defaultCountryCode}${cleaned.slice(1)}`;
  }
  if (cleaned.length === 12 && cleaned.startsWith('91') && /^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function isValidPhoneE164(raw: string): boolean {
  const norm = normalizePhoneE164(raw);
  if (norm.startsWith('+91')) {
    return /^\+91[6-9]\d{9}$/.test(norm);
  }
  return /^\+[1-9]\d{7,14}$/.test(norm);
}

/**
 * Formats integer paise into Indian Rupee grouping (e.g. 12500000 -> "₹1,25,000").
 */
export function formatINRFromPaise(
  paise: number,
  options: { showDecimals?: boolean } = {},
): string {
  if (!Number.isInteger(paise)) {
    throw new Error(`Expected integer paise, received: ${paise}`);
  }
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;

  const formattedRupees = new Intl.NumberFormat('en-IN').format(rupees);
  const sign = isNegative ? '-' : '';

  if (options.showDecimals || remPaise > 0) {
    return `${sign}₹${formattedRupees}.${String(remPaise).padStart(2, '0')}`;
  }
  return `${sign}₹${formattedRupees}`;
}

/**
 * Converts a rupee string/number input into exact integer paise without float drift.
 */
export function rupeesToPaise(rupees: number | string): number {
  const str = String(rupees).trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(str)) {
    throw new Error(`Invalid rupee amount: ${rupees}`);
  }
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [whole = '0', frac = ''] = unsigned.split('.');
  const paise = parseInt(whole, 10) * 100 + parseInt(frac.padEnd(2, '0'), 10);
  return negative ? -paise : paise;
}

/**
 * Formats a Date or ISO string in Asia/Kolkata as "DD MMM YYYY" (e.g. "05 Dec 2026").
 */
export function formatDateIST(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}
