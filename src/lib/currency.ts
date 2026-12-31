export interface CurrencyInfo {
  countryCode: string;
  code: string;
  symbol: string;
  locale: string;
  name: string;
}

const COUNTRY_CURRENCY_MAP: Record<string, string> = {
  AF: 'AFN',
  AL: 'ALL',
  DZ: 'DZD',
  AS: 'USD',
  AD: 'EUR',
  AO: 'AOA',
  AI: 'XCD',
  AG: 'XCD',
  AR: 'ARS',
  AM: 'AMD',
  AW: 'AWG',
  AU: 'AUD',
  AT: 'EUR',
  AZ: 'AZN',
  BS: 'BSD',
  BH: 'BHD',
  BD: 'BDT',
  BB: 'BBD',
  BY: 'BYN',
  BE: 'EUR',
  BZ: 'BZD',
  BJ: 'XOF',
  BM: 'BMD',
  BT: 'BTN',
  BO: 'BOB',
  BA: 'BAM',
  BW: 'BWP',
  BR: 'BRL',
  VG: 'USD',
  BN: 'BND',
  BG: 'BGN',
  BF: 'XOF',
  BI: 'BIF',
  KH: 'KHR',
  CM: 'XAF',
  CA: 'CAD',
  CV: 'CVE',
  KY: 'KYD',
  CF: 'XAF',
  TD: 'XAF',
  CL: 'CLP',
  CN: 'CNY',
  CO: 'COP',
  KM: 'KMF',
  CG: 'XAF',
  CD: 'CDF',
  CK: 'NZD',
  CR: 'CRC',
  CI: 'XOF',
  HR: 'EUR',
  CU: 'CUP',
  CW: 'ANG',
  CY: 'EUR',
  CZ: 'CZK',
  DK: 'DKK',
  DJ: 'DJF',
  DM: 'XCD',
  DO: 'DOP',
  EC: 'USD',
  EG: 'EGP',
  SV: 'USD',
  GQ: 'XAF',
  ER: 'ERN',
  EE: 'EUR',
  SZ: 'SZL',
  ET: 'ETB',
  FK: 'FKP',
  FO: 'DKK',
  FJ: 'FJD',
  FI: 'EUR',
  FR: 'EUR',
  GF: 'EUR',
  PF: 'XPF',
  GA: 'XAF',
  GM: 'GMD',
  GE: 'GEL',
  DE: 'EUR',
  GH: 'GHS',
  GI: 'GIP',
  GR: 'EUR',
  GL: 'DKK',
  GD: 'XCD',
  GP: 'EUR',
  GU: 'USD',
  GT: 'GTQ',
  GN: 'GNF',
  GW: 'XOF',
  GY: 'GYD',
  HT: 'HTG',
  HN: 'HNL',
  HK: 'HKD',
  HU: 'HUF',
  IS: 'ISK',
  IN: 'INR',
  ID: 'IDR',
  IR: 'IRR',
  IQ: 'IQD',
  IE: 'EUR',
  IL: 'ILS',
  IT: 'EUR',
  JM: 'JMD',
  JP: 'JPY',
  JO: 'JOD',
  KZ: 'KZT',
  KE: 'KES',
  KI: 'AUD',
  XK: 'EUR',
  KW: 'KWD',
  KG: 'KGS',
  LA: 'LAK',
  LV: 'EUR',
  LB: 'LBP',
  LS: 'LSL',
  LR: 'LRD',
  LY: 'LYD',
  LI: 'CHF',
  LT: 'EUR',
  LU: 'EUR',
  MO: 'MOP',
  MG: 'MGA',
  MW: 'MWK',
  MY: 'MYR',
  MV: 'MVR',
  ML: 'XOF',
  MT: 'EUR',
  MH: 'USD',
  MQ: 'EUR',
  MR: 'MRU',
  MU: 'MUR',
  MX: 'MXN',
  FM: 'USD',
  MD: 'MDL',
  MC: 'EUR',
  MN: 'MNT',
  ME: 'EUR',
  MS: 'XCD',
  MA: 'MAD',
  MZ: 'MZN',
  MM: 'MMK',
  NA: 'NAD',
  NR: 'AUD',
  NP: 'NPR',
  NL: 'EUR',
  NC: 'XPF',
  NZ: 'NZD',
  NI: 'NIO',
  NE: 'XOF',
  NG: 'NGN',
  KP: 'KPW',
  MK: 'MKD',
  MP: 'USD',
  NO: 'NOK',
  OM: 'OMR',
  PK: 'PKR',
  PW: 'USD',
  PS: 'ILS',
  PA: 'PAB',
  PG: 'PGK',
  PY: 'PYG',
  PE: 'PEN',
  PH: 'PHP',
  PL: 'PLN',
  PT: 'EUR',
  PR: 'USD',
  QA: 'QAR',
  RE: 'EUR',
  RO: 'RON',
  RU: 'RUB',
  RW: 'RWF',
  KN: 'XCD',
  LC: 'XCD',
  VC: 'XCD',
  WS: 'WST',
  SM: 'EUR',
  ST: 'STN',
  SA: 'SAR',
  SN: 'XOF',
  RS: 'RSD',
  SC: 'SCR',
  SL: 'SLL',
  SG: 'SGD',
  SX: 'ANG',
  SK: 'EUR',
  SI: 'EUR',
  SB: 'SBD',
  SO: 'SOS',
  ZA: 'ZAR',
  KR: 'KRW',
  SS: 'SSP',
  ES: 'EUR',
  LK: 'LKR',
  SD: 'SDG',
  SR: 'SRD',
  SE: 'SEK',
  CH: 'CHF',
  SY: 'SYP',
  TW: 'TWD',
  TJ: 'TJS',
  TZ: 'TZS',
  TH: 'THB',
  TL: 'USD',
  TG: 'XOF',
  TO: 'TOP',
  TT: 'TTD',
  TN: 'TND',
  TR: 'TRY',
  TM: 'TMT',
  TC: 'USD',
  TV: 'AUD',
  UG: 'UGX',
  UA: 'UAH',
  AE: 'AED',
  GB: 'GBP',
  US: 'USD',
  UY: 'UYU',
  VI: 'USD',
  UZ: 'UZS',
  VU: 'VUV',
  VA: 'EUR',
  VE: 'VES',
  VN: 'VND',
  YE: 'YER',
  ZM: 'ZMW',
  ZW: 'ZWL',
};

const COUNTRY_LOCALE_OVERRIDES: Record<string, string> = {
  IN: 'en-IN',
  US: 'en-US',
  GB: 'en-GB',
  CA: 'en-CA',
  AU: 'en-AU',
  NZ: 'en-NZ',
  SG: 'en-SG',
  HK: 'en-HK',
  IE: 'en-IE',
  ZA: 'en-ZA',
  PH: 'en-PH',
  NG: 'en-NG',
  KE: 'en-KE',
  GH: 'en-GH',
  PK: 'en-PK',
  MY: 'en-MY',
  DE: 'de-DE',
  FR: 'fr-FR',
  ES: 'es-ES',
  IT: 'it-IT',
  NL: 'nl-NL',
  PT: 'pt-PT',
  BR: 'pt-BR',
  MX: 'es-MX',
  JP: 'ja-JP',
  KR: 'ko-KR',
  CN: 'zh-CN',
  TW: 'zh-TW',
  AE: 'en-AE',
  SA: 'en-SA',
  QA: 'en-QA',
  KW: 'en-KW',
  BH: 'en-BH',
  OM: 'en-OM',
  CH: 'de-CH',
  SE: 'sv-SE',
  NO: 'nb-NO',
  DK: 'da-DK',
  PL: 'pl-PL',
  TR: 'tr-TR',
  ID: 'id-ID',
  TH: 'th-TH',
  VN: 'vi-VN',
  RU: 'ru-RU',
};

const SYMBOL_OVERRIDES: Record<string, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: '¥',
  KRW: '₩',
  CAD: 'CA$',
  AUD: 'A$',
  NZD: 'NZ$',
  SGD: 'S$',
  HKD: 'HK$',
  AED: 'AED ',
  SAR: 'SAR ',
  QAR: 'QAR ',
  KWD: 'KWD ',
  BHD: 'BHD ',
  OMR: 'OMR ',
  PKR: 'Rs ',
  NPR: 'Rs ',
  LKR: 'Rs ',
  BDT: '৳',
  PHP: '₱',
  THB: '฿',
  VND: '₫',
  IDR: 'Rp ',
  MYR: 'RM ',
  NGN: '₦',
  ZAR: 'R ',
  BRL: 'R$',
  MXN: 'MX$',
  CHF: 'CHF ',
  SEK: 'kr ',
  NOK: 'kr ',
  DKK: 'kr ',
  PLN: 'zł',
  TRY: '₺',
  RUB: '₽',
  ILS: '₪',
  EGP: 'E£',
  KES: 'KSh ',
  GHS: 'GH₵',
  TWD: 'NT$',
  UAH: '₴',
};

const CURRENCY_NAMES: Record<string, string> = {
  INR: 'Indian Rupee',
  USD: 'US Dollar',
  EUR: 'Euro',
  GBP: 'British Pound',
  CAD: 'Canadian Dollar',
  AUD: 'Australian Dollar',
  NZD: 'New Zealand Dollar',
  SGD: 'Singapore Dollar',
  HKD: 'Hong Kong Dollar',
  JPY: 'Japanese Yen',
  CNY: 'Chinese Yuan',
  KRW: 'South Korean Won',
  AED: 'UAE Dirham',
  SAR: 'Saudi Riyal',
  QAR: 'Qatari Riyal',
  KWD: 'Kuwaiti Dinar',
  BHD: 'Bahraini Dinar',
  OMR: 'Omani Rial',
  PKR: 'Pakistani Rupee',
  BDT: 'Bangladeshi Taka',
  NPR: 'Nepalese Rupee',
  LKR: 'Sri Lankan Rupee',
  MYR: 'Malaysian Ringgit',
  IDR: 'Indonesian Rupiah',
  PHP: 'Philippine Peso',
  THB: 'Thai Baht',
  VND: 'Vietnamese Dong',
  ZAR: 'South African Rand',
  NGN: 'Nigerian Naira',
  KES: 'Kenyan Shilling',
  GHS: 'Ghanaian Cedi',
  EGP: 'Egyptian Pound',
  BRL: 'Brazilian Real',
  MXN: 'Mexican Peso',
  CHF: 'Swiss Franc',
  SEK: 'Swedish Krona',
  NOK: 'Norwegian Krone',
  DKK: 'Danish Krone',
  PLN: 'Polish Zloty',
  TRY: 'Turkish Lira',
  RUB: 'Russian Ruble',
  ILS: 'Israeli Shekel',
  TWD: 'Taiwan Dollar',
  UAH: 'Ukrainian Hryvnia',
};

const STORAGE_LAST_COUNTRY_KEY = 'ff_selected_country_code';
const STORAGE_USER_COUNTRY_PREFIX = 'ff_user_country_';

let activeCountryCode = 'IN';

function resolveSymbol(code: string, locale: string): string {
  if (SYMBOL_OVERRIDES[code]) return SYMBOL_OVERRIDES[code];
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).formatToParts(0);
    const sym = parts.find((p) => p.type === 'currency')?.value;
    if (sym) return sym.length > 2 ? `${sym} ` : sym;
  } catch {
    // Fallback below
  }
  return `${code} `;
}

function resolveCurrencyName(code: string, locale: string): string {
  if (CURRENCY_NAMES[code]) return CURRENCY_NAMES[code];
  try {
    if (typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames([locale, 'en'], { type: 'currency' });
      const name = display.of(code);
      if (name) return name;
    }
  } catch {
    // Fallback below
  }
  return code;
}

export function getCurrencyForCountry(countryCode?: string): CurrencyInfo {
  const normalized = (countryCode || 'IN').trim().toUpperCase();
  const validCountry = COUNTRY_CURRENCY_MAP[normalized] ? normalized : 'IN';
  const code = COUNTRY_CURRENCY_MAP[validCountry] || 'INR';
  const locale = COUNTRY_LOCALE_OVERRIDES[validCountry] || 'en-US';
  const symbol = resolveSymbol(code, locale);
  const name = resolveCurrencyName(code, locale);
  return {
    countryCode: validCountry,
    code,
    symbol,
    locale,
    name,
  };
}

export function setActiveCurrencyCountry(countryCode?: string): CurrencyInfo {
  const info = getCurrencyForCountry(countryCode);
  activeCountryCode = info.countryCode;
  return info;
}

export function getActiveCurrency(): CurrencyInfo {
  return getCurrencyForCountry(activeCountryCode);
}

export function formatNumberForCurrency(value: number, currency?: CurrencyInfo): string {
  const active = currency || getActiveCurrency();
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  try {
    return safe.toLocaleString(active.locale);
  } catch {
    return safe.toLocaleString('en-US');
  }
}

export function formatCurrency(amount: number, currencyOrCountry?: CurrencyInfo | string): string {
  const active =
    typeof currencyOrCountry === 'string'
      ? getCurrencyForCountry(currencyOrCountry)
      : currencyOrCountry || getActiveCurrency();
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = formatNumberForCurrency(safe, active);
  return `${active.symbol}${formatted}`;
}

export function getFundThresholdLabel(currency?: CurrencyInfo, thresholdAmount = 500000): string {
  const active = currency || getActiveCurrency();
  if (active.code === 'INR' && thresholdAmount === 500000) {
    return '₹5 Lakhs';
  }
  return formatCurrency(thresholdAmount, active);
}

export function getFundSectionDisplayLabel(
  requestedAmount: number,
  currency?: CurrencyInfo,
  thresholdAmount = 500000
): string {
  const thresholdLabel = getFundThresholdLabel(currency, thresholdAmount);
  return requestedAmount < thresholdAmount ? `Below ${thresholdLabel}` : `Above ${thresholdLabel}`;
}

export function saveCountryPreference(countryCode: string, uid?: string): void {
  const info = getCurrencyForCountry(countryCode);
  try {
    window.localStorage.setItem(STORAGE_LAST_COUNTRY_KEY, info.countryCode);
    if (uid) {
      window.localStorage.setItem(`${STORAGE_USER_COUNTRY_PREFIX}${uid}`, info.countryCode);
    }
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function loadCountryPreference(uid?: string): string | null {
  try {
    if (uid) {
      const userSaved = window.localStorage.getItem(`${STORAGE_USER_COUNTRY_PREFIX}${uid}`);
      if (userSaved && COUNTRY_CURRENCY_MAP[userSaved.toUpperCase()]) {
        return userSaved.toUpperCase();
      }
    }
    const lastSaved = window.localStorage.getItem(STORAGE_LAST_COUNTRY_KEY);
    if (lastSaved && COUNTRY_CURRENCY_MAP[lastSaved.toUpperCase()]) {
      return lastSaved.toUpperCase();
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function clearLastCountryPreference(): void {
  try {
    window.localStorage.removeItem(STORAGE_LAST_COUNTRY_KEY);
  } catch {
    // Ignore
  }
}

export function getCurrencySymbolTrimmed(currency?: CurrencyInfo): string {
  return (currency || getActiveCurrency()).symbol.trim();
}

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  india: 'IN',
  bharat: 'IN',
  usa: 'US',
  'u.s.a': 'US',
  'u.s.a.': 'US',
  us: 'US',
  'u.s.': 'US',
  america: 'US',
  'united states': 'US',
  'united states of america': 'US',
  uk: 'GB',
  'u.k.': 'GB',
  britain: 'GB',
  'great britain': 'GB',
  england: 'GB',
  'united kingdom': 'GB',
  uae: 'AE',
  'u.a.e.': 'AE',
  'united arab emirates': 'AE',
  canada: 'CA',
  australia: 'AU',
  'new zealand': 'NZ',
  singapore: 'SG',
  malaysia: 'MY',
  germany: 'DE',
  france: 'FR',
  italy: 'IT',
  spain: 'ES',
  netherlands: 'NL',
  ireland: 'IE',
  switzerland: 'CH',
  sweden: 'SE',
  norway: 'NO',
  denmark: 'DK',
  japan: 'JP',
  china: 'CN',
  'south korea': 'KR',
  pakistan: 'PK',
  bangladesh: 'BD',
  nepal: 'NP',
  'sri lanka': 'LK',
  'saudi arabia': 'SA',
  qatar: 'QA',
  kuwait: 'KW',
  bahrain: 'BH',
  oman: 'OM',
  'south africa': 'ZA',
  nigeria: 'NG',
  kenya: 'KE',
  ghana: 'GH',
  egypt: 'EG',
  brazil: 'BR',
  mexico: 'MX',
  philippines: 'PH',
  indonesia: 'ID',
  thailand: 'TH',
  vietnam: 'VN',
};

export function normalizeCountryCode(code?: string | null): string | null {
  if (!code) return null;
  const clean = code.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(clean) && COUNTRY_CURRENCY_MAP[clean]) {
    return clean;
  }
  return null;
}

export function getCountryNameFromCode(code?: string | null): string {
  const normalized = normalizeCountryCode(code) || 'IN';
  try {
    if (typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['en'], { type: 'region' });
      const label = display.of(normalized);
      if (label) return label;
    }
  } catch {
    // Fallback below
  }
  return normalized;
}

export function resolveCountryCodeFromName(rawName?: string | null): string | null {
  if (!rawName) return null;
  const clean = rawName.trim().toLowerCase();
  if (!clean) return null;
  if (COUNTRY_NAME_ALIASES[clean]) return COUNTRY_NAME_ALIASES[clean];
  if (/^[a-z]{2}$/.test(clean) && COUNTRY_CURRENCY_MAP[clean.toUpperCase()]) {
    return clean.toUpperCase();
  }
  try {
    if (typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['en'], { type: 'region' });
      for (const iso of Object.keys(COUNTRY_CURRENCY_MAP)) {
        const label = display.of(iso);
        if (label && label.toLowerCase() === clean) return iso;
      }
    }
  } catch {
    // Ignore Intl errors
  }
  return null;
}

export function resolveRecordCountryCode(record: {
  countryCode?: string;
  country?: string;
}): string {
  const explicit = normalizeCountryCode(record.countryCode);
  if (explicit) return explicit;
  const fromName = resolveCountryCodeFromName(record.country);
  if (fromName) return fromName;
  return 'IN';
}

export function matchesCountry(
  record: { countryCode?: string; country?: string },
  viewerCountryCode?: string | null
): boolean {
  const viewer = normalizeCountryCode(viewerCountryCode) || 'IN';
  return resolveRecordCountryCode(record) === viewer;
}

