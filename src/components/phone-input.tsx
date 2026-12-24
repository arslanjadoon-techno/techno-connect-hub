import { useState, useMemo, useRef } from "react";
import * as Flags from "country-flag-icons/react/3x2";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export interface CountryOption {
  iso: keyof typeof Flags;
  name: string;
  dialCode: string;
  placeholder?: string;
}

export const DEFAULT_COUNTRY_ISO: keyof typeof Flags = "US";

/**
 * Curated ISO 3166-1 country list with international calling codes.
 * Popular markets are sorted first for quick selection, followed alphabetically.
 */
export const COUNTRIES: CountryOption[] = [
  { iso: "US", name: "United States", dialCode: "+1", placeholder: "(555) 000-0000" },
  { iso: "CA", name: "Canada", dialCode: "+1", placeholder: "(555) 000-0000" },
  { iso: "PK", name: "Pakistan", dialCode: "+92", placeholder: "300 1234567" },
  { iso: "GB", name: "United Kingdom", dialCode: "+44", placeholder: "7700 900077" },
  { iso: "AE", name: "United Arab Emirates", dialCode: "+971", placeholder: "50 123 4567" },
  { iso: "SA", name: "Saudi Arabia", dialCode: "+966", placeholder: "50 123 4567" },
  { iso: "IN", name: "India", dialCode: "+91", placeholder: "98765 43210" },
  { iso: "AU", name: "Australia", dialCode: "+61", placeholder: "412 345 678" },
  { iso: "AF", name: "Afghanistan", dialCode: "+93" },
  { iso: "AL", name: "Albania", dialCode: "+355" },
  { iso: "DZ", name: "Algeria", dialCode: "+213" },
  { iso: "AS", name: "American Samoa", dialCode: "+1684" },
  { iso: "AD", name: "Andorra", dialCode: "+376" },
  { iso: "AO", name: "Angola", dialCode: "+244" },
  { iso: "AI", name: "Anguilla", dialCode: "+1264" },
  { iso: "AG", name: "Antigua and Barbuda", dialCode: "+1268" },
  { iso: "AR", name: "Argentina", dialCode: "+54" },
  { iso: "AM", name: "Armenia", dialCode: "+374" },
  { iso: "AW", name: "Aruba", dialCode: "+297" },
  { iso: "AT", name: "Austria", dialCode: "+43" },
  { iso: "AZ", name: "Azerbaijan", dialCode: "+994" },
  { iso: "BS", name: "Bahamas", dialCode: "+1242" },
  { iso: "BH", name: "Bahrain", dialCode: "+973" },
  { iso: "BD", name: "Bangladesh", dialCode: "+880" },
  { iso: "BB", name: "Barbados", dialCode: "+1246" },
  { iso: "BY", name: "Belarus", dialCode: "+375" },
  { iso: "BE", name: "Belgium", dialCode: "+32" },
  { iso: "BZ", name: "Belize", dialCode: "+501" },
  { iso: "BJ", name: "Benin", dialCode: "+229" },
  { iso: "BM", name: "Bermuda", dialCode: "+1441" },
  { iso: "BT", name: "Bhutan", dialCode: "+975" },
  { iso: "BO", name: "Bolivia", dialCode: "+591" },
  { iso: "BA", name: "Bosnia and Herzegovina", dialCode: "+387" },
  { iso: "BW", name: "Botswana", dialCode: "+267" },
  { iso: "BR", name: "Brazil", dialCode: "+55" },
  { iso: "BN", name: "Brunei", dialCode: "+673" },
  { iso: "BG", name: "Bulgaria", dialCode: "+359" },
  { iso: "BF", name: "Burkina Faso", dialCode: "+226" },
  { iso: "BI", name: "Burundi", dialCode: "+257" },
  { iso: "KH", name: "Cambodia", dialCode: "+855" },
  { iso: "CM", name: "Cameroon", dialCode: "+237" },
  { iso: "CV", name: "Cape Verde", dialCode: "+238" },
  { iso: "KY", name: "Cayman Islands", dialCode: "+1345" },
  { iso: "CF", name: "Central African Republic", dialCode: "+236" },
  { iso: "TD", name: "Chad", dialCode: "+235" },
  { iso: "CL", name: "Chile", dialCode: "+56" },
  { iso: "CN", name: "China", dialCode: "+86" },
  { iso: "CO", name: "Colombia", dialCode: "+57" },
  { iso: "KM", name: "Comoros", dialCode: "+269" },
  { iso: "CG", name: "Congo", dialCode: "+242" },
  { iso: "CD", name: "Congo (DRC)", dialCode: "+243" },
  { iso: "CK", name: "Cook Islands", dialCode: "+682" },
  { iso: "CR", name: "Costa Rica", dialCode: "+506" },
  { iso: "CI", name: "Cote d'Ivoire", dialCode: "+225" },
  { iso: "HR", name: "Croatia", dialCode: "+385" },
  { iso: "CU", name: "Cuba", dialCode: "+53" },
  { iso: "CW", name: "Curacao", dialCode: "+599" },
  { iso: "CY", name: "Cyprus", dialCode: "+357" },
  { iso: "CZ", name: "Czech Republic", dialCode: "+420" },
  { iso: "DK", name: "Denmark", dialCode: "+45" },
  { iso: "DJ", name: "Djibouti", dialCode: "+253" },
  { iso: "DM", name: "Dominica", dialCode: "+1767" },
  { iso: "DO", name: "Dominican Republic", dialCode: "+1809" },
  { iso: "EC", name: "Ecuador", dialCode: "+593" },
  { iso: "EG", name: "Egypt", dialCode: "+20" },
  { iso: "SV", name: "El Salvador", dialCode: "+503" },
  { iso: "GQ", name: "Equatorial Guinea", dialCode: "+240" },
  { iso: "ER", name: "Eritrea", dialCode: "+291" },
  { iso: "EE", name: "Estonia", dialCode: "+372" },
  { iso: "SZ", name: "Eswatini", dialCode: "+268" },
  { iso: "ET", name: "Ethiopia", dialCode: "+251" },
  { iso: "FJ", name: "Fiji", dialCode: "+679" },
  { iso: "FI", name: "Finland", dialCode: "+358" },
  { iso: "FR", name: "France", dialCode: "+33" },
  { iso: "GF", name: "French Guiana", dialCode: "+594" },
  { iso: "PF", name: "French Polynesia", dialCode: "+689" },
  { iso: "GA", name: "Gabon", dialCode: "+241" },
  { iso: "GM", name: "Gambia", dialCode: "+220" },
  { iso: "GE", name: "Georgia", dialCode: "+995" },
  { iso: "DE", name: "Germany", dialCode: "+49" },
  { iso: "GH", name: "Ghana", dialCode: "+233" },
  { iso: "GI", name: "Gibraltar", dialCode: "+350" },
  { iso: "GR", name: "Greece", dialCode: "+30" },
  { iso: "GL", name: "Greenland", dialCode: "+299" },
  { iso: "GD", name: "Grenada", dialCode: "+1473" },
  { iso: "GP", name: "Guadeloupe", dialCode: "+590" },
  { iso: "GU", name: "Guam", dialCode: "+1671" },
  { iso: "GT", name: "Guatemala", dialCode: "+502" },
  { iso: "GN", name: "Guinea", dialCode: "+224" },
  { iso: "GW", name: "Guinea-Bissau", dialCode: "+245" },
  { iso: "GY", name: "Guyana", dialCode: "+592" },
  { iso: "HT", name: "Haiti", dialCode: "+509" },
  { iso: "HN", name: "Honduras", dialCode: "+504" },
  { iso: "HK", name: "Hong Kong", dialCode: "+852" },
  { iso: "HU", name: "Hungary", dialCode: "+36" },
  { iso: "IS", name: "Iceland", dialCode: "+354" },
  { iso: "ID", name: "Indonesia", dialCode: "+62" },
  { iso: "IR", name: "Iran", dialCode: "+98" },
  { iso: "IQ", name: "Iraq", dialCode: "+964" },
  { iso: "IE", name: "Ireland", dialCode: "+353" },
  { iso: "IL", name: "Israel", dialCode: "+972" },
  { iso: "IT", name: "Italy", dialCode: "+39" },
  { iso: "JM", name: "Jamaica", dialCode: "+1876" },
  { iso: "JP", name: "Japan", dialCode: "+81" },
  { iso: "JO", name: "Jordan", dialCode: "+962" },
  { iso: "KZ", name: "Kazakhstan", dialCode: "+7" },
  { iso: "KE", name: "Kenya", dialCode: "+254" },
  { iso: "KI", name: "Kiribati", dialCode: "+686" },
  { iso: "KW", name: "Kuwait", dialCode: "+965" },
  { iso: "KG", name: "Kyrgyzstan", dialCode: "+996" },
  { iso: "LA", name: "Laos", dialCode: "+856" },
  { iso: "LV", name: "Latvia", dialCode: "+371" },
  { iso: "LB", name: "Lebanon", dialCode: "+961" },
  { iso: "LS", name: "Lesotho", dialCode: "+266" },
  { iso: "LR", name: "Liberia", dialCode: "+231" },
  { iso: "LY", name: "Libya", dialCode: "+218" },
  { iso: "LI", name: "Liechtenstein", dialCode: "+423" },
  { iso: "LT", name: "Lithuania", dialCode: "+370" },
  { iso: "LU", name: "Luxembourg", dialCode: "+352" },
  { iso: "MO", name: "Macau", dialCode: "+853" },
  { iso: "MG", name: "Madagascar", dialCode: "+261" },
  { iso: "MW", name: "Malawi", dialCode: "+265" },
  { iso: "MY", name: "Malaysia", dialCode: "+60" },
  { iso: "MV", name: "Maldives", dialCode: "+960" },
  { iso: "ML", name: "Mali", dialCode: "+223" },
  { iso: "MT", name: "Malta", dialCode: "+356" },
  { iso: "MH", name: "Marshall Islands", dialCode: "+692" },
  { iso: "MQ", name: "Martinique", dialCode: "+596" },
  { iso: "MR", name: "Mauritania", dialCode: "+222" },
  { iso: "MU", name: "Mauritius", dialCode: "+230" },
  { iso: "MX", name: "Mexico", dialCode: "+52" },
  { iso: "FM", name: "Micronesia", dialCode: "+691" },
  { iso: "MD", name: "Moldova", dialCode: "+373" },
  { iso: "MC", name: "Monaco", dialCode: "+377" },
  { iso: "MN", name: "Mongolia", dialCode: "+976" },
  { iso: "ME", name: "Montenegro", dialCode: "+382" },
  { iso: "MS", name: "Montserrat", dialCode: "+1664" },
  { iso: "MA", name: "Morocco", dialCode: "+212" },
  { iso: "MZ", name: "Mozambique", dialCode: "+258" },
  { iso: "MM", name: "Myanmar", dialCode: "+95" },
  { iso: "NA", name: "Namibia", dialCode: "+264" },
  { iso: "NR", name: "Nauru", dialCode: "+674" },
  { iso: "NP", name: "Nepal", dialCode: "+977" },
  { iso: "NL", name: "Netherlands", dialCode: "+31" },
  { iso: "NC", name: "New Caledonia", dialCode: "+687" },
  { iso: "NZ", name: "New Zealand", dialCode: "+64" },
  { iso: "NI", name: "Nicaragua", dialCode: "+505" },
  { iso: "NE", name: "Niger", dialCode: "+227" },
  { iso: "NG", name: "Nigeria", dialCode: "+234" },
  { iso: "KP", name: "North Korea", dialCode: "+850" },
  { iso: "MK", name: "North Macedonia", dialCode: "+389" },
  { iso: "NO", name: "Norway", dialCode: "+47" },
  { iso: "OM", name: "Oman", dialCode: "+968" },
  { iso: "PW", name: "Palau", dialCode: "+680" },
  { iso: "PS", name: "Palestine", dialCode: "+970" },
  { iso: "PA", name: "Panama", dialCode: "+507" },
  { iso: "PG", name: "Papua New Guinea", dialCode: "+675" },
  { iso: "PY", name: "Paraguay", dialCode: "+595" },
  { iso: "PE", name: "Peru", dialCode: "+51" },
  { iso: "PH", name: "Philippines", dialCode: "+63" },
  { iso: "PL", name: "Poland", dialCode: "+48" },
  { iso: "PT", name: "Portugal", dialCode: "+351" },
  { iso: "PR", name: "Puerto Rico", dialCode: "+1787" },
  { iso: "QA", name: "Qatar", dialCode: "+974" },
  { iso: "RE", name: "Reunion", dialCode: "+262" },
  { iso: "RO", name: "Romania", dialCode: "+40" },
  { iso: "RU", name: "Russia", dialCode: "+7" },
  { iso: "RW", name: "Rwanda", dialCode: "+250" },
  { iso: "KN", name: "Saint Kitts and Nevis", dialCode: "+1869" },
  { iso: "LC", name: "Saint Lucia", dialCode: "+1758" },
  { iso: "VC", name: "Saint Vincent and the Grenadines", dialCode: "+1784" },
  { iso: "WS", name: "Samoa", dialCode: "+685" },
  { iso: "SM", name: "San Marino", dialCode: "+378" },
  { iso: "ST", name: "Sao Tome and Principe", dialCode: "+239" },
  { iso: "SN", name: "Senegal", dialCode: "+221" },
  { iso: "RS", name: "Serbia", dialCode: "+381" },
  { iso: "SC", name: "Seychelles", dialCode: "+248" },
  { iso: "SL", name: "Sierra Leone", dialCode: "+232" },
  { iso: "SG", name: "Singapore", dialCode: "+65" },
  { iso: "SX", name: "Sint Maarten", dialCode: "+1721" },
  { iso: "SK", name: "Slovakia", dialCode: "+421" },
  { iso: "SI", name: "Slovenia", dialCode: "+386" },
  { iso: "SB", name: "Solomon Islands", dialCode: "+677" },
  { iso: "SO", name: "Somalia", dialCode: "+252" },
  { iso: "ZA", name: "South Africa", dialCode: "+27" },
  { iso: "KR", name: "South Korea", dialCode: "+82" },
  { iso: "SS", name: "South Sudan", dialCode: "+211" },
  { iso: "ES", name: "Spain", dialCode: "+34" },
  { iso: "LK", name: "Sri Lanka", dialCode: "+94" },
  { iso: "SD", name: "Sudan", dialCode: "+249" },
  { iso: "SR", name: "Suriname", dialCode: "+597" },
  { iso: "SE", name: "Sweden", dialCode: "+46" },
  { iso: "CH", name: "Switzerland", dialCode: "+41" },
  { iso: "SY", name: "Syria", dialCode: "+963" },
  { iso: "TW", name: "Taiwan", dialCode: "+886" },
  { iso: "TJ", name: "Tajikistan", dialCode: "+992" },
  { iso: "TZ", name: "Tanzania", dialCode: "+255" },
  { iso: "TH", name: "Thailand", dialCode: "+66" },
  { iso: "TL", name: "Timor-Leste", dialCode: "+670" },
  { iso: "TG", name: "Togo", dialCode: "+228" },
  { iso: "TO", name: "Tonga", dialCode: "+676" },
  { iso: "TT", name: "Trinidad and Tobago", dialCode: "+1868" },
  { iso: "TN", name: "Tunisia", dialCode: "+216" },
  { iso: "TR", name: "Turkey", dialCode: "+90" },
  { iso: "TM", name: "Turkmenistan", dialCode: "+993" },
  { iso: "TC", name: "Turks and Caicos Islands", dialCode: "+1649" },
  { iso: "TV", name: "Tuvalu", dialCode: "+688" },
  { iso: "UG", name: "Uganda", dialCode: "+256" },
  { iso: "UA", name: "Ukraine", dialCode: "+380" },
  { iso: "UY", name: "Uruguay", dialCode: "+598" },
  { iso: "UZ", name: "Uzbekistan", dialCode: "+998" },
  { iso: "VU", name: "Vanuatu", dialCode: "+678" },
  { iso: "VA", name: "Vatican City", dialCode: "+379" },
  { iso: "VE", name: "Venezuela", dialCode: "+58" },
  { iso: "VN", name: "Vietnam", dialCode: "+84" },
  { iso: "VG", name: "British Virgin Islands", dialCode: "+1284" },
  { iso: "VI", name: "U.S. Virgin Islands", dialCode: "+1340" },
  { iso: "YE", name: "Yemen", dialCode: "+967" },
  { iso: "ZM", name: "Zambia", dialCode: "+260" },
  { iso: "ZW", name: "Zimbabwe", dialCode: "+263" },
];

// Longest dial codes first so "+1684" matches before "+1" and "+971" matches accurately.
const COUNTRIES_BY_DIAL_CODE_DESC = [...COUNTRIES].sort(
  (a, b) => b.dialCode.length - a.dialCode.length,
);

function CountryFlag({ iso, className }: { iso: keyof typeof Flags; className?: string }) {
  const FlagComponent = Flags[iso];
  if (!FlagComponent) return null;
  return (
    <FlagComponent
      aria-hidden="true"
      className={cn(
        "h-3.5 w-5 shrink-0 rounded-[2px] object-cover ring-1 ring-black/10 dark:ring-white/15",
        className,
      )}
    />
  );
}

export function getCountryByIso(iso: keyof typeof Flags): CountryOption {
  return COUNTRIES.find((c) => c.iso === iso) ?? COUNTRIES[0];
}

/**
 * Splits a stored phone string (e.g. "+92 300 1234567" or "555-000-0000")
 * into its matched country option and national number portion.
 */
export function parsePhoneValue(
  rawValue: string | null | undefined,
  fallbackIso: keyof typeof Flags = DEFAULT_COUNTRY_ISO,
): { country: CountryOption; nationalNumber: string } {
  const fallback = getCountryByIso(fallbackIso);
  const trimmed = (rawValue ?? "").trim();

  if (!trimmed || trimmed === "—") {
    return { country: fallback, nationalNumber: "" };
  }

  if (trimmed.startsWith("+")) {
    const compact = trimmed.replace(/\s+/g, "");
    const match = COUNTRIES_BY_DIAL_CODE_DESC.find((c) => compact.startsWith(c.dialCode));
    if (match) {
      const rest = trimmed.slice(match.dialCode.length).trim();
      return { country: match, nationalNumber: rest };
    }
  }

  return { country: fallback, nationalNumber: trimmed };
}

/**
 * Validates a combined phone number string against standard E.164 digit length bounds.
 */
export function getPhoneValidationError(
  rawValue: string | null | undefined,
  required: boolean,
): string | null {
  const trimmed = (rawValue ?? "").trim();
  const { country, nationalNumber } = parsePhoneValue(trimmed);
  const nationalDigits = nationalNumber.replace(/\D/g, "");

  if (!nationalDigits) {
    return required ? "Phone number is required" : null;
  }

  const dialDigits = country.dialCode.replace(/\D/g, "");
  const totalDigits = dialDigits.length + nationalDigits.length;

  if (nationalDigits.length < 6) {
    return "Please enter a valid phone number";
  }

  if (totalDigits > 15) {
    return "Phone number cannot exceed 15 digits";
  }

  return null;
}

interface PhoneInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  defaultCountry?: keyof typeof Flags;
  disabled?: boolean;
  hasError?: boolean;
  className?: string;
}

export function PhoneInput({
  id,
  value,
  onChange,
  onBlur,
  defaultCountry = DEFAULT_COUNTRY_ISO,
  disabled = false,
  hasError = false,
  className,
}: PhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIso, setSelectedIso] = useState<keyof typeof Flags>(
    () => parsePhoneValue(value, defaultCountry).country.iso,
  );
  const searchInputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => parsePhoneValue(value, selectedIso), [value, selectedIso]);

  // Preserve the user's chosen country (e.g., Canada +1 vs United States +1) when dial codes collide.
  const activeCountry = useMemo(() => {
    const selected = getCountryByIso(selectedIso);
    if (!value.trim() || selected.dialCode === parsed.country.dialCode) {
      return selected;
    }
    return parsed.country;
  }, [selectedIso, value, parsed.country]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dialCode.includes(q) ||
        c.dialCode.replace("+", "").includes(q),
    );
  }, [search]);

  const handleCountrySelect = (country: CountryOption) => {
    setSelectedIso(country.iso);
    setOpen(false);
    setSearch("");
    const currentNational = parsed.nationalNumber.trim();
    onChange(currentNational ? `${country.dialCode} ${currentNational}` : "");
  };

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    // Automatically detect international numbers pasted or typed with a leading "+"
    if (raw.trim().startsWith("+")) {
      const compact = raw.trim().replace(/\s+/g, "");
      const match = COUNTRIES_BY_DIAL_CODE_DESC.find((c) => compact.startsWith(c.dialCode));
      if (match) {
        const rest = raw
          .trim()
          .slice(match.dialCode.length)
          .replace(/[^\d\s\-()]/g, "")
          .trimStart();
        setSelectedIso(match.iso);
        onChange(rest ? `${match.dialCode} ${rest}` : "");
        return;
      }
    }

    const sanitized = raw.replace(/[^\d\s\-()]/g, "");
    if (!sanitized.trim()) {
      onChange("");
      return;
    }
    onChange(`${activeCountry.dialCode} ${sanitized}`);
  };

  return (
    <div
      className={cn(
        "flex h-9 w-full items-center rounded-md border border-input bg-white dark:bg-zinc-950 shadow-xs transition-colors focus-within:ring-1 focus-within:ring-ring focus-within:border-ring",
        hasError &&
          "border-destructive ring-1 ring-destructive/30 focus-within:border-destructive focus-within:ring-destructive/40",
        disabled && "cursor-not-allowed opacity-50",
        className,
      )}
    >
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (nextOpen) {
            setTimeout(() => searchInputRef.current?.focus(), 0);
          } else {
            setSearch("");
          }
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-label={`Select country code (current: ${activeCountry.name} ${activeCountry.dialCode})`}
            className="flex h-full shrink-0 items-center gap-1.5 rounded-l-md border-r border-input px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus:outline-none disabled:pointer-events-none"
          >
            <CountryFlag iso={activeCountry.iso} />
            <span className="tabular-nums">{activeCountry.dialCode}</span>
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={4}
          className="w-72 p-0 shadow-md z-[100]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <div className="flex items-center border-b px-2.5 py-2">
            <Search className="mr-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search country or dial code..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1" onWheel={(e) => e.stopPropagation()}>
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                No matching countries found
              </div>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = country.iso === activeCountry.iso;
                return (
                  <button
                    key={country.iso}
                    type="button"
                    onClick={() => handleCountrySelect(country)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent",
                      isSelected && "bg-accent/70 font-medium",
                    )}
                  >
                    <CountryFlag iso={country.iso} />
                    <span className="flex-1 truncate text-foreground">{country.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {country.dialCode}
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>

      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        disabled={disabled}
        placeholder={activeCountry.placeholder ?? "000 000 0000"}
        value={parsed.nationalNumber}
        onChange={handleNumberChange}
        onBlur={onBlur}
        className="h-full flex-1 min-w-0 border-0 bg-transparent px-2.5 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
      />
    </div>
  );
}
