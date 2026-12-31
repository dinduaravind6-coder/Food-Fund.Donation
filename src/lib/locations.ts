import { useEffect, useMemo, useState } from 'react';
import Country from 'country-state-city/lib/country';
import State from 'country-state-city/lib/state';
import { getDistricts as getIndiaDistricts } from 'india-state-district';
import type { SearchableOption } from '../components/SearchableSelect';

// Verified code bridge between ISO 3166-2 (country-state-city) and india-state-district
const INDIA_CODE_ALIAS: Record<string, string> = {
  CT: 'CG', // Chhattisgarh
  OR: 'OD', // Odisha
  UT: 'UK', // Uttarakhand
};

// Official verified 26 districts of Andhra Pradesh (fixes merged entry in upstream package)
const ANDHRA_PRADESH_DISTRICTS: string[] = [
  'Alluri Sitharama Raju',
  'Anakapalli',
  'Anantapur',
  'Annamayya',
  'Bapatla',
  'Chittoor',
  'Dr. B.R. Ambedkar Konaseema',
  'East Godavari',
  'Eluru',
  'Guntur',
  'Kakinada',
  'Krishna',
  'Kurnool',
  'N.T.R.',
  'Nandyal',
  'Palnadu',
  'Parvathipuram Manyam',
  'Prakasam',
  'Sri Potti Sriramulu Nellore',
  'Sri Sathya Sai',
  'Srikakulam',
  'Tirupati',
  'Visakhapatnam',
  'Vizianagaram',
  'West Godavari',
  'Y.S.R. Kadapa',
];

const TELANGANA_NORMALIZE: Record<string, string> = {
  Mahbubnagar: 'Mahabubnagar',
  'Medchal–Malkajgiri': 'Medchal-Malkajgiri',
};

type CityModule = typeof import('country-state-city/lib/city').default;
let cachedCityModule: CityModule | null = null;
let cityModulePromise: Promise<CityModule> | null = null;
const districtCache = new Map<string, SearchableOption[]>();

function loadCityModule(): Promise<CityModule> {
  if (cachedCityModule) return Promise.resolve(cachedCityModule);
  if (!cityModulePromise) {
    cityModulePromise = import('country-state-city/lib/city').then((mod) => {
      cachedCityModule = mod.default;
      return mod.default;
    });
  }
  return cityModulePromise;
}

export const ALL_COUNTRY_OPTIONS: SearchableOption[] = Country.getAllCountries()
  .map((c) => ({
    value: c.isoCode,
    label: c.name,
    sublabel: c.isoCode,
  }))
  .sort((a, b) => a.label.localeCompare(b.label));

export function getCountryName(countryIso: string): string {
  return Country.getCountryByCode(countryIso)?.name || '';
}

export function getStateOptions(countryIso: string): SearchableOption[] {
  if (!countryIso) return [];
  return State.getStatesOfCountry(countryIso)
    .map((s) => ({
      value: s.isoCode,
      label: s.name,
      sublabel: s.isoCode,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function getStateName(countryIso: string, stateIso: string): string {
  if (!countryIso || !stateIso) return '';
  return State.getStateByCodeAndCountry(stateIso, countryIso)?.name || '';
}

function getIndiaDistrictOptions(stateIso: string): SearchableOption[] {
  const cacheKey = `IN:${stateIso}`;
  const hit = districtCache.get(cacheKey);
  if (hit) return hit;

  let raw: string[] = [];
  if (stateIso === 'AP') {
    raw = ANDHRA_PRADESH_DISTRICTS;
  } else {
    const mappedCode = INDIA_CODE_ALIAS[stateIso] || stateIso;
    raw = getIndiaDistricts(mappedCode) || [];
    if (stateIso === 'TG') {
      raw = raw.map((d) => TELANGANA_NORMALIZE[d.trim()] || d.trim());
    }
  }

  const unique = Array.from(new Set(raw.map((d) => d.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
  const options = unique.map((name) => ({ value: name, label: name }));
  if (options.length > 0) districtCache.set(cacheKey, options);
  return options;
}

function buildCityOptions(cityMod: CityModule, countryIso: string, stateIso: string): SearchableOption[] {
  const cacheKey = `${countryIso}:${stateIso}`;
  const hit = districtCache.get(cacheKey);
  if (hit) return hit;

  const cities = cityMod.getCitiesOfState(countryIso, stateIso) || [];
  const seen = new Set<string>();
  const result: SearchableOption[] = [];
  for (const city of cities) {
    const clean = city.name.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ value: clean, label: clean });
  }
  result.sort((a, b) => a.label.localeCompare(b.label));
  districtCache.set(cacheKey, result);
  return result;
}

export function getDistrictOptions(countryIso: string, stateIso: string): SearchableOption[] {
  if (!countryIso || !stateIso) return [];
  if (countryIso === 'IN') {
    const indiaOpts = getIndiaDistrictOptions(stateIso);
    if (indiaOpts.length > 0) return indiaOpts;
  }
  if (cachedCityModule) {
    return buildCityOptions(cachedCityModule, countryIso, stateIso);
  }
  return [];
}

/**
 * Returns India districts synchronously on first render and lazily loads the
 * 7.7 MB global city dataset only when a non-India country/state is selected.
 */
export function useDistrictOptions(countryIso: string, stateIso: string): SearchableOption[] {
  const syncOptions = useMemo(
    () => (countryIso && stateIso ? getDistrictOptions(countryIso, stateIso) : []),
    [countryIso, stateIso]
  );
  const [asyncOptions, setAsyncOptions] = useState<{
    key: string;
    options: SearchableOption[];
  } | null>(null);

  const key = countryIso && stateIso ? `${countryIso}:${stateIso}` : '';

  useEffect(() => {
    if (!countryIso || !stateIso || syncOptions.length > 0) return;
    let active = true;
    void loadCityModule().then((cityMod) => {
      if (!active) return;
      setAsyncOptions({
        key: `${countryIso}:${stateIso}`,
        options: buildCityOptions(cityMod, countryIso, stateIso),
      });
    });
    return () => {
      active = false;
    };
  }, [countryIso, stateIso, syncOptions.length]);

  if (!key) return [];
  if (syncOptions.length > 0) return syncOptions;
  return asyncOptions && asyncOptions.key === key ? asyncOptions.options : [];
}
