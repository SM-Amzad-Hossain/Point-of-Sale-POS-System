/** EAN-13 helpers — deterministic check digits, internal-prefix generation and validation. */

export function ean13CheckDigit(base12: string): number {
  let sum = 0
  for (let index = 0; index < 12; index += 1) {
    const digit = Number(base12[index])
    sum += index % 2 === 0 ? digit : digit * 3
  }
  return (10 - (sum % 10)) % 10
}

export function withCheckDigit(base12: string): string {
  if (!/^\d{12}$/.test(base12)) throw new Error('EAN-13 base must be exactly 12 digits')
  return `${base12}${ean13CheckDigit(base12)}`
}

export function isValidEan13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false
  return ean13CheckDigit(value.slice(0, 12)) === Number(value[12])
}

/**
 * Generates an EAN-13 code using the 200–299 internal-use prefix,
 * suitable for in-store barcodes that never collide with manufacturer GTINs.
 */
export function generateEan13(prefix = '200'): string {
  const random = Math.floor(Math.random() * 1_000_000_000)
    .toString()
    .padStart(9, '0')
  return withCheckDigit(`${prefix}${random}`)
}

/** Sequential-ish barcode derived from a numeric seed, still with a valid check digit. */
export function barcodeFromSeed(seed: number, prefix = '200'): string {
  return withCheckDigit(`${prefix}${String(Math.max(0, Math.floor(seed))).padStart(9, '0')}`)
}

export function barcodeFormat(value: string | null | undefined): 'EAN13' | 'CODE128' {
  return value && /^\d{13}$/.test(value) ? 'EAN13' : 'CODE128'
}
