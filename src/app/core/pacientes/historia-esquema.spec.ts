import { ANTECEDENTES, SECCIONES, escribir, etiquetaAlerta, leer, limpiarDatos, textoCampo } from './historia-esquema';

describe('historia-esquema', () => {
  it('tiene las 6 secciones del formulario y 31 antecedentes para alertas manuales', () => {
    expect(SECCIONES.map((s) => s.id)).toEqual(['motivo', 'antecedentesMedicos', 'alergias', 'medicamentos', 'odontologicos', 'habitos']);
    expect(ANTECEDENTES).toHaveLength(31);
  });

  it('escribir no muta el original y crea los niveles', () => {
    const base = {};
    const d = escribir(base, 'habitos.tabaco.estado', 'SI');
    expect(base).toEqual({});
    expect(leer(d, 'habitos.tabaco.estado')).toBe('SI');
    expect(leer(escribir(d, 'habitos.tabaco.estado', undefined), 'habitos.tabaco.estado')).toBeUndefined();
  });

  it('limpiarDatos quita vacíos y un detalle sin respuesta; una historia vacía es válida', () => {
    const sucio = {
      motivo: { motivoConsulta: '  Dolor  ', medicoCabecera: { nombre: '', telefono: '' } },
      alergias: { penicilina: { respuesta: 'SI', detalle: 'Rash' }, latex: { detalle: 'huérfano' }, otras: {} },
      medicamentos: { lista: [{ nombre: '', dosis: '' }], insulina: true },
    };
    expect(limpiarDatos(sucio)).toEqual({
      motivo: { motivoConsulta: 'Dolor' },
      alergias: { penicilina: { respuesta: 'SI', detalle: 'Rash' } },
      medicamentos: { insulina: true },
    });
    expect(limpiarDatos({})).toEqual({});
  });

  it('textoCampo muestra «Sí — detalle» y omite lo no contestado', () => {
    const c = SECCIONES[2].campos[0];
    expect(textoCampo({ alergias: { penicilina: { respuesta: 'SI', detalle: 'Rash' } } }, c)).toBe('Sí — Rash');
    expect(textoCampo({}, c)).toBe('');
  });

  it('etiquetas de alerta: AUTO, manual y clave desconocida tal cual', () => {
    expect(etiquetaAlerta('DIABETES')).toBe('Diabetes');
    expect(etiquetaAlerta('alergias.latex')).toBe('Látex');
    expect(etiquetaAlerta('CLAVE_NUEVA')).toBe('CLAVE_NUEVA');
  });
});
