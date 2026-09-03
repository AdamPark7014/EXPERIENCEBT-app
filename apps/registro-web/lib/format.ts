/** Trim and uppercase a name field (matches legacy form behavior). */
export function upperName(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}
