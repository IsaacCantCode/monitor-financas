/**
 * Formatação de moeda e números para a app Monitor de Finanças
 */

export function formatCurrency(
  value: number,
  currency = "EUR",
  locale = "pt-PT"
): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCurrencyCompact(
  value: number,
  currency = "EUR",
  locale = "pt-PT"
): string {
  const absValue = Math.abs(value);
  const sign = value < 0 ? "−" : "";

  if (absValue >= 1_000_000) {
    const formatted = (absValue / 1_000_000).toFixed(1).replace(".", ",");
    return `${sign}${formatted}M ${currency === "EUR" ? "€" : currency}`;
  }
  if (absValue >= 1_000) {
    const formatted = (absValue / 1_000).toFixed(1).replace(".", ",");
    return `${sign}${formatted}k ${currency === "EUR" ? "€" : currency}`;
  }
  return formatCurrency(value, currency, locale);
}

export function formatPercent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}