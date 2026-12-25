import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { EntradaCatalogo } from '../agenda/agenda.models';
import { AgendaService } from '../agenda/agenda.service';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { AppConfigService } from '../config/app-config.service';
import { Api } from '../http/api';
import { CambiosLinea, DoctorOpcion, LineaEntrada, MedioAceptacion, Plan } from './plan.models';

/**
 * Plan de tratamiento (contrato `docs/api/lanzamiento.md` §5; DTO reales de la rama `feat/b2-plan`).
 * Todo comando lleva `opId` (UUID v4, lo decide quien llama: ver `Intencion`) y `X-Dispositivo-Id`; las
 * transiciones y las líneas además `versionEsperada`. Cada comando devuelve el `Plan` actualizado.
 */
@Injectable({ providedIn: 'root' })
export class PlanService {
  private readonly api = inject(Api);
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);
  private readonly agenda = inject(AgendaService);
  private readonly cab = () => ({ 'X-Dispositivo-Id': obtenerDispositivoId() });

  private post<T>(ruta: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.post<T>(ruta, cuerpo, false, this.cab()));
  }

  listar(pacienteId: string): Promise<Plan[]> {
    return firstValueFrom(this.api.get<Plan[]>(`/pacientes/${pacienteId}/planes`));
  }

  leer(planId: string): Promise<Plan> {
    return firstValueFrom(this.api.get<Plan>(`/planes/${planId}`));
  }

  /** `id` y `opId` los genera el cliente (UUID v4). */
  crear(pacienteId: string, datos: { opId: string; id: string; doctorTratanteId: string; lineas: LineaEntrada[] }): Promise<Plan> {
    return this.post(`/pacientes/${pacienteId}/planes`, datos);
  }

  agregarLinea(planId: string, opId: string, versionEsperada: number, linea: LineaEntrada): Promise<Plan> {
    return this.post(`/planes/${planId}/lineas`, { opId, versionEsperada, ...linea });
  }

  editarLinea(planId: string, lineaId: string, opId: string, versionEsperada: number, cambios: CambiosLinea): Promise<Plan> {
    return firstValueFrom(this.api.patch<Plan>(`/planes/${planId}/lineas/${lineaId}`, { opId, versionEsperada, ...cambios }, this.cab()));
  }

  quitarLinea(planId: string, lineaId: string, opId: string, versionEsperada: number, motivo: string): Promise<Plan> {
    return this.post(`/planes/${planId}/lineas/${lineaId}/quitar`, { opId, versionEsperada, motivo });
  }

  aceptar(planId: string, opId: string, versionEsperada: number, medio: MedioAceptacion): Promise<Plan> {
    return this.post(`/planes/${planId}/aceptar`, { opId, versionEsperada, medio });
  }

  rechazar(planId: string, opId: string, versionEsperada: number, motivoId: string, motivoTexto?: string): Promise<Plan> {
    return this.post(`/planes/${planId}/rechazar`, { opId, versionEsperada, motivoId, ...(motivoTexto ? { motivoTexto } : {}) });
  }

  reactivar(planId: string, opId: string, versionEsperada: number): Promise<Plan> {
    return this.post(`/planes/${planId}/reactivar`, { opId, versionEsperada });
  }

  /** `realizadaEn` = «YYYY-MM-DD» (no futura). Genera el cargo `TRATAMIENTO`. */
  realizar(planId: string, lineaId: string, opId: string, versionEsperada: number, realizadaEn: string, realizadaPorId?: string): Promise<Plan> {
    return this.post(`/planes/${planId}/lineas/${lineaId}/realizar`, { opId, versionEsperada, realizadaEn, ...(realizadaPorId ? { realizadaPorId } : {}) });
  }

  corregir(planId: string, lineaId: string, opId: string, versionEsperada: number, cambios: { motivo: string; realizadaEn?: string; montoCobrar?: string }): Promise<Plan> {
    return this.post(`/planes/${planId}/lineas/${lineaId}/corregir`, { opId, versionEsperada, ...cambios });
  }

  /**
   * PDF del plan como blob (el API lo genera al vuelo, `no-store`). Solo se acepta lo que el API declara como
   * `application/pdf`; cualquier otro tipo se rechaza antes de ofrecerlo para descargar. Nada se guarda en disco ni storage.
   */
  async pdf(planId: string): Promise<Blob> {
    const base = this.config.apiUrl();
    if (!base) throw new Error('API no configurada');
    const blob = await firstValueFrom(this.http.get(`${base}/planes/${planId}/pdf`, { responseType: 'blob' }));
    if (blob.type !== 'application/pdf') throw new Error('Tipo de archivo no permitido');
    return blob;
  }

  /** Motivos de rechazo (catálogo `MOTIVO_RECHAZO_PLAN`; el API solo lo entrega a DOCTOR y ENCARGADA). */
  motivosRechazo(): Promise<EntradaCatalogo[]> {
    return firstValueFrom(this.api.get<EntradaCatalogo[]>('/agenda/catalogos/MOTIVO_RECHAZO_PLAN')).then((l) => l.filter((m) => m.activo));
  }

  /** Doctores activos (de la configuración de la agenda; solo DOCTOR y ENCARGADA la pueden leer). */
  async doctores(): Promise<DoctorOpcion[]> {
    const c = await this.agenda.configuracion();
    return c.doctores.filter((d) => d.activo).map((d) => ({ id: d.id, nombre: d.nombre }));
  }
}
