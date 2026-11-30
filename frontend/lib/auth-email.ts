export const COMPANY_DOMAIN = "komunalec-strumica.com.mk"

// A bare username gets the company domain. Any other domain returns null.
export function toCompanyEmail(input: string): string | null {
  const raw = input.toLowerCase().replace(/\s/g, "")
  if (!raw.includes("@")) return `${raw}@${COMPANY_DOMAIN}`
  return raw.endsWith(`@${COMPANY_DOMAIN}`) ? raw : null
}
