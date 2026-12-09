// Tallformat for UI-et: norsk desimalkomma og tusenskille (nb-NO).

/** Som Number.toFixed, men med norsk format: tall(94.71, 1) -> "94,7". */
export function tall(x: number, desimaler = 1): string {
  return x.toLocaleString("nb-NO", { minimumFractionDigits: desimaler, maximumFractionDigits: desimaler });
}

/** Timer uten unødvendige desimaler: 37,5 / 30 / 0,5. */
export function timer(x: number): string {
  return x.toLocaleString("nb-NO", { maximumFractionDigits: 1 });
}
