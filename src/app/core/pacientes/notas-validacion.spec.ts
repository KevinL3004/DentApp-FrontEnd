import { BorradorNota, hayErrores, validarNota } from './notas-validacion';

const base: BorradorNota = { fechaAtencion: '2026-12-20', piezas: '', sistolica: '', diastolica: '', pulso: '', comentario: 'Control' };
const HOY = '2026-12-23';

describe('validarNota', () => {
  it('una nota mínima es válida', () => {
    expect(hayErrores(validarNota(base, HOY))).toBe(false);
  });
  it('el comentario es obligatorio y tiene tope de 4 000', () => {
    expect(validarNota({ ...base, comentario: '  ' }, HOY).comentario).toBeTruthy();
    expect(validarNota({ ...base, comentario: 'x'.repeat(4001) }, HOY).comentario).toContain('4000');
  });
  it('la fecha no puede ser futura', () => {
    expect(validarNota({ ...base, fechaAtencion: '2026-12-24' }, HOY).fechaAtencion).toBeTruthy();
  });
  it('piezas FDI inválidas se rechazan', () => {
    expect(validarNota({ ...base, piezas: '16, 99' }, HOY).piezas).toBeTruthy();
    expect(validarNota({ ...base, piezas: '16, 26' }, HOY).piezas).toBeUndefined();
  });
  it('la presión va completa o vacía y dentro de rango', () => {
    expect(validarNota({ ...base, sistolica: '120' }, HOY).presion).toBeTruthy();
    expect(validarNota({ ...base, sistolica: '120', diastolica: '80' }, HOY).presion).toBeUndefined();
    expect(validarNota({ ...base, sistolica: '500', diastolica: '80' }, HOY).presion).toBeTruthy();
  });
  it('el pulso debe ser un entero en rango', () => {
    expect(validarNota({ ...base, pulso: 'abc' }, HOY).pulso).toBeTruthy();
    expect(validarNota({ ...base, pulso: '72' }, HOY).pulso).toBeUndefined();
  });
});
