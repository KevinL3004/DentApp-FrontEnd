import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { esConflicto, mensajeErrorExpediente, motivoNotaNoEditable, pacienteDuplicado } from './errores-expediente';

const err = (status: number, codigo?: string, detalle?: unknown) => new HttpErrorResponse({ status, error: { codigo, detalle }, headers: new HttpHeaders() });

describe('errores del expediente', () => {
  it('409 de versión se reconoce y usa el texto de la especificación', () => {
    const e = err(409, 'VERSION_DESACTUALIZADA');
    expect(esConflicto(e)).toBe(true);
    expect(mensajeErrorExpediente(e)).toContain('Recarga para ver los cambios');
  });
  it('403 usa el mensaje del rol, o el de la acción', () => {
    expect(mensajeErrorExpediente(err(403, 'ACCESO_DENEGADO'))).toBe('Tu rol no permite esta acción.');
    expect(mensajeErrorExpediente(err(403), { acceso: 'Solo el doctor puede editar la historia.' })).toBe('Solo el doctor puede editar la historia.');
  });
  it('404, 429, 5xx y red', () => {
    expect(mensajeErrorExpediente(err(404))).toContain('No encontramos este paciente');
    expect(mensajeErrorExpediente(err(429))).toBe('Demasiados intentos. Espera un momento.');
    expect(mensajeErrorExpediente(err(500))).toBe('No se pudo cargar. Intenta de nuevo.');
    expect(mensajeErrorExpediente(err(0))).toBe('No se pudo cargar. Intenta de nuevo.');
  });
  it('nunca muestra el mensaje crudo del servidor', () => {
    const e = new HttpErrorResponse({ status: 422, error: { codigo: 'OTRO', mensaje: 'dato del paciente Juan' } });
    expect(mensajeErrorExpediente(e)).toBe('Revisa los campos marcados.');
  });
  it('422 por código conocido', () => {
    expect(mensajeErrorExpediente(err(422, 'PIEZA_INVALIDA'))).toContain('FDI');
    expect(mensajeErrorExpediente(err(422, 'TUTOR_REQUERIDO'))).toContain('tutor');
  });
  it('413 y 503 de archivos', () => {
    expect(mensajeErrorExpediente(err(413, 'ARCHIVO_MUY_GRANDE'))).toBe('La imagen supera 5 MB.');
    expect(mensajeErrorExpediente(err(503, 'ARCHIVO_NO_DISPONIBLE'))).toContain('no está disponible');
  });
  it('DPI duplicado expone solo id y nombre', () => {
    const e = err(409, 'DPI_DUPLICADO', { paciente: { id: 'p1', nombres: 'Ana', apellidos: 'Pérez' } });
    expect(pacienteDuplicado(e)).toEqual({ id: 'p1', nombre: 'Ana Pérez' });
    expect(pacienteDuplicado(err(409, 'DPI_DUPLICADO'))).toBeNull();
  });
  it('nota no editable: plazo o compartida', () => {
    expect(motivoNotaNoEditable(err(409, 'NOTA_NO_EDITABLE', { motivo: 'COMPARTIDA' }))).toBe('COMPARTIDA');
    expect(mensajeErrorExpediente(err(409, 'NOTA_NO_EDITABLE'))).toBe('Ya pasaron 24 horas. Agrega una adenda.');
    expect(mensajeErrorExpediente(err(409, 'NOTA_NO_EDITABLE', { motivo: 'COMPARTIDA' }))).toContain('Deja de compartir');
  });
});
