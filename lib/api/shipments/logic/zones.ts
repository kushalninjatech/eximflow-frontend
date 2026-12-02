/**
 * The IANA time zone of a port, for cut-offs and sailings shown "in the place's time and the viewer's" (plan §3.5).
 * The contract's PortRead has no zone yet, so this is a lookup by UN/LOCODE: ports in countries that span several
 * zones are listed one by one; everywhere else the country's zone applies. Unknown → null (show the viewer's time).
 */

const PORT_ZONES: Record<string, string> = {
  // United States
  USSAV: "America/New_York", USNYC: "America/New_York", USCHS: "America/New_York", USORF: "America/New_York", USBAL: "America/New_York", USMIA: "America/New_York", USJAX: "America/New_York", USBOS: "America/New_York", USPHL: "America/New_York", USATL: "America/New_York",
  USHOU: "America/Chicago", USMSY: "America/Chicago", USCHI: "America/Chicago", USMOB: "America/Chicago", USDFW: "America/Chicago",
  USLAX: "America/Los_Angeles", USLGB: "America/Los_Angeles", USOAK: "America/Los_Angeles", USSEA: "America/Los_Angeles", USTIW: "America/Los_Angeles", USPDX: "America/Los_Angeles", USSFO: "America/Los_Angeles",
  USANC: "America/Anchorage", USHNL: "Pacific/Honolulu",
  // Canada
  CAVAN: "America/Vancouver", CAPRR: "America/Vancouver", CAMTR: "America/Toronto", CATOR: "America/Toronto", CAHAL: "America/Halifax",
  // Brazil
  BRSSZ: "America/Sao_Paulo", BRRIO: "America/Sao_Paulo", BRPNG: "America/Sao_Paulo", BRITJ: "America/Sao_Paulo", BRRIG: "America/Sao_Paulo", BRSSA: "America/Bahia", BRSUA: "America/Recife", BRMAO: "America/Manaus", BRBEL: "America/Belem", BRFOR: "America/Fortaleza",
  // Mexico
  MXZLO: "America/Mexico_City", MXVER: "America/Mexico_City", MXATM: "America/Mexico_City", MXLZC: "America/Mexico_City", MXMEX: "America/Mexico_City", MXESE: "America/Tijuana", MXTIJ: "America/Tijuana",
  // Russia, Australia, Indonesia, Chile
  RULED: "Europe/Moscow", RUNVS: "Europe/Moscow", RUVVO: "Asia/Vladivostok",
  AUSYD: "Australia/Sydney", AUMEL: "Australia/Melbourne", AUBNE: "Australia/Brisbane", AUFRE: "Australia/Perth", AUADL: "Australia/Adelaide",
  IDJKT: "Asia/Jakarta", IDSUB: "Asia/Jakarta", IDBLW: "Asia/Jakarta", IDMAK: "Asia/Makassar",
  CLVAP: "America/Santiago", CLSAI: "America/Santiago",
  ESLPA: "Atlantic/Canary", PTFNC: "Atlantic/Madeira",
};

const COUNTRY_ZONES: Record<string, string> = {
  IN: "Asia/Kolkata", AE: "Asia/Dubai", SA: "Asia/Riyadh", OM: "Asia/Muscat", QA: "Asia/Qatar", KW: "Asia/Kuwait", BH: "Asia/Bahrain",
  DE: "Europe/Berlin", NL: "Europe/Amsterdam", BE: "Europe/Brussels", FR: "Europe/Paris", ES: "Europe/Madrid", IT: "Europe/Rome", PT: "Europe/Lisbon",
  GB: "Europe/London", IE: "Europe/Dublin", PL: "Europe/Warsaw", SE: "Europe/Stockholm", DK: "Europe/Copenhagen", NO: "Europe/Oslo", FI: "Europe/Helsinki",
  GR: "Europe/Athens", TR: "Europe/Istanbul", AT: "Europe/Vienna", CH: "Europe/Zurich", CZ: "Europe/Prague", RO: "Europe/Bucharest", HR: "Europe/Zagreb", SI: "Europe/Ljubljana", MT: "Europe/Malta",
  CN: "Asia/Shanghai", HK: "Asia/Hong_Kong", TW: "Asia/Taipei", JP: "Asia/Tokyo", KR: "Asia/Seoul", SG: "Asia/Singapore", MY: "Asia/Kuala_Lumpur", TH: "Asia/Bangkok",
  VN: "Asia/Ho_Chi_Minh", PH: "Asia/Manila", BD: "Asia/Dhaka", LK: "Asia/Colombo", PK: "Asia/Karachi", NP: "Asia/Kathmandu",
  KE: "Africa/Nairobi", TZ: "Africa/Dar_es_Salaam", ZA: "Africa/Johannesburg", NG: "Africa/Lagos", GH: "Africa/Accra", EG: "Africa/Cairo", MA: "Africa/Casablanca", DJ: "Africa/Djibouti", MU: "Indian/Mauritius",
  AR: "America/Argentina/Buenos_Aires", CO: "America/Bogota", PE: "America/Lima", UY: "America/Montevideo", EC: "America/Guayaquil", PA: "America/Panama",
  NZ: "Pacific/Auckland",
};

export function portTimeZone(unlocode: string | null | undefined): string | null {
  if (!unlocode) return null;
  const code = unlocode.replace(/\s+/g, "").toUpperCase();
  return PORT_ZONES[code] ?? COUNTRY_ZONES[code.slice(0, 2)] ?? null;
}
