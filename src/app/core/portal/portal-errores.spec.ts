import { HttpErrorResponse } from '@angular/common/http';
import { ESPERA_429_S, TEXTO_429, TEXTO_5XX, TEXTO_NO_ENCONTRADO, TEXTO_SIN_RED, TEXTO_VALIDACION, esperaTras429, mensajePortal } from './portal-errores';

const http = (status: number, codigo?: string, headers?: Record<string, string>) => new HttpErrorResponse({ status, error: { codigo, mensaje: 'texto interno del servidor' }, headers: headers ? new Headers(headers) as never : undefined });

describe('portal-errores', () => {
  it('traduce por código y nunca muestra el mensaje crudo del servidor', () => {
    expect(mensajePortal(http(401, 'CREDENCIALES_INVALIDAS'))).toBe('Celular, correo o contraseña incorrectos.');
    expect(mensajePortal(http(409, 'HORARIO_NO_DISPONIBLE'))).toContain('horario ya no está disponible');
    expect(mensajePortal(http(400, 'LO_QUE_SEA'))).not.toContain('texto interno');
  });

  it('red caída, 5xx, 429, 404, 403 y validación', () => {
    expect(mensajePortal(http(0))).toBe(TEXTO_SIN_RED);
    expect(mensajePortal(http(503))).toBe(TEXTO_5XX);
    expect(mensajePortal(http(429))).toBe(TEXTO_429);
    expect(mensajePortal(http(404))).toBe(TEXTO_NO_ENCONTRADO);
    expect(mensajePortal(http(403))).toBe('No tienes acceso a esta sección.');
    expect(mensajePortal(http(422))).toBe(TEXTO_VALIDACION);
  });

  it('`extra` sobrescribe un código concreto', () => {
    expect(mensajePortal(http(401, 'PASSWORD_ACTUAL_INCORRECTA'), { PASSWORD_ACTUAL_INCORRECTA: 'La contraseña no es correcta.' })).toBe('La contraseña no es correcta.');
  });

  it('el 404 es uniforme: el texto no distingue el motivo', () => {
    expect(mensajePortal(http(404, 'PORTAL_DESACTIVADO'))).toBe(mensajePortal(http(404, 'ENLACE_INACTIVO')));
  });

  it('429 sin Retry-After espera 30 s; solo aplica a 429', () => {
    expect(ESPERA_429_S).toBe(30);
    expect(esperaTras429(http(429))).toBe(30);
    expect(esperaTras429(http(401))).toBeNull();
  });

  it('429 con Retry-After usa ese valor', () => {
    expect(esperaTras429(http(429, undefined, { 'Retry-After': '12' }))).toBe(12);
  });
});
