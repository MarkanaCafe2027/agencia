import { describe, expect, it } from 'vitest';
import { REGLAS_INICIALES, contarEmojis, reglasDesdeFilas, revisarTexto, temasDesdeFilas, separarHashtags, unirHashtags } from '../src/index.ts';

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

describe('reglas y hashtags compartidos con el panel', () => {
  it('reglasDesdeFilas: sin filas, valores iniciales; con filas, las de la tabla', () => {
    expect(reglasDesdeFilas([])).toEqual(REGLAS_INICIALES);
    expect(
      reglasDesdeFilas([
        { tipo: 'max_emojis', valor: '3' },
        { tipo: 'frase_prohibida', valor: 'oferta' },
      ]),
    ).toEqual({ maxEmojis: 3, maxHashtags: 3, maxExclamaciones: 1, frasesProhibidas: ['oferta'] });
    // Las inactivas no cuentan (HU-30).
    expect(
      reglasDesdeFilas([
        { tipo: 'max_emojis', valor: '4', activa: false },
        { tipo: 'max_emojis', valor: '1', activa: true },
        { tipo: 'frase_prohibida', valor: 'vieja', activa: false },
      ]),
    ).toEqual({ maxEmojis: 1, maxHashtags: 3, maxExclamaciones: 1, frasesProhibidas: [] });
  });

  it('separa y une los hashtags del final del texto', () => {
    const texto = 'Un buen café donde estés.\nEscríbenos por WhatsApp.\n\n#MarkanaCafe #CoffeeCart';
    const r = separarHashtags(texto);
    expect(r).toEqual({ cuerpo: 'Un buen café donde estés.\nEscríbenos por WhatsApp.', hashtags: ['#MarkanaCafe', '#CoffeeCart'] });
    expect(unirHashtags(r.cuerpo, r.hashtags)).toBe(texto);
    expect(separarHashtags('Sin hashtags.')).toEqual({ cuerpo: 'Sin hashtags.', hashtags: [] });
    expect(separarHashtags('Un #hashtag dentro.')).toEqual({ cuerpo: 'Un #hashtag dentro.', hashtags: [] });
    expect(unirHashtags('Hola.', [])).toBe('Hola.');
  });
});

describe('temas vetados (HU-19)', () => {
  const temas = temasDesdeFilas([
    { tema: 'política y elecciones', palabras: ['candidato', 'elecciones'], activo: true },
    { tema: 'fútbol', palabras: ['Alianza Lima'], activo: false },
    { tema: 'sin palabras', palabras: [], activo: true },
  ]);
  const reglas = { ...REGLAS_INICIALES, temasVetados: temas };

  it('solo quedan los activos con palabras', () => {
    expect(temas).toEqual([{ tema: 'política y elecciones', palabras: ['candidato', 'elecciones'] }]);
  });
  it('marca la palabra clave sin importar mayúsculas ni tildes, y solo palabras completas', () => {
    expect(revisarTexto('Café para ver al CANDIDATO.', [], reglas)).toEqual([
      { regla: 'tema_vetado', mensaje: 'Toca un tema vetado (política y elecciones): "candidato".' },
    ]);
    expect(revisarTexto('Las candidatas a reina del barrio.', [], reglas)).toEqual([]);
    expect(revisarTexto('Vamos a Alianza Lima.', [], reglas)).toEqual([]);
  });
});
