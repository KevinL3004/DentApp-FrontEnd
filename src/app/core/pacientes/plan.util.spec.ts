import { plan, linea } from '../../../testing/plan';
import {
  centavosConSigno, desdeCobrar, desdeDescuento, dineroApi, dineroHablado, exigeMotivo, lineaCorregible, lineaEditable, permisosPlan, planEditable, textoLinea, validarLinea, validarMotivo, lineasVisibles,
} from './plan.util';
import { Tratamiento } from './plan.models';

const trat: Tratamiento = { id: 'c1', nombre: 'Resina', precioSugerido: '350.00', activo: true, version: 1, creadoEn: '', actualizadoEn: '' };
const base = { tratamiento: trat, piezas: '', fechaProgramada: '', precio: '350.00', descuento: '0.00', montoCobrar: '350.00', motivo: '' };

describe('permisosPlan', () => {
  it('DOCTOR y ENCARGADA gestionan precios, corrección, reactivación y catálogo', () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA'] as const) {
      const p = permisosPlan(rol);
      expect([p.cambiarPrecios, p.corregir, p.reactivar, p.administrarCatalogo, p.verMotivos, p.verRetenido, p.reemplazarComprobante]).toEqual(Array(7).fill(true));
    }
  });
  it('ASISTENTE no cambia precios, no corrige, no reactiva, no ve motivos ni retenido ni reemplaza comprobantes', () => {
    const p = permisosPlan('ASISTENTE');
    expect(p.personal).toBe(true);
    expect([p.cambiarPrecios, p.corregir, p.reactivar, p.administrarCatalogo, p.verMotivos, p.verRetenido, p.reemplazarComprobante]).toEqual(Array(7).fill(false));
  });
  it('los tres roles crean y rechazan planes (GET /planes/opciones sirve a todo el personal); solo los gestores anulan pagos', () => {
    for (const rol of ['DOCTOR', 'ASISTENTE_ENCARGADA', 'ASISTENTE'] as const) {
      const p = permisosPlan(rol);
      expect([p.crearPlan, p.rechazar]).toEqual([true, true]);
    }
    expect(permisosPlan('DOCTOR').anularPago).toBe(true);
    expect(permisosPlan('ASISTENTE_ENCARGADA').anularPago).toBe(true);
    expect(permisosPlan('ASISTENTE').anularPago).toBe(false);
  });
  it('sin rol no hay permisos', () => {
    expect(permisosPlan(undefined).personal).toBe(false);
    expect(permisosPlan(undefined).crearPlan).toBe(false);
    expect(permisosPlan(undefined).rechazar).toBe(false);
  });
});

describe('dinero con signo', () => {
  it('formatea sin flotantes', () => {
    expect(dineroApi('1250.00')).toBe('Q\u00A01,250.00');
    expect(dineroApi('-20.50')).toBe('−Q\u00A020.50');
    expect(dineroApi('abc')).toBe('—');
    expect(dineroApi(null)).toBe('—');
    expect(centavosConSigno('-0.05')).toBe(-5);
    expect(centavosConSigno('0.1')).toBe(10);
  });
  it('texto hablado', () => {
    expect(dineroHablado('-150.00')).toBe('menos 150 quetzales');
    expect(dineroHablado('1.01')).toBe('1 quetzal con 1 centavo');
  });
});

describe('montos de una línea (centavos)', () => {
  it('descuento recalcula a cobrar y viceversa', () => {
    expect(desdeDescuento(35000, '50')).toEqual({ precio: 35000, descuento: 5000, montoCobrar: 30000 });
    expect(desdeCobrar(35000, '300.00')).toEqual({ precio: 35000, descuento: 5000, montoCobrar: 30000 });
  });
  it('rechaza lo que supera el precio o no es monto', () => {
    expect(desdeDescuento(35000, '350.01')).toBeNull();
    expect(desdeCobrar(35000, '400')).toBeNull();
    expect(desdeDescuento(35000, 'x')).toBeNull();
  });
  it('exige motivo si hay descuento o el precio difiere del catálogo', () => {
    expect(exigeMotivo(35000, 0, 35000)).toBe(false);
    expect(exigeMotivo(35000, 100, 35000)).toBe(true);
    expect(exigeMotivo(30000, 0, 35000)).toBe(true);
  });
});

describe('validarLinea', () => {
  it('sin tratamiento en un alta', () => {
    expect(validarLinea({ ...base, tratamiento: null }, { cambiaPrecios: true, motivoRequerido: false }).tratamiento).toBeTruthy();
  });
  it('en edición no exige tratamiento', () => {
    expect(validarLinea({ ...base, tratamiento: null }, { cambiaPrecios: true, motivoRequerido: false, edicion: true })).toEqual({});
  });
  it('pieza inválida y precio sobre el tope de Q 150,000', () => {
    const e = validarLinea({ ...base, piezas: '19', precio: '150000.01' }, { cambiaPrecios: true, motivoRequerido: false });
    expect(e.piezas).toContain('FDI');
    expect(e.precio).toContain('150,000.00');
  });
  it('descuento mayor que el precio', () => {
    expect(validarLinea({ ...base, descuento: '400.00' }, { cambiaPrecios: true, motivoRequerido: false }).descuento).toBeTruthy();
  });
  it('motivo obligatorio de al menos 3 caracteres', () => {
    expect(validarLinea({ ...base, motivo: 'ab' }, { cambiaPrecios: true, motivoRequerido: true }).motivo).toBeTruthy();
    expect(validarLinea({ ...base, motivo: 'abc' }, { cambiaPrecios: true, motivoRequerido: true }).motivo).toBeUndefined();
  });
  it('la asistente no valida precios (solo lectura)', () => {
    expect(validarLinea({ ...base, precio: 'basura' }, { cambiaPrecios: false, motivoRequerido: false })).toEqual({});
  });
  it('validarMotivo', () => {
    expect(validarMotivo('  ')).toBeTruthy();
    expect(validarMotivo('x'.repeat(201))).toBeTruthy();
    expect(validarMotivo('Error de captura')).toBe('');
  });
});

describe('estados', () => {
  it('las líneas solo se editan en PROPUESTO o ACEPTADO y PENDIENTES', () => {
    expect(planEditable('PROPUESTO')).toBe(true);
    expect(planEditable('ACEPTADO')).toBe(true);
    for (const e of ['VENCIDO', 'RECHAZADO', 'COMPLETADO'] as const) expect(planEditable(e)).toBe(false);
    expect(lineaEditable(plan({ estado: 'ACEPTADO' }), linea())).toBe(true);
    expect(lineaEditable(plan({ estado: 'ACEPTADO' }), linea({ estado: 'REALIZADA' }))).toBe(false);
    expect(lineaEditable(plan({ estado: 'VENCIDO' }), linea())).toBe(false);
  });
  it('corregir: solo gestores, línea realizada, plan aceptado o completado', () => {
    const real = linea({ estado: 'REALIZADA' });
    expect(lineaCorregible(plan({ estado: 'ACEPTADO' }), real, permisosPlan('DOCTOR'))).toBe(true);
    expect(lineaCorregible(plan({ estado: 'COMPLETADO' }), real, permisosPlan('ASISTENTE_ENCARGADA'))).toBe(true);
    expect(lineaCorregible(plan({ estado: 'ACEPTADO' }), real, permisosPlan('ASISTENTE'))).toBe(false);
    expect(lineaCorregible(plan({ estado: 'VENCIDO' }), real, permisosPlan('DOCTOR'))).toBe(false);
  });
  it('texto de línea siempre con palabras y las quitadas no se muestran', () => {
    expect(textoLinea(linea())).toBe('Pendiente');
    expect(textoLinea(linea({ estado: 'REALIZADA', realizadaEn: '2027-01-05' }))).toBe('Realizada el 05/01/2027');
    expect(lineasVisibles(plan({ lineas: [linea(), linea({ id: 'l2', estado: 'QUITADA' })] }))).toHaveLength(1);
  });
});
