import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import { Bloqueo, CitaAfectada, ConfiguracionAgenda, DatosBloqueo, DiaHorario, ResultadoHorario, TipoCatalogo } from './agenda.models';

/**
 * Comandos y consultas de la configuración de la agenda (diseño técnico §2.1).
 * Todo comando lleva `opId` (UUID v4) en el cuerpo —en el DELETE, en la query— y la cabecera
 * `X-Dispositivo-Id`. El `opId` lo decide quien llama (ver `Intencion`): se reutiliza al reintentar. Las escrituras de entidades existentes llevan `versionEsperada`.
 */
@Injectable({ providedIn: 'root' })
export class AgendaService {
  private readonly api = inject(Api);
  private readonly cabeceras = () => ({ 'X-Dispositivo-Id': obtenerDispositivoId() });

  private post<T>(ruta: string, opId: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.post<T>(ruta, { opId, ...cuerpo }, false, this.cabeceras()));
  }
  private put<T>(ruta: string, opId: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.put<T>(ruta, { opId, ...cuerpo }, this.cabeceras()));
  }
  private patch<T>(ruta: string, opId: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.patch<T>(ruta, { opId, ...cuerpo }, this.cabeceras()));
  }
  private delete<T>(ruta: string, opId: string, versionEsperada: number): Promise<T> {
    return firstValueFrom(this.api.delete<T>(ruta, { versionEsperada, opId }, this.cabeceras()));
  }

  configuracion(): Promise<ConfiguracionAgenda> {
    return firstValueFrom(this.api.get<ConfiguracionAgenda>('/agenda/configuracion'));
  }

  // ---------- Horarios ----------
  guardarHorarioClinica(dias: DiaHorario[], versionEsperada: number, opId: string): Promise<ResultadoHorario> {
    return this.put('/agenda/horarios/clinica', opId, { dias, versionEsperada });
  }
  /** Sin `versionEsperada` crea el horario propio del doctor. */
  guardarHorarioDoctor(doctorId: string, dias: DiaHorario[], versionEsperada: number | undefined, opId: string): Promise<ResultadoHorario> {
    return this.put(`/agenda/horarios/doctores/${doctorId}`, opId, versionEsperada === undefined ? { dias } : { dias, versionEsperada });
  }
  quitarHorarioDoctor(doctorId: string, versionEsperada: number, opId: string): Promise<ResultadoHorario> {
    return this.delete(`/agenda/horarios/doctores/${doctorId}`, opId, versionEsperada);
  }

  // ---------- Bloqueos ----------
  listarBloqueos(desde: string, hasta: string, doctorId?: string): Promise<Bloqueo[]> {
    return firstValueFrom(this.api.get<Bloqueo[]>('/agenda/bloqueos', { desde, hasta, doctorId }));
  }
  /** El `id` lo genera el cliente (UUID v4) y se conserva en los reintentos. */
  crearBloqueo(datos: DatosBloqueo, opId: string, id: string): Promise<unknown> {
    const { doctorId, motivoTexto, ...resto } = datos;
    return this.post('/agenda/bloqueos', opId, { id, ...resto, ...(doctorId ? { doctorId } : {}), ...(motivoTexto ? { motivoTexto } : {}) });
  }
  editarBloqueo(id: string, datos: DatosBloqueo, versionEsperada: number, opId: string): Promise<unknown> {
    return this.patch(`/agenda/bloqueos/${id}`, opId, { ...datos, versionEsperada });
  }
  eliminarBloqueo(id: string, versionEsperada: number, opId: string): Promise<unknown> {
    return this.delete(`/agenda/bloqueos/${id}`, opId, versionEsperada);
  }
  revalidarBloqueo(id: string, opId: string): Promise<unknown> {
    return this.post(`/agenda/bloqueos/${id}/revalidar`, opId, {});
  }

  // ---------- Sillones ----------
  crearSillon(nombre: string, opId: string): Promise<unknown> {
    return this.post('/agenda/sillones', opId, { nombre });
  }
  renombrarSillon(id: string, nombre: string, versionEsperada: number, opId: string): Promise<unknown> {
    return this.patch(`/agenda/sillones/${id}`, opId, { nombre, versionEsperada });
  }
  /** Al desactivar responde `citasFuturasAfectadas` (en la raíz de la respuesta). */
  async cambiarEstadoSillon(id: string, activo: boolean, versionEsperada: number, opId: string): Promise<CitaAfectada[]> {
    const r = await this.patch<{ citasFuturasAfectadas?: CitaAfectada[] } | null>(`/agenda/sillones/${id}`, opId, { activo, versionEsperada });
    return r?.citasFuturasAfectadas ?? [];
  }

  // ---------- Montos (versión de la clínica) ----------
  guardarMontos(montoAnticipo: string, montoCancelacion: string, versionEsperada: number, opId: string): Promise<unknown> {
    return this.put('/agenda/montos', opId, { montoAnticipo, montoCancelacion, versionEsperada });
  }

  // ---------- Catálogos ----------
  crearEntrada(tipo: TipoCatalogo, nombre: string, opId: string): Promise<unknown> {
    return this.post(`/agenda/catalogos/${tipo}`, opId, { nombre });
  }
  editarEntrada(id: string, cambios: { nombre?: string; activo?: boolean }, versionEsperada: number, opId: string): Promise<unknown> {
    return this.patch(`/agenda/catalogos/entradas/${id}`, opId, { ...cambios, versionEsperada });
  }
  /** Todas las entradas del catálogo (activas e inactivas), en el orden nuevo. */
  ordenarCatalogo(tipo: TipoCatalogo, orden: { id: string; versionEsperada: number }[], opId: string): Promise<unknown> {
    return this.put(`/agenda/catalogos/${tipo}/orden`, opId, { orden });
  }
}
