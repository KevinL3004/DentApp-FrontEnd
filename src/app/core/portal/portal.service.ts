import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, filter, firstValueFrom, map } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';
import { Api } from '../http/api';
import { EstadoCuenta } from '../pacientes/plan.models';
import {
  ClinicaPublica,
  ConfiguracionPortal,
  CuentaPortal,
  DatosApartar,
  DatosComprobante,
  DatosRegistro,
  DiaEspacios,
  DoctorOpcionPortal,
  CitaPortal,
  HistoriaPortal,
  PaginaNotasPortal,
  PerfilPortal,
  PlanPortal,
  ResultadoApartar,
  SesionPortalDispositivo,
  SolicitudAcceso,
} from './portal.models';

export type EventoSubida = { tipo: 'progreso'; porcentaje: number } | { tipo: 'listo' };

/** Llamadas HTTP del portal del paciente. Todas viajan por el interceptor del portal (Bearer del paciente). */
@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly api = inject(Api);
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);

  private ruta(enlaceId: string, sufijo: string): string {
    return `/portal/enlaces/${encodeURIComponent(enlaceId)}${sufijo}`;
  }

  // ---------- Públicas ----------

  clinica(slug: string): Promise<ClinicaPublica> {
    return firstValueFrom(this.api.get<ClinicaPublica>(`/portal/clinicas/${encodeURIComponent(slug)}`));
  }
  /** Siempre 202 con el mismo cuerpo: el cliente no distingue duplicado, cuota ni clínica inexistente. */
  registrar(datos: DatosRegistro): Promise<unknown> {
    return firstValueFrom(this.api.post('/portal/registro', datos));
  }
  solicitarBorrado(clinicaSlug: string, identificador: string): Promise<unknown> {
    return firstValueFrom(this.api.post('/portal/solicitar-borrado', { clinicaSlug, identificador }));
  }

  // ---------- Cuenta ----------

  solicitarAcceso(s: SolicitudAcceso): Promise<unknown> {
    return firstValueFrom(this.api.post('/portal/solicitudes', s));
  }
  actualizarCuenta(passwordActual: string, cambios: { celular?: string; correo?: string }): Promise<CuentaPortal> {
    return firstValueFrom(this.api.patch<CuentaPortal>('/portal/cuenta', { passwordActual, ...cambios }));
  }
  eliminarCuenta(password: string): Promise<void> {
    // DELETE con cuerpo: el cliente mínimo no lo admite, se usa HttpClient directo.
    return firstValueFrom(this.http.delete<void>(this.url('/portal/cuenta'), { body: { password } }));
  }
  sesiones(): Promise<SesionPortalDispositivo[]> {
    return firstValueFrom(this.api.get<SesionPortalDispositivo[]>('/portal/auth/sesiones'));
  }
  cerrarSesionRemota(id: string): Promise<void> {
    return firstValueFrom(this.api.delete<void>(`/portal/auth/sesiones/${encodeURIComponent(id)}`));
  }

  // ---------- Citas ----------

  configuracion(enlaceId: string): Promise<ConfiguracionPortal> {
    return firstValueFrom(this.api.get<ConfiguracionPortal>(this.ruta(enlaceId, '/configuracion')));
  }
  doctores(enlaceId: string): Promise<DoctorOpcionPortal[]> {
    return firstValueFrom(this.api.get<DoctorOpcionPortal[]>(this.ruta(enlaceId, '/doctores')));
  }
  async espacios(enlaceId: string, desde: string, hasta: string, doctorId?: string): Promise<DiaEspacios[]> {
    const r = await firstValueFrom(this.api.get<{ dias: DiaEspacios[] }>(this.ruta(enlaceId, '/espacios'), { desde, hasta, doctorId }));
    return r.dias;
  }
  citas(enlaceId: string): Promise<CitaPortal[]> {
    return firstValueFrom(this.api.get<CitaPortal[]>(this.ruta(enlaceId, '/citas')));
  }
  apartar(enlaceId: string, datos: DatosApartar): Promise<ResultadoApartar> {
    return firstValueFrom(this.api.post<ResultadoApartar>(this.ruta(enlaceId, '/citas'), datos));
  }

  /** Sube el comprobante (JPEG/PNG ≤ 5 MB) como multipart. Cancelar la suscripción aborta la subida; el nombre local no se envía. */
  subirComprobante(enlaceId: string, citaId: string, archivo: Blob, datos: DatosComprobante): Observable<EventoSubida> {
    return defer(() => {
      const form = new FormData();
      form.append('monto', datos.monto);
      form.append('pagadoEn', datos.pagadoEn);
      form.append('medio', datos.medio);
      form.append('referencia', datos.referencia);
      // El archivo va al final y con un nombre fijo: el nombre original puede llevar datos personales.
      form.append('archivo', archivo, archivo.type === 'image/png' ? 'comprobante.png' : 'comprobante.jpg');
      return this.http.post(this.url(this.ruta(enlaceId, `/citas/${encodeURIComponent(citaId)}/comprobantes`)), form, {
        observe: 'events',
        reportProgress: true,
      });
    }).pipe(
      filter((ev) => ev.type === HttpEventType.UploadProgress || ev.type === HttpEventType.Response),
      map((ev): EventoSubida => {
        if (ev.type === HttpEventType.UploadProgress) {
          return { tipo: 'progreso', porcentaje: ev.total ? Math.min(100, Math.round((100 * ev.loaded) / ev.total)) : 0 };
        }
        return { tipo: 'listo' };
      }),
    );
  }

  // ---------- Lecturas ----------

  perfil(enlaceId: string): Promise<PerfilPortal> {
    return firstValueFrom(this.api.get<PerfilPortal>(this.ruta(enlaceId, '/perfil')));
  }
  historia(enlaceId: string): Promise<HistoriaPortal> {
    return firstValueFrom(this.api.get<HistoriaPortal>(this.ruta(enlaceId, '/historia')));
  }
  notas(enlaceId: string, cursor?: string): Promise<PaginaNotasPortal> {
    return firstValueFrom(this.api.get<PaginaNotasPortal>(this.ruta(enlaceId, '/notas'), { cursor }));
  }
  estadoCuenta(enlaceId: string): Promise<EstadoCuenta> {
    return firstValueFrom(this.api.get<EstadoCuenta>(this.ruta(enlaceId, '/estado-cuenta')));
  }
  planes(enlaceId: string): Promise<PlanPortal[]> {
    return firstValueFrom(this.api.get<PlanPortal[]>(this.ruta(enlaceId, '/planes')));
  }

  private url(ruta: string): string {
    const base = this.config.apiUrl();
    if (!base) throw new Error('API no configurada');
    return base + ruta;
  }
}
