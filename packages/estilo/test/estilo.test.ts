import { describe, expect, it } from 'vitest';
import { REGLAS_INICIALES, contarEmojis, revisarTexto } from '../src/index.ts';

const reglas = REGLAS_INICIALES;

describe('revisarTexto', () => {
  it('acepta un texto que cumple las reglas de Markana', () => {
    const texto = 'Tu baby shower merece un buen café. Frappés para todos, también para los niños. Reserva tu fecha.';
    expect(revisarTexto(texto, ['#MarkanaCafe', '#CoffeeCart', '#Lima'], reglas)).toEqual([]);
  });

  it('usa los valores iniciales de CLAUDE.md', () => {
    expect(reglas).toMatchObject({ maxEmojis: 2, maxHashtags: 3, maxExclamaciones: 1 });
    expect(reglas.frasesProhibidas).toEqual(expect.arrayContaining(['estimado cliente', 'súper promo']));
  });

  it('rechaza más de 2 emojis', () => {
    const fallos = revisarTexto('Café ☕ frappé 🧋 y fiesta 🎉', [], reglas);
    expect(fallos.map((f) => f.regla)).toEqual(['emojis']);
  });

  it('cuenta un emoji compuesto (ZWJ) como uno', () => {
    expect(contarEmojis('👩‍👩‍👧')).toBe(1);
  });

  it('rechaza más de 3 hashtags, contando los del texto y la lista sin repetir', () => {
    const fallos = revisarTexto('Hola #Lima', ['#lima', '#MarkanaCafe', '#CoffeeCart', '#Eventos'], reglas);
    expect(fallos.map((f) => f.regla)).toEqual(['hashtags']);
  });

  it('rechaza hashtags con espacios o sin #', () => {
    const fallos = revisarTexto('Hola', ['Markana', '#Coffee Cart'], reglas);
    expect(fallos.filter((f) => f.regla === 'hashtag_invalido')).toHaveLength(2);
  });

  it('acepta "¡Hola!" como una exclamación y rechaza dos', () => {
    expect(revisarTexto('¡Hola! Reserva tu fecha.', [], reglas)).toEqual([]);
    expect(revisarTexto('¡Hola! ¡Reserva tu fecha!', [], reglas).map((f) => f.regla)).toEqual(['exclamaciones']);
  });

  it('detecta frases prohibidas sin importar tildes ni mayúsculas', () => {
    const fallos = revisarTexto('SUMERGETE en el sabor. Estimado Cliente, gracias.', [], reglas);
    expect(fallos.map((f) => f.mensaje)).toEqual([
      'Usa la frase prohibida "sumérgete".',
      'Usa la frase prohibida "estimado cliente".',
    ]);
  });

  it('no confunde una palabra que contiene la frase', () => {
    expect(revisarTexto('Lo descubrimos juntos.', [], reglas)).toEqual([]);
  });
});
