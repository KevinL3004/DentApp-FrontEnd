import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../app/core/auth/auth.service';
import { Rol } from '../app/core/auth/auth.models';
import { ExpedienteStore } from '../app/core/pacientes/expediente.store';
import { Perfil } from '../app/core/pacientes/pacientes.models';

export const PACIENTE_ID = '0b8f3c52-1c5e-4c1d-8a3e-5d9a7f2b6c44';

export const perfilBase = (extra: Partial<Perfil['paciente']> = {}, tutores: Perfil['tutores'] = []): Perfil => ({
  paciente: {
    id: PACIENTE_ID, nombres: 'Ana', apellidos: 'Pérez', telefono: '+50255551234', fechaNacimiento: '1990-05-01', version: 4,
    dpi: '2345678900101', correo: 'ana@correo.test', ocupacion: 'Maestra', estadoCivil: 'CASADO', municipioCodigo: null, fotoArchivoId: null,
    edad: 36, esMenor: false, faltaFechaNacimiento: false, ...extra,
  },
  tutores,
  alertas: [],
  resumen: { saldo: '0.00', planesActivos: 0 },
});

/** Sesión falsa con el rol pedido (el servicio de auth real exige red). */
export const authCon = (rol: Rol, id = 'u1') => ({ provide: AuthService, useValue: { usuario: signal({ id, nombre: 'Yo', correo: 'yo@test', rol, clinicaId: 'c1', debeCambiarPassword: false }) } });

export const storeCon = (perfil: Perfil | null) => {
  const s = {
    id: signal(PACIENTE_ID), perfil: signal(perfil), estado: signal('listo'), error: signal(''),
    recargar: vi.fn().mockResolvedValue(true), abrir: vi.fn(), reintentar: vi.fn(), limpiar: vi.fn(),
  };
  return { fake: s, proveedor: { provide: ExpedienteStore, useValue: s } };
};

export const errorHttp = (status: number, codigo?: string, detalle?: unknown) => new HttpErrorResponse({ status, error: { codigo, detalle } });
