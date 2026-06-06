/** Normalized FLDBPR licensee row — matches columns in leadgen.fldbpr_licensees. */
export interface LicenseeRow {
  license_number: string;
  lic_code: string | null;
  description: string | null;
  units: number | null;
  lic_status: string | null;
  sec_status: string | null;
  /** YYYY-MM-DD (postgres DATE) */
  lic_expiry: string | null;
  owner_name: string | null;
  dba_name: string | null;
  location_address: string | null;
  location_address_line3: string | null;
  location_city: string | null;
  location_state: string | null;
  location_zip: string | null;
  location_county: string | null;
  location_phone: string | null;
  location_email: string | null;
  main_routing: string | null;
  main_address: string | null;
  main_city: string | null;
  main_state: string | null;
  main_zip: string | null;
  main_phone: string | null;
  main_email: string | null;
  mail_routing: string | null;
  mail_address: string | null;
  mail_city: string | null;
  mail_state: string | null;
  mail_zip: string | null;
  mail_phone: string | null;
  mailing_email: string | null;
}

export interface ParseResult {
  rows: LicenseeRow[];
  warnings: string[];
  /** Total non-empty data rows in the source (before dropping rows without license #). */
  totalRows: number;
}
