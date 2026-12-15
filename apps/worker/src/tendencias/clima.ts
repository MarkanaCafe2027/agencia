// Clima: pronóstico de 7 días para cada distrito activo con coordenadas, con la Weather API de
// Google Maps Platform (uso comercial permitido; D145). Una fila por distrito con el resumen de la semana.

import { ErrorFuente, recortar, type Candidata, type Distrito, type EntornoFuentes } from './tipos.js';

export const URL_CLIMA = 'https://weather.googleapis.com/v1/forecast/days:lookup';
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

interface DiaClima {
  displayDate?: { year: number; month: number; day: number };
  daytimeForecast?: { weatherCondition?: { description?: { text?: string } }; precipitation?: { probability?: { percent?: number } } };
  maxTemperature?: { degrees?: number };
  minTemperature?: { degrees?: number };
}

/** «lun 21: 17-23 °C, parcialmente nublado, lluvia 10 %». */
export function resumenDia(d: DiaClima): string | null {
  const f = d.displayDate;
  if (!f) return null;
  const dia = DIAS[new Date(Date.UTC(f.year, f.month - 1, f.day)).getUTCDay()];
  const min = d.minTemperature?.degrees;
  const max = d.maxTemperature?.degrees;
  const temp = typeof min === 'number' && typeof max === 'number' ? `${Math.round(min)}-${Math.round(max)} °C` : '';
  const cielo = d.daytimeForecast?.weatherCondition?.description?.text?.toLowerCase() ?? '';
  const lluvia = d.daytimeForecast?.precipitation?.probability?.percent;
  const partes = [temp, cielo, typeof lluvia === 'number' && lluvia >= 30 ? `lluvia ${lluvia} %` : ''].filter(Boolean);
  return `${dia} ${f.day}: ${partes.join(', ')}`;
}

export async function leerClima(e: EntornoFuentes, distritos: Distrito[]): Promise<Candidata[]> {
  const clave = e.env.CLIMA_API_KEY;
  if (!clave) throw new ErrorFuente('SIN_CLAVE');
  if (!distritos.length) return [];
  const errores: string[] = [];
  const filas: Candidata[] = [];
  for (const d of distritos) {
    const url = new URL(URL_CLIMA);
    url.searchParams.set('location.latitude', String(d.latitud));
    url.searchParams.set('location.longitude', String(d.longitud));
    url.searchParams.set('days', '7');
    url.searchParams.set('languageCode', 'es');
    try {
      const r = await e.fetch(url, { headers: { 'x-goog-api-key': clave } });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      const { forecastDays = [] } = (await r.json()) as { forecastDays?: DiaClima[] };
      const dias = forecastDays.map(resumenDia).filter((x): x is string => !!x);
      if (!dias.length) throw new Error('sin pronóstico');
      const maximas = forecastDays.map((x) => x.maxTemperature?.degrees).filter((x): x is number => typeof x === 'number');
      const tope = maximas.length ? Math.round(Math.max(...maximas)) : null;
      filas.push({
        fuente: 'clima',
        tema: `Clima en ${d.nombre} esta semana${tope !== null ? `: hasta ${tope} °C` : ''}`,
        detalle: recortar(dias.join(' · '), 500),
        enlace: null,
      });
    } catch (err) {
      errores.push(`${d.nombre}: ${(err as Error).message}`);
    }
  }
  if (!filas.length) throw new ErrorFuente(errores.join('; '));
  return filas;
}
