// HU-16: los 43 distritos de Lima Metropolitana y los 7 del Callao, con coordenadas
// aproximadas (el centro del distrito). Sirven para el buscador de Ajustes › Público y para el
// clima (F2); se pueden ajustar a mano.

export interface DistritoConocido {
  nombre: string;
  provincia: "Lima" | "Callao";
  latitud: number;
  longitud: number;
}

const d = (nombre: string, latitud: number, longitud: number, provincia: "Lima" | "Callao" = "Lima"): DistritoConocido => ({
  nombre,
  provincia,
  latitud,
  longitud,
});

export const DISTRITOS_LIMA: DistritoConocido[] = [
  d("Ancón", -11.773, -77.176),
  d("Ate", -12.026, -76.92),
  d("Barranco", -12.149, -77.021),
  d("Breña", -12.059, -77.05),
  d("Carabayllo", -11.869, -77.034),
  d("Chaclacayo", -11.977, -76.773),
  d("Chorrillos", -12.168, -77.024),
  d("Cieneguilla", -12.115, -76.814),
  d("Comas", -11.933, -77.05),
  d("El Agustino", -12.043, -76.999),
  d("Independencia", -11.99, -77.05),
  d("Jesús María", -12.075, -77.046),
  d("La Molina", -12.083, -76.93),
  d("La Victoria", -12.065, -77.031),
  d("Lima", -12.046, -77.043),
  d("Lince", -12.083, -77.035),
  d("Los Olivos", -11.973, -77.071),
  d("Lurigancho-Chosica", -11.937, -76.697),
  d("Lurín", -12.274, -76.869),
  d("Magdalena del Mar", -12.09, -77.071),
  d("Miraflores", -12.121, -77.03),
  d("Pachacámac", -12.23, -76.857),
  d("Pucusana", -12.482, -76.797),
  d("Pueblo Libre", -12.075, -77.063),
  d("Puente Piedra", -11.866, -77.076),
  d("Punta Hermosa", -12.334, -76.825),
  d("Punta Negra", -12.366, -76.795),
  d("Rímac", -12.029, -77.03),
  d("San Bartolo", -12.388, -76.78),
  d("San Borja", -12.107, -76.999),
  d("San Isidro", -12.097, -77.037),
  d("San Juan de Lurigancho", -11.982, -77.006),
  d("San Juan de Miraflores", -12.163, -76.965),
  d("San Luis", -12.076, -76.996),
  d("San Martín de Porres", -12.0, -77.06),
  d("San Miguel", -12.078, -77.091),
  d("Santa Anita", -12.045, -76.97),
  d("Santa María del Mar", -12.403, -76.774),
  d("Santa Rosa", -11.806, -77.165),
  d("Santiago de Surco", -12.145, -76.995),
  d("Surquillo", -12.113, -77.02),
  d("Villa El Salvador", -12.213, -76.937),
  d("Villa María del Triunfo", -12.16, -76.938),
  d("Callao", -12.056, -77.118, "Callao"),
  d("Bellavista", -12.062, -77.106, "Callao"),
  d("Carmen de la Legua Reynoso", -12.043, -77.093, "Callao"),
  d("La Perla", -12.067, -77.118, "Callao"),
  d("La Punta", -12.072, -77.163, "Callao"),
  d("Ventanilla", -11.875, -77.126, "Callao"),
  d("Mi Perú", -11.855, -77.123, "Callao"),
];

const sinTildes = (t: string) => t.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");

/** Distritos cuyo nombre contiene lo buscado (sin importar tildes ni mayúsculas). */
export function buscarDistritos(texto: string, limite = 8): DistritoConocido[] {
  const t = sinTildes(texto.trim());
  if (!t) return [];
  return DISTRITOS_LIMA.filter((x) => sinTildes(x.nombre).includes(t)).slice(0, limite);
}
