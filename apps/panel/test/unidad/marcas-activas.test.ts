// MARCAS_ACTIVAS (Paso 14.1, D150): qué marcas están encendidas en este despliegue.
import { describe, expect, it } from 'vitest';
import { PASOS_ACTIVAR } from '../../lib/ficha';
import { enMarcasActivas } from '../../lib/marcas';

describe('enMarcasActivas', () => {
  it('sin la variable (en local) no limita nada', () => {
    expect(enMarcasActivas('consultora', {})).toBe(true);
    expect(enMarcasActivas('consultora', { MARCAS_ACTIVAS: '  ' })).toBe(true);
  });
  it('con la variable, solo las de la lista (comas y espacios sueltos)', () => {
    expect(enMarcasActivas('markana', { MARCAS_ACTIVAS: 'markana' })).toBe(true);
    expect(enMarcasActivas('consultora', { MARCAS_ACTIVAS: 'markana' })).toBe(false);
    expect(enMarcasActivas('consultora', { MARCAS_ACTIVAS: 'markana, consultora' })).toBe(true);
    expect(enMarcasActivas('consultora', { MARCAS_ACTIVAS: 'markana,consultorax' })).toBe(false);
  });
  it('el interruptor muestra los 7 pasos del plan', () => {
    expect(PASOS_ACTIVAR).toHaveLength(7);
    expect(PASOS_ACTIVAR[4]).toContain('MARCAS_ACTIVAS=markana,consultora');
  });
});
