/** Округляет курс валюты до 2 знаков после запятой; нечисловые значения возвращает как есть. */
export function formatCurrencyRate(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const text = String(raw).trim();
  if (!text) return '';
  const num = Number.parseFloat(text.replace(/\s+/g, '').replace(',', '.'));
  if (!Number.isFinite(num)) return text;
  return num.toFixed(2);
}
