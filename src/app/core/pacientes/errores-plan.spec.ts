import { errorHttp } from '../../../testing/expediente';
import { mensajeErrorCuenta, mensajeErrorPlan, planActivoExistente, planDesactualizado } from './errores-plan';

describe('errores del plan y la cuenta', () => {
  it('403: el de respaldo por precios y el genérico', () => {
    expect(mensajeErrorPlan(errorHttp(403, 'ACCION_NO_PERMITIDA'))).toBe('Tu rol no permite cambiar precios ni aplicar descuentos.');
    expect(mensajeErrorPlan(errorHttp(403, 'ACCESO_DENEGADO'))).toBe('Tu rol no permite esta acción.');
  });
  it('409 con código', () => {
    expect(mensajeErrorPlan(errorHttp(409, 'CARGO_CON_PAGOS'))).toContain('Anula el pago primero');
    expect(mensajeErrorPlan(errorHttp(409, 'OP_ID_EN_USO'))).toBe('No se pudo guardar. Inténtalo de nuevo.');
    expect(mensajeErrorPlan(errorHttp(409, 'LINEA_NO_EDITABLE'))).toContain('Pide una corrección');
    expect(mensajeErrorPlan(errorHttp(409, 'PLAN_ACTIVO_EXISTE'))).toContain('ya tiene un plan propuesto o aceptado');
    expect(mensajeErrorPlan(errorHttp(409, 'TRANSICION_INVALIDA'))).toContain('cambió de estado');
    expect(mensajeErrorPlan(errorHttp(409, 'NOMBRE_DUPLICADO'))).toBe('Ya existe un tratamiento con ese nombre.');
  });
  it('422 con y sin código; el tope llega como MONTO_INVALIDO', () => {
    expect(mensajeErrorPlan(errorHttp(422, 'MOTIVO_REQUERIDO'))).toContain('motivo');
    expect(mensajeErrorPlan(errorHttp(422, 'MONTO_INVALIDO'))).toContain('máximo');
    expect(mensajeErrorPlan(errorHttp(422, 'CARGO_TRATAMIENTO_MAXIMO'))).toContain('150,000.00');
    expect(mensajeErrorCuenta(errorHttp(422, 'PAGO_MONTO_MAXIMO'))).toContain('20,000.00');
    expect(mensajeErrorPlan(errorHttp(422))).toBe('Revisa los campos marcados.');
  });
  it('429, 5xx y red', () => {
    expect(mensajeErrorPlan(errorHttp(429))).toBe('Demasiados intentos. Espera un momento.');
    expect(mensajeErrorPlan(errorHttp(500))).toBe('No se pudo cargar. Intenta de nuevo.');
    expect(mensajeErrorPlan(errorHttp(0))).toBe('No se pudo cargar. Intenta de nuevo.');
  });
  it('nunca muestra el mensaje crudo del servidor', () => {
    const e = errorHttp(409, 'CODIGO_RARO');
    expect(mensajeErrorPlan(e)).not.toContain('CODIGO_RARO');
  });
  it('comprobante: reemplazo restringido y pago anulado', () => {
    expect(mensajeErrorCuenta(errorHttp(403, 'ACCION_NO_PERMITIDA'))).toBe('Solo el doctor o la encargada pueden reemplazar un comprobante.');
    expect(mensajeErrorCuenta(errorHttp(409, 'TRANSICION_INVALIDA'))).toContain('anulado');
    expect(mensajeErrorCuenta(errorHttp(409, 'REFERENCIA_DUPLICADA'))).toBe('Ya existe un pago con esa referencia.');
    expect(mensajeErrorCuenta(errorHttp(413))).toBe('La imagen supera 5 MB.');
  });
  it('detecta planes desactualizados y el plan activo existente', () => {
    expect(planDesactualizado(errorHttp(409, 'VERSION_DESACTUALIZADA'))).toBe(true);
    expect(planDesactualizado(errorHttp(409, 'TRANSICION_INVALIDA'))).toBe(true);
    expect(planDesactualizado(errorHttp(422, 'MONTO_INVALIDO'))).toBe(false);
    const id = '0b8f3c52-1c5e-4c1d-8a3e-5d9a7f2b6c44';
    expect(planActivoExistente(errorHttp(409, 'PLAN_ACTIVO_EXISTE', { planId: id }))).toBe(id);
    expect(planActivoExistente(errorHttp(409, 'PLAN_ACTIVO_EXISTE', { planId: '<x>' }))).toBeNull();
    expect(planActivoExistente(errorHttp(409, 'OTRO'))).toBeNull();
  });
});
