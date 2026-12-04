import { Temporal } from '@js-temporal/polyfill';

const TemporalApi = (globalThis as any).Temporal;

/**
 * Devuelve el instante actual como Temporal.Instant para columnas TIMESTAMPTZ de Prisma 8.
 */
export function nowInstant() {
  return TemporalApi.Instant.fromEpochMilliseconds(Date.now());
}

/**
 * Convierte un string ISO, fecha corta (YYYY-MM-DD) o Date a Temporal.Instant.
 * Normaliza con .toISOString() para aceptar también fechas sin hora como "1995-05-20".
 */
export function toInstant(value?: string | Date | null) {
  if (!value) return null;
  const iso = value instanceof Date ? value.toISOString() : new Date(value).toISOString();
  return TemporalApi.Instant.from(iso);
}

/**
 * Convierte Temporal.Instant, Date o string a milisegundos para cálculos/comparaciones en JS.
 */
export function toEpochMs(value: unknown): number {
  return new Date(String(value)).getTime();
}