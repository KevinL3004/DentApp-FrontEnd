import { HttpErrorResponse } from '@angular/common/http';
import { leerError, mensajeError, TIEMPO_AGOTADO } from './api-error';

const http = (status: number, error?: unknown, statusText = '') => new HttpErrorResponse({ status, error, statusText });

describe('api-error', () => {
  it('extrae estado y código; sin respuesta es error de red', () => {
    expect(leerError(http(401, { codigo: 'SESION_INVALIDA' }))).toMatchObject({ status: 401, codigo: 'SESION_INVALIDA', red: false });
    expect(leerError(http(0))).toMatchObject({ red: true, tiempoAgotado: false });
    expect(leerError(http(0, null, TIEMPO_AGOTADO)).tiempoAgotado).toBe(true);
    expect(leerError(new Error('x')).red).toBe(true);
  });

  it('traduce con el catálogo y nunca muestra el mensaje crudo del servidor', () => {
    expect(mensajeError(http(0))).toContain('No hay conexión con el servidor');
    expect(mensajeError(http(429))).toBe('Demasiados intentos. Espera un minuto e inténtalo de nuevo.');
    expect(mensajeError(http(503))).toContain('de nuestro lado');
    expect(mensajeError(http(403, { codigo: 'ACCESO_DENEGADO', mensaje: 'secreto interno' }))).toBe('No tienes permiso para esta acción.');
    expect(mensajeError(http(409, { codigo: 'ULTIMO_GESTOR', mensaje: 'x' }))).toBe('Debe quedar al menos un doctor activo en la clínica.');
    expect(mensajeError(http(409, { codigo: 'CORREO_REGISTRADO' }))).toBe('Ese correo ya está registrado. Usa otro correo.');
    expect(mensajeError(http(400, { mensaje: 'detalle técnico' }))).toBe('Revisa los datos e inténtalo de nuevo.');
    expect(mensajeError(http(418, { codigo: 'RARO', mensaje: 'detalle técnico' }))).not.toContain('técnico');
  });
});
