export interface CountryDialOption {
  code: string;
  name: string;
  dialCode: string;
  minDigits: number;
  maxDigits: number;
  example: string;
  pattern: RegExp;
}

type CountrySeed = [
  code: string,
  name: string,
  dialCode: string,
  minDigits: number,
  maxDigits: number,
  example: string,
  pattern?: RegExp
];

const RAW_COUNTRIES: CountrySeed[] = [
  ['AF', 'Afghanistan', '+93', 9, 9, '701234567'],
  ['AL', 'Albania', '+355', 8, 9, '672123456'],
  ['DZ', 'Algeria', '+213', 9, 9, '551234567'],
  ['AS', 'American Samoa', '+1684', 7, 7, '7331234'],
  ['AD', 'Andorra', '+376', 6, 9, '312345'],
  ['AO', 'Angola', '+244', 9, 9, '923123456'],
  ['AI', 'Anguilla', '+1264', 7, 7, '2351234'],
  ['AG', 'Antigua and Barbuda', '+1268', 7, 7, '4641234'],
  ['AR', 'Argentina', '+54', 10, 11, '91123456789'],
  ['AM', 'Armenia', '+374', 8, 8, '77123456'],
  ['AW', 'Aruba', '+297', 7, 7, '5601234'],
  ['AU', 'Australia', '+61', 9, 9, '412345678', /^[2-578]\d{8}$/],
  ['AT', 'Austria', '+43', 10, 13, '6641234567'],
  ['AZ', 'Azerbaijan', '+994', 9, 9, '401234567'],
  ['BS', 'Bahamas', '+1242', 7, 7, '3591234'],
  ['BH', 'Bahrain', '+973', 8, 8, '36001234'],
  ['BD', 'Bangladesh', '+880', 10, 10, '1712345678', /^1[3-9]\d{8}$/],
  ['BB', 'Barbados', '+1246', 7, 7, '2501234'],
  ['BY', 'Belarus', '+375', 9, 9, '294911911'],
  ['BE', 'Belgium', '+32', 8, 9, '470123456'],
  ['BZ', 'Belize', '+501', 7, 7, '6221234'],
  ['BJ', 'Benin', '+229', 8, 10, '90011234'],
  ['BM', 'Bermuda', '+1441', 7, 7, '3701234'],
  ['BT', 'Bhutan', '+975', 8, 8, '17123456'],
  ['BO', 'Bolivia', '+591', 8, 8, '71234567'],
  ['BA', 'Bosnia and Herzegovina', '+387', 8, 9, '61123456'],
  ['BW', 'Botswana', '+267', 8, 8, '71123456'],
  ['BR', 'Brazil', '+55', 10, 11, '11961234567'],
  ['VG', 'British Virgin Islands', '+1284', 7, 7, '3001234'],
  ['BN', 'Brunei', '+673', 7, 7, '7123456'],
  ['BG', 'Bulgaria', '+359', 8, 9, '881234567'],
  ['BF', 'Burkina Faso', '+226', 8, 8, '70123456'],
  ['BI', 'Burundi', '+257', 8, 8, '79561234'],
  ['KH', 'Cambodia', '+855', 8, 9, '91234567'],
  ['CM', 'Cameroon', '+237', 9, 9, '671234567'],
  ['CA', 'Canada', '+1', 10, 10, '4165550142', /^[2-9]\d{2}[2-9]\d{6}$/],
  ['CV', 'Cape Verde', '+238', 7, 7, '9911234'],
  ['KY', 'Cayman Islands', '+1345', 7, 7, '3231234'],
  ['CF', 'Central African Republic', '+236', 8, 8, '70012345'],
  ['TD', 'Chad', '+235', 8, 8, '63012345'],
  ['CL', 'Chile', '+56', 9, 9, '961234567'],
  ['CN', 'China', '+86', 11, 11, '13123456789', /^1[3-9]\d{9}$/],
  ['CO', 'Colombia', '+57', 10, 10, '3211234567'],
  ['KM', 'Comoros', '+269', 7, 7, '3212345'],
  ['CG', 'Congo', '+242', 9, 9, '061234567'],
  ['CD', 'Congo (DRC)', '+243', 9, 9, '991234567'],
  ['CK', 'Cook Islands', '+682', 5, 5, '71234'],
  ['CR', 'Costa Rica', '+506', 8, 8, '83123456'],
  ['CI', "Cote d'Ivoire", '+225', 10, 10, '0123456789'],
  ['HR', 'Croatia', '+385', 8, 9, '921234567'],
  ['CU', 'Cuba', '+53', 8, 8, '51234567'],
  ['CW', 'Curacao', '+599', 7, 8, '95181234'],
  ['CY', 'Cyprus', '+357', 8, 8, '96123456'],
  ['CZ', 'Czech Republic', '+420', 9, 9, '601123456'],
  ['DK', 'Denmark', '+45', 8, 8, '32123456'],
  ['DJ', 'Djibouti', '+253', 8, 8, '77831001'],
  ['DM', 'Dominica', '+1767', 7, 7, '2251234'],
  ['DO', 'Dominican Republic', '+1809', 7, 7, '2345678'],
  ['EC', 'Ecuador', '+593', 9, 9, '991234567'],
  ['EG', 'Egypt', '+20', 10, 10, '1001234567'],
  ['SV', 'El Salvador', '+503', 8, 8, '70123456'],
  ['GQ', 'Equatorial Guinea', '+240', 9, 9, '222123456'],
  ['ER', 'Eritrea', '+291', 7, 7, '7123456'],
  ['EE', 'Estonia', '+372', 7, 8, '51234567'],
  ['SZ', 'Eswatini', '+268', 8, 8, '76123456'],
  ['ET', 'Ethiopia', '+251', 9, 9, '911234567'],
  ['FK', 'Falkland Islands', '+500', 5, 5, '51234'],
  ['FO', 'Faroe Islands', '+298', 6, 6, '211234'],
  ['FJ', 'Fiji', '+679', 7, 7, '7012345'],
  ['FI', 'Finland', '+358', 9, 10, '412345678'],
  ['FR', 'France', '+33', 9, 9, '612345678', /^[1-9]\d{8}$/],
  ['GF', 'French Guiana', '+594', 9, 9, '694201234'],
  ['PF', 'French Polynesia', '+689', 8, 8, '87123456'],
  ['GA', 'Gabon', '+241', 7, 8, '06031234'],
  ['GM', 'Gambia', '+220', 7, 7, '3012345'],
  ['GE', 'Georgia', '+995', 9, 9, '555123456'],
  ['DE', 'Germany', '+49', 10, 11, '15123456789', /^[1-9]\d{9,10}$/],
  ['GH', 'Ghana', '+233', 9, 9, '231234567'],
  ['GI', 'Gibraltar', '+350', 8, 8, '57123456'],
  ['GR', 'Greece', '+30', 10, 10, '6912345678'],
  ['GL', 'Greenland', '+299', 6, 6, '221234'],
  ['GD', 'Grenada', '+1473', 7, 7, '4031234'],
  ['GP', 'Guadeloupe', '+590', 9, 9, '690001234'],
  ['GU', 'Guam', '+1671', 7, 7, '3001234'],
  ['GT', 'Guatemala', '+502', 8, 8, '51234567'],
  ['GN', 'Guinea', '+224', 9, 9, '601123456'],
  ['GW', 'Guinea-Bissau', '+245', 7, 9, '955012345'],
  ['GY', 'Guyana', '+592', 7, 7, '6091234'],
  ['HT', 'Haiti', '+509', 8, 8, '34101234'],
  ['HN', 'Honduras', '+504', 8, 8, '91234567'],
  ['HK', 'Hong Kong', '+852', 8, 8, '51234567'],
  ['HU', 'Hungary', '+36', 9, 9, '201234567'],
  ['IS', 'Iceland', '+354', 7, 7, '6111234'],
  ['IN', 'India', '+91', 10, 10, '9820144310', /^[6-9]\d{9}$/],
  ['ID', 'Indonesia', '+62', 9, 12, '81234567890'],
  ['IR', 'Iran', '+98', 10, 10, '9123456789'],
  ['IQ', 'Iraq', '+964', 10, 10, '7912345678'],
  ['IE', 'Ireland', '+353', 9, 9, '850123456'],
  ['IL', 'Israel', '+972', 9, 9, '502345678'],
  ['IT', 'Italy', '+39', 9, 10, '3123456789'],
  ['JM', 'Jamaica', '+1876', 7, 7, '2101234'],
  ['JP', 'Japan', '+81', 10, 10, '9012345678'],
  ['JO', 'Jordan', '+962', 9, 9, '790123456'],
  ['KZ', 'Kazakhstan', '+7', 10, 10, '7710009998'],
  ['KE', 'Kenya', '+254', 9, 9, '712123456'],
  ['KI', 'Kiribati', '+686', 8, 8, '72001234'],
  ['XK', 'Kosovo', '+383', 8, 8, '43201234'],
  ['KW', 'Kuwait', '+965', 8, 8, '50012345'],
  ['KG', 'Kyrgyzstan', '+996', 9, 9, '700123456'],
  ['LA', 'Laos', '+856', 9, 10, '2023123456'],
  ['LV', 'Latvia', '+371', 8, 8, '21234567'],
  ['LB', 'Lebanon', '+961', 7, 8, '71123456'],
  ['LS', 'Lesotho', '+266', 8, 8, '50123456'],
  ['LR', 'Liberia', '+231', 7, 9, '770123456'],
  ['LY', 'Libya', '+218', 9, 9, '912345678'],
  ['LI', 'Liechtenstein', '+423', 7, 9, '660234567'],
  ['LT', 'Lithuania', '+370', 8, 8, '61234567'],
  ['LU', 'Luxembourg', '+352', 9, 9, '628123456'],
  ['MO', 'Macau', '+853', 8, 8, '66123456'],
  ['MG', 'Madagascar', '+261', 9, 9, '321234567'],
  ['MW', 'Malawi', '+265', 9, 9, '991234567'],
  ['MY', 'Malaysia', '+60', 9, 10, '123456789', /^1\d{8,9}$/],
  ['MV', 'Maldives', '+960', 7, 7, '7712345'],
  ['ML', 'Mali', '+223', 8, 8, '65012345'],
  ['MT', 'Malta', '+356', 8, 8, '96961234'],
  ['MH', 'Marshall Islands', '+692', 7, 7, '2351234'],
  ['MQ', 'Martinique', '+596', 9, 9, '696201234'],
  ['MR', 'Mauritania', '+222', 8, 8, '22123456'],
  ['MU', 'Mauritius', '+230', 8, 8, '52512345'],
  ['MX', 'Mexico', '+52', 10, 10, '2221234567'],
  ['FM', 'Micronesia', '+691', 7, 7, '3501234'],
  ['MD', 'Moldova', '+373', 8, 8, '62112345'],
  ['MC', 'Monaco', '+377', 8, 9, '612345678'],
  ['MN', 'Mongolia', '+976', 8, 8, '88123456'],
  ['ME', 'Montenegro', '+382', 8, 8, '67622901'],
  ['MS', 'Montserrat', '+1664', 7, 7, '4923456'],
  ['MA', 'Morocco', '+212', 9, 9, '650123456'],
  ['MZ', 'Mozambique', '+258', 9, 9, '821234567'],
  ['MM', 'Myanmar', '+95', 8, 10, '92123456'],
  ['NA', 'Namibia', '+264', 8, 9, '811234567'],
  ['NR', 'Nauru', '+674', 7, 7, '5551234'],
  ['NP', 'Nepal', '+977', 10, 10, '9841234567', /^9[6-8]\d{8}$/],
  ['NL', 'Netherlands', '+31', 9, 9, '612345678'],
  ['NC', 'New Caledonia', '+687', 6, 6, '751234'],
  ['NZ', 'New Zealand', '+64', 8, 10, '211234567'],
  ['NI', 'Nicaragua', '+505', 8, 8, '81234567'],
  ['NE', 'Niger', '+227', 8, 8, '93123456'],
  ['NG', 'Nigeria', '+234', 10, 10, '8021234567'],
  ['KP', 'North Korea', '+850', 8, 10, '1921234567'],
  ['MK', 'North Macedonia', '+389', 8, 8, '72345678'],
  ['MP', 'Northern Mariana Islands', '+1670', 7, 7, '2345678'],
  ['NO', 'Norway', '+47', 8, 8, '40612345'],
  ['OM', 'Oman', '+968', 8, 8, '92123456'],
  ['PK', 'Pakistan', '+92', 10, 10, '3012345678'],
  ['PW', 'Palau', '+680', 7, 7, '6201234'],
  ['PS', 'Palestine', '+970', 9, 9, '599123456'],
  ['PA', 'Panama', '+507', 8, 8, '61234567'],
  ['PG', 'Papua New Guinea', '+675', 8, 8, '70123456'],
  ['PY', 'Paraguay', '+595', 9, 9, '961456789'],
  ['PE', 'Peru', '+51', 9, 9, '912345678'],
  ['PH', 'Philippines', '+63', 10, 10, '9051234567'],
  ['PL', 'Poland', '+48', 9, 9, '512345678'],
  ['PT', 'Portugal', '+351', 9, 9, '912345678'],
  ['PR', 'Puerto Rico', '+1787', 7, 7, '2345678'],
  ['QA', 'Qatar', '+974', 8, 8, '33123456'],
  ['RE', 'Reunion', '+262', 9, 9, '692123456'],
  ['RO', 'Romania', '+40', 9, 9, '712034567'],
  ['RU', 'Russia', '+7', 10, 10, '9123456789'],
  ['RW', 'Rwanda', '+250', 9, 9, '720123456'],
  ['KN', 'Saint Kitts and Nevis', '+1869', 7, 7, '7652917'],
  ['LC', 'Saint Lucia', '+1758', 7, 7, '2845678'],
  ['VC', 'Saint Vincent and the Grenadines', '+1784', 7, 7, '4301234'],
  ['WS', 'Samoa', '+685', 5, 7, '7212345'],
  ['SM', 'San Marino', '+378', 8, 10, '66661212'],
  ['ST', 'Sao Tome and Principe', '+239', 7, 7, '9812345'],
  ['SA', 'Saudi Arabia', '+966', 9, 9, '512345678'],
  ['SN', 'Senegal', '+221', 9, 9, '701234567'],
  ['RS', 'Serbia', '+381', 8, 9, '601234567'],
  ['SC', 'Seychelles', '+248', 7, 7, '2510123'],
  ['SL', 'Sierra Leone', '+232', 8, 8, '25123456'],
  ['SG', 'Singapore', '+65', 8, 8, '91234567', /^[3689]\d{7}$/],
  ['SX', 'Sint Maarten', '+1721', 7, 7, '5205678'],
  ['SK', 'Slovakia', '+421', 9, 9, '912123456'],
  ['SI', 'Slovenia', '+386', 8, 8, '31234567'],
  ['SB', 'Solomon Islands', '+677', 7, 7, '7421234'],
  ['SO', 'Somalia', '+252', 7, 9, '71123456'],
  ['ZA', 'South Africa', '+27', 9, 9, '711234567'],
  ['KR', 'South Korea', '+82', 9, 10, '1020000000'],
  ['SS', 'South Sudan', '+211', 9, 9, '977123456'],
  ['ES', 'Spain', '+34', 9, 9, '612345678'],
  ['LK', 'Sri Lanka', '+94', 9, 9, '712345678', /^[1-9]\d{8}$/],
  ['SD', 'Sudan', '+249', 9, 9, '911231234'],
  ['SR', 'Suriname', '+597', 6, 7, '7412345'],
  ['SE', 'Sweden', '+46', 7, 10, '701234567'],
  ['CH', 'Switzerland', '+41', 9, 9, '781234567'],
  ['SY', 'Syria', '+963', 9, 9, '944567890'],
  ['TW', 'Taiwan', '+886', 9, 9, '912345678'],
  ['TJ', 'Tajikistan', '+992', 9, 9, '917123456'],
  ['TZ', 'Tanzania', '+255', 9, 9, '621234567'],
  ['TH', 'Thailand', '+66', 9, 9, '812345678'],
  ['TL', 'Timor-Leste', '+670', 7, 8, '77212345'],
  ['TG', 'Togo', '+228', 8, 8, '90112345'],
  ['TO', 'Tonga', '+676', 5, 7, '7715123'],
  ['TT', 'Trinidad and Tobago', '+1868', 7, 7, '2911234'],
  ['TN', 'Tunisia', '+216', 8, 8, '20123456'],
  ['TR', 'Turkey', '+90', 10, 10, '5012345678'],
  ['TM', 'Turkmenistan', '+993', 8, 8, '66123456'],
  ['TC', 'Turks and Caicos Islands', '+1649', 7, 7, '2311234'],
  ['TV', 'Tuvalu', '+688', 5, 6, '901234'],
  ['UG', 'Uganda', '+256', 9, 9, '712345678'],
  ['UA', 'Ukraine', '+380', 9, 9, '501234567'],
  ['AE', 'United Arab Emirates', '+971', 9, 9, '501234567', /^[2-9]\d{8}$/],
  ['GB', 'United Kingdom', '+44', 10, 10, '7700900077', /^[1-9]\d{9}$/],
  ['US', 'United States', '+1', 10, 10, '4155550199', /^[2-9]\d{2}[2-9]\d{6}$/],
  ['UY', 'Uruguay', '+598', 8, 8, '94231234'],
  ['VI', 'US Virgin Islands', '+1340', 7, 7, '6421234'],
  ['UZ', 'Uzbekistan', '+998', 9, 9, '912345678'],
  ['VU', 'Vanuatu', '+678', 7, 7, '5912345'],
  ['VA', 'Vatican City', '+379', 6, 10, '0669812345'],
  ['VE', 'Venezuela', '+58', 10, 10, '4121234567'],
  ['VN', 'Vietnam', '+84', 9, 10, '912345678'],
  ['YE', 'Yemen', '+967', 9, 9, '712345678'],
  ['ZM', 'Zambia', '+260', 9, 9, '955123456'],
  ['ZW', 'Zimbabwe', '+263', 9, 9, '712345678'],
];

export const COUNTRY_DIAL_OPTIONS: CountryDialOption[] = RAW_COUNTRIES.map(
  ([code, name, dialCode, minDigits, maxDigits, example, pattern]) => ({
    code,
    name,
    dialCode,
    minDigits,
    maxDigits,
    example,
    pattern: pattern ?? new RegExp(`^\\d{${minDigits},${maxDigits}}$`),
  })
);

export function sanitizeDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function handlePhoneKeyDown(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
}): void {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key.length === 1 && !/^\d$/.test(e.key)) {
    e.preventDefault();
  }
}

export function validatePhoneForCountry(
  countryCode: string,
  rawNumber: string
): { valid: boolean; formatted: string; error?: string } {
  const country =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === countryCode) ||
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === 'IN') ||
    COUNTRY_DIAL_OPTIONS[0];
  const digits = sanitizeDigits(rawNumber);

  if (!digits) {
    return {
      valid: false,
      formatted: '',
      error: `Please enter a valid ${country.name} mobile number.`,
    };
  }

  const lengthLabel =
    country.minDigits === country.maxDigits
      ? `${country.minDigits} digits`
      : `${country.minDigits}–${country.maxDigits} digits`;

  if (digits.length < country.minDigits || digits.length > country.maxDigits) {
    return {
      valid: false,
      formatted: '',
      error: `${country.name} (${country.dialCode}) mobile numbers must be ${lengthLabel} (e.g. ${country.example}).`,
    };
  }

  if (!country.pattern.test(digits)) {
    return {
      valid: false,
      formatted: '',
      error: `Please enter a valid ${country.name} mobile number format (e.g. ${country.example}).`,
    };
  }

  return {
    valid: true,
    formatted: `${country.dialCode} ${digits}`,
  };
}

export function toE164Phone(countryCode: string, rawNumber: string): string {
  const country =
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === countryCode) ||
    COUNTRY_DIAL_OPTIONS.find((c) => c.code === 'IN') ||
    COUNTRY_DIAL_OPTIONS[0];
  const digits = sanitizeDigits(rawNumber);
  return `${country.dialCode}${digits}`;
}

export function validateEmailAddress(raw: string): boolean {
  const trimmed = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

export const REQUIRED_EMAIL_SUFFIX = '@gmail.com';

export function validateRestrictedEmail(raw: string): { valid: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, error: 'Please enter an Email Address.' };
  }
  if (!validateEmailAddress(trimmed)) {
    return { valid: false, error: 'Please enter a valid Email Address.' };
  }
  if (!trimmed.toLowerCase().endsWith(REQUIRED_EMAIL_SUFFIX)) {
    return {
      valid: false,
      error: `Email Address must end with ${REQUIRED_EMAIL_SUFFIX}.`,
    };
  }
  return { valid: true };
}

const SHARED_DIAL_CODE_PRIORITY: Record<string, number> = {
  US: 10,
  IN: 10,
  GB: 10,
  AU: 10,
  RU: 10,
  CA: 5,
  KZ: 5,
};

export function splitFormattedPhone(
  fullPhone?: string,
  preferredCountryCode?: string | null
): {
  countryCode: string;
  localNumber: string;
} {
  if (!fullPhone) {
    return { countryCode: preferredCountryCode || 'IN', localNumber: '' };
  }
  const trimmed = fullPhone.trim();
  const preferred = preferredCountryCode?.toUpperCase();
  const sorted = [...COUNTRY_DIAL_OPTIONS].sort((a, b) => {
    if (b.dialCode.length !== a.dialCode.length) {
      return b.dialCode.length - a.dialCode.length;
    }
    const aPref = preferred && a.code === preferred ? 100 : 0;
    const bPref = preferred && b.code === preferred ? 100 : 0;
    if (bPref !== aPref) return bPref - aPref;
    return (SHARED_DIAL_CODE_PRIORITY[b.code] || 0) - (SHARED_DIAL_CODE_PRIORITY[a.code] || 0);
  });
  for (const country of sorted) {
    if (trimmed.startsWith(country.dialCode)) {
      return {
        countryCode: country.code,
        localNumber: sanitizeDigits(trimmed.slice(country.dialCode.length)),
      };
    }
  }
  return { countryCode: preferred || 'IN', localNumber: sanitizeDigits(trimmed) };
}

