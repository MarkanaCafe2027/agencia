// D170: «Mis voces». Validación y opciones de cada papel, sin base.

import { describe, expect, it } from 'vitest';
import { ErrorApi } from '../../lib/errores';
import { leerVozGuardada, opcionesDeVoz, type VozGuardada } from '../../lib/voces-guardadas';
import type { ProveedorVoz } from '../../lib/voces';

const error = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e as ErrorApi;
  }
  throw new Error('no falló');
};

describe('leerVozGuardada', () => {
  it('una voz nueva pide proveedor, ID y nombre; limpia espacios; la nota es opcional', () => {
    expect(leerVozGuardada({ proveedor: 'elevenlabs', voz_id: ' 2mx3Z5l1ddYI8j80m20D ', nombre: '  Voz de Ana ' }, true)).toEqual({
      proveedor: 'elevenlabs',
      voz_id: '2mx3Z5l1ddYI8j80m20D',
      nombre: 'Voz de Ana',
    });
    expect(leerVozGuardada({ proveedor: 'elevenlabs', voz_id: 'x1', nombre: 'Ana', nota: '  ' }, true)).toMatchObject({ nota: null });
    expect(error(() => leerVozGuardada({ proveedor: 'elevenlabs', nombre: 'Ana' }, true)).message).toBe('Falta el ID de la voz.');
    expect(error(() => leerVozGuardada({ proveedor: 'elevenlabs', voz_id: 'x1', nombre: '  ' }, true)).message).toBe('Escribe el nombre.');
  });

  it('rechaza IDs con espacios, textos largos y campos que no se pueden cambiar', () => {
    expect(error(() => leerVozGuardada({ proveedor: 'elevenlabs', voz_id: 'a b', nombre: 'Ana' }, true)).message).toBe('El ID de la voz no lleva espacios.');
    expect(error(() => leerVozGuardada({ proveedor: 'elevenlabs', voz_id: 'x1', nombre: 'a'.repeat(81) }, true)).message).toBe('El nombre admite hasta 80 caracteres.');
    expect(error(() => leerVozGuardada({ nombre: 'Ana', voz_id: 'otro' }, false))).toMatchObject({ estado: 400, codigo: 'DATOS_INVALIDOS', message: 'No se puede cambiar: voz_id.' });
  });

  it('al renombrar, solo nombre y nota, y al menos uno', () => {
    expect(leerVozGuardada({ nombre: 'Voz Christian Columbus' }, false)).toEqual({ nombre: 'Voz Christian Columbus' });
    expect(leerVozGuardada({ nota: null }, false)).toEqual({ nota: null });
    expect(error(() => leerVozGuardada({}, false)).message).toBe('No llegó ningún cambio.');
    expect(error(() => leerVozGuardada({ nombre: '' }, false)).message).toBe('Escribe el nombre.');
  });
});

describe('opcionesDeVoz', () => {
  const eleven: ProveedorVoz = { clave: 'elevenlabs', nombre: 'ElevenLabs', sugeridas: [], falta: null };
  const chirp: ProveedorVoz = { clave: 'google_tts_chirp3', nombre: 'Chirp 3 HD', sugeridas: ['es-US-Chirp3-HD-Kore', 'es-US-Chirp3-HD-Puck'], falta: null };
  const guardada = (proveedor: string, voz_id: string, nombre: string): VozGuardada => ({
    id: voz_id, proveedor, proveedor_nombre: proveedor, voz_id, nombre, nota: null, en_uso: [],
  });
  const guardadas = [guardada('elevenlabs', '2mx3Z5l1ddYI8j80m20D', 'Voz Christian Columbus'), guardada('google_tts_chirp3', 'es-US-Chirp3-HD-Kore', 'Kore cálida')];

  it('ElevenLabs muestra el nombre, nunca el ID', () => {
    expect(opcionesDeVoz(eleven, guardadas, null)).toEqual([{ valor: '2mx3Z5l1ddYI8j80m20D', texto: 'Voz Christian Columbus' }]);
  });

  it('Google: las guardadas por su nombre y después las sugeridas que no están guardadas', () => {
    expect(opcionesDeVoz(chirp, guardadas, 'es-US-Chirp3-HD-Kore')).toEqual([
      { valor: 'es-US-Chirp3-HD-Kore', texto: 'Kore cálida' },
      { valor: 'es-US-Chirp3-HD-Puck', texto: 'es-US-Chirp3-HD-Puck' },
    ]);
  });

  it('una voz en uso que no está guardada aparece primero, sin mostrar su ID', () => {
    expect(opcionesDeVoz(eleven, guardadas, 'pNInz6obpgDQGcFmaJgB')[0]).toEqual({ valor: 'pNInz6obpgDQGcFmaJgB', texto: 'Voz sin nombre: guárdala en Mis voces' });
  });

  it('sin proveedor ni voces no hay opciones', () => {
    expect(opcionesDeVoz(undefined, guardadas, null)).toEqual([]);
    expect(opcionesDeVoz(eleven, [], null)).toEqual([]);
  });
});
