export type PlateFormat = {
  country: string;
  pattern: RegExp;
};

const PlateFormats: Record<string, PlateFormat> = {
  AR: { country: "REPÚBLICA ARGENTINA", pattern: /[A-Z]{2}\s\d{3}\s[A-Z]{2}/g },
  BO: { country: "BOLIVIA", pattern: /[A-Z]{2}\s\d{5}/g },
  BR: { country: "BRASIL", pattern: /[A-Z]{3}\d{1}[A-Z]{1}\d{2}/g },
  PY: { country: "PARAGUAY", pattern: /[A-Z]{4}\s\d{3}/g },
  UY: { country: "URUGUAY", pattern: /[A-Z]{3}\s\d{4}/g }
};

export default PlateFormats;
