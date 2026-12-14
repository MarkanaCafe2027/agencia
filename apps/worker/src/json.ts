// Los modelos a veces envuelven el JSON en ```json ... ``` o agregan una frase.
// Esto saca el primer objeto JSON del texto; si no hay, lanza un error claro.

export function extraerJson(texto: string): unknown {
  const sinCercas = texto.replace(/```(?:json)?/gi, '').trim();
  try {
    return JSON.parse(sinCercas);
  } catch {
    const inicio = sinCercas.indexOf('{');
    const fin = sinCercas.lastIndexOf('}');
    if (inicio === -1 || fin <= inicio) throw new Error('La respuesta no trae un objeto JSON.');
    try {
      return JSON.parse(sinCercas.slice(inicio, fin + 1));
    } catch (e) {
      throw new Error(`El JSON no se puede leer: ${(e as Error).message}`);
    }
  }
}
