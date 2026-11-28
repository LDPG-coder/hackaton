export interface VesRateQuote {
  rate: number;
  source: string;
  updatedAt: string;
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Parses `GET https://ve.dolarapi.com/v1/dolares/oficial` (official BCV quote).
 */
export function parseDolarApiOficial(payload: unknown): VesRateQuote | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  if (!isPositiveFiniteNumber(record.promedio)) return null;

  const updatedAt =
    typeof record.fechaActualizacion === "string" && record.fechaActualizacion.trim()
      ? record.fechaActualizacion.trim()
      : new Date().toISOString();

  return {
    rate: record.promedio,
    source: "BCV (DolarApi)",
    updatedAt,
  };
}

/**
 * Parses `GET https://open.er-api.com/v6/latest/USD` secondary official VES quote.
 */
export function parseOpenErApiVes(payload: unknown): VesRateQuote | null {
  if (!payload || typeof payload !== "object") return null;
  const record = payload as Record<string, unknown>;
  const rates = record.rates;
  if (!rates || typeof rates !== "object") return null;

  const ves = (rates as Record<string, unknown>).VES;
  if (!isPositiveFiniteNumber(ves)) return null;

  const updatedAt =
    typeof record.time_last_update_utc === "string" && record.time_last_update_utc.trim()
      ? record.time_last_update_utc.trim()
      : new Date().toISOString();

  return {
    rate: ves,
    source: "ExchangeRate-API",
    updatedAt,
  };
}

/**
 * Computes exact Bs equivalent rounded to 2 decimals.
 */
export function calculateVesEquivalent(amountUsd: number, vesPerUsd: number): number {
  if (!isPositiveFiniteNumber(amountUsd) || !isPositiveFiniteNumber(vesPerUsd)) {
    throw new Error("El monto en USD y la tasa VES deben ser números positivos finitos.");
  }
  return Number((amountUsd * vesPerUsd).toFixed(2));
}

const ES_VE_FORMATTER = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: true,
});

/**
 * Formats Bolívares in Venezuelan locale (`2.779,08`).
 */
export function formatVes(amountBs: number): string {
  if (!Number.isFinite(amountBs) || amountBs < 0) {
    throw new Error("El monto en Bolívares no es válido.");
  }
  return ES_VE_FORMATTER.format(amountBs);
}
