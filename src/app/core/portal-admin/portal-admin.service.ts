import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import {
  AccesoPortal,
  AprobarSolicitud,
  Avisos,
  ComprobantePendiente,
  ConfiguracionPortal,
  EstadoComprobante,
  EstadoSolicitud,
  GuardarConfiguracionPortal,
  MetodoVerificacion,
  MotivoRechazoComprobante,
  MotivoRevocar,
  PasswordTemporal,
  ResultadoAprobar,
  SolicitudBorrado,
  SolicitudCuenta,
  ValidarComprobante,
} from './portal-admin.models';

const DISPOSITIVO = () => ({ 'X-Dispositivo-Id': obtenerDispositivoId() });

/**
 * Administración del portal de pacientes por el personal (`docs/api/lanzamiento.md` §7). Todas las respuestas son `no-store`; nada de lo
 * que devuelven (nombres, celulares parciales, contraseña temporal) se guarda fuera de la memoria de la pantalla.
 */
@Injectable({ providedIn: 'root' })
export class PortalAdminService {
  private readonly api = inject(Api);

  // ----- Solicitudes de cuenta (lectura: todo el personal; resolver: DOCTOR y ENCARGADA) -----

  solicitudes(estado: EstadoSolicitud = 'PENDIENTE'): Promise<SolicitudCuenta[]> {
    return firstValueFrom(this.api.get<SolicitudCuenta[]>('/admin-portal/solicitudes', { estado }));
  }

  aprobar(id: string, cuerpo: AprobarSolicitud): Promise<ResultadoAprobar> {
    return firstValueFrom(this.api.post<ResultadoAprobar>(`/admin-portal/solicitudes/${id}/aprobar`, cuerpo));
  }

  /** El motivo es interno: el paciente nunca lo ve. */
  denegar(id: string, versionEsperada: number, motivo: string): Promise<void> {
    return firstValueFrom(this.api.post<void>(`/admin-portal/solicitudes/${id}/denegar`, { versionEsperada, motivo }));
  }

  // ----- Accesos de un paciente -----

  accesos(pacienteId: string): Promise<AccesoPortal[]> {
    return firstValueFrom(this.api.get<AccesoPortal[]>(`/admin-portal/pacientes/${pacienteId}/accesos`));
  }

  revocar(enlaceId: string, motivo: MotivoRevocar): Promise<void> {
    return firstValueFrom(this.api.post<void>(`/admin-portal/enlaces/${enlaceId}/revocar`, { motivo }));
  }

  reactivar(enlaceId: string, metodoVerificacion: MetodoVerificacion): Promise<void> {
    return firstValueFrom(this.api.post<void>(`/admin-portal/enlaces/${enlaceId}/reactivar`, { metodoVerificacion }));
  }

  /** La contraseña la genera el servidor (14 caracteres, CSPRNG) y solo llega aquí una vez; quien llama no la guarda. */
  passwordTemporal(cuentaId: string, metodoVerificacion: MetodoVerificacion, corregir: { celular?: string; correo?: string } = {}): Promise<PasswordTemporal> {
    return firstValueFrom(this.api.post<PasswordTemporal>(`/admin-portal/cuentas/${cuentaId}/password-temporal`, { metodoVerificacion, ...corregir }));
  }

  // ----- Solicitudes de borrado de cuenta (DOCTOR y ENCARGADA) -----

  solicitudesBorrado(): Promise<SolicitudBorrado[]> {
    return firstValueFrom(this.api.get<SolicitudBorrado[]>('/admin-portal/solicitudes-borrado'));
  }

  ejecutarBorrado(id: string, cuentaId: string, metodoVerificacion: MetodoVerificacion): Promise<void> {
    return firstValueFrom(this.api.post<void>(`/admin-portal/solicitudes-borrado/${id}/ejecutar`, { cuentaId, metodoVerificacion }));
  }

  descartarBorrado(id: string): Promise<void> {
    return firstValueFrom(this.api.post<void>(`/admin-portal/solicitudes-borrado/${id}/descartar`, {}));
  }

  // ----- Pagos por validar -----

  comprobantes(estado: EstadoComprobante = 'PENDIENTE'): Promise<ComprobantePendiente[]> {
    return firstValueFrom(this.api.get<ComprobantePendiente[]>('/admin-portal/comprobantes', { estado }));
  }

  /** `opId` estable: el mismo `opId` devuelve el resultado original si el servidor ya lo aplicó. */
  validar(id: string, cuerpo: ValidarComprobante): Promise<unknown> {
    return firstValueFrom(this.api.post(`/admin-portal/comprobantes/${id}/validar`, cuerpo, false, DISPOSITIVO()));
  }

  rechazar(id: string, versionEsperada: number, motivo: MotivoRechazoComprobante): Promise<unknown> {
    return firstValueFrom(this.api.post(`/admin-portal/comprobantes/${id}/rechazar`, { versionEsperada, motivo }, false, DISPOSITIVO()));
  }

  // ----- Configuración (DOCTOR y ENCARGADA) -----

  configuracion(): Promise<ConfiguracionPortal> {
    return firstValueFrom(this.api.get<ConfiguracionPortal>('/admin-portal/configuracion'));
  }

  guardarConfiguracion(cuerpo: GuardarConfiguracionPortal): Promise<ConfiguracionPortal> {
    return firstValueFrom(this.api.put<ConfiguracionPortal>('/admin-portal/configuracion', cuerpo));
  }

  // ----- Campana -----

  avisos(): Promise<Avisos> {
    return firstValueFrom(this.api.get<Avisos>('/avisos'));
  }
}
