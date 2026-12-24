import { celularLegible, celularParaApi, dpiAccesible, dpiValido, mostrarDpi, normalizarDpi, parsearPiezas, permisosExpediente, textoSaldo } from './expediente.util';

describe('permisosExpediente', () => {
  it('DOCTOR: todo', () => {
    expect(permisosExpediente('DOCTOR')).toEqual({ verDpiCompleto: true, editarPerfil: true, editarHistoria: true, verVersiones: true, escribirNotas: true });
  });
  it('ENCARGADA: DPI completo y perfil, pero no historia ni notas', () => {
    expect(permisosExpediente('ASISTENTE_ENCARGADA')).toEqual({ verDpiCompleto: true, editarPerfil: true, editarHistoria: false, verVersiones: false, escribirNotas: false });
  });
  it('ASISTENTE: edita perfil sin ver el DPI completo', () => {
    expect(permisosExpediente('ASISTENTE')).toEqual({ verDpiCompleto: false, editarPerfil: true, editarHistoria: false, verVersiones: false, escribirNotas: false });
  });
  it('sin rol: nada', () => {
    expect(Object.values(permisosExpediente(undefined)).every((v) => v === false)).toBe(true);
  });
});

describe('DPI', () => {
  it('acepta 13 dígitos con espacios o guiones y los envía sin separadores', () => {
    expect(dpiValido('2345 67890 0101')).toBe(true);
    expect(normalizarDpi('2345-67890-0101')).toBe('2345678900101');
    expect(dpiValido('123')).toBe(false);
    expect(dpiValido('23456789001AB')).toBe(false);
  });
  it('agrupa el completo, pero un DPI enmascarado se muestra tal como llegó', () => {
    expect(mostrarDpi('2345678900101')).toBe('2345 67890 0101');
    expect(mostrarDpi('•••• •••• •0101')).toBe('•••• •••• •0101');
    expect(mostrarDpi(null)).toBe('');
  });
  it('el enmascarado se lee «terminado en»', () => {
    expect(dpiAccesible('•••• •••• •0101')).toBe('DPI terminado en 0101');
  });
});

describe('teléfono', () => {
  it('convierte 8 dígitos a +502 y rechaza lo demás', () => {
    expect(celularParaApi('5555 1234')).toBe('+50255551234');
    expect(celularParaApi('5555-1234')).toBe('+50255551234');
    expect(celularParaApi('555')).toBeNull();
  });
  it('lo muestra legible', () => {
    expect(celularLegible('+50255551234')).toBe('5555 1234');
  });
});

describe('textoSaldo', () => {
  it('Debe / A favor / Sin saldo sin usar flotantes', () => {
    expect(textoSaldo('450.00')).toContain('Debe');
    expect(textoSaldo('450.00')).toContain('450.00');
    expect(textoSaldo('-20.50')).toContain('A favor');
    expect(textoSaldo('0.00')).toBe('Sin saldo');
    expect(textoSaldo('xx')).toBe('Saldo no disponible');
  });
});

describe('parsearPiezas', () => {
  it('ordena, quita repetidas y acepta separadores', () => {
    expect(parsearPiezas('26, 16 16;48')).toEqual([16, 26, 48]);
    expect(parsearPiezas('')).toEqual([]);
  });
  it('rechaza piezas que no son FDI', () => {
    expect(parsearPiezas('19')).toBeNull();
    expect(parsearPiezas('9')).toBeNull();
    expect(parsearPiezas('abc')).toBeNull();
  });
});
