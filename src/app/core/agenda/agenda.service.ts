import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import { Bloqueo, CitaAfectada, ConfiguracionAgenda, DatosBloqueo, DiaHorario, ResultadoHorario, TipoCatalogo } from './agenda.models';

const nuevoOpId = (): string => crypto.randomUUID();

/**
 * Comandos y consultas de la configuración de la agenda (diseño técnico §2.1).
 * Todo comando lleva `opId` (UUID v4 nuevo) en el cuerpo —en el DELETE, en la query— y la cabecera
 * `X-Dispositivo-Id`. Las escrituras de entidades existentes llevan `versionEsperada`.
 */
@Injectable({ providedIn: 'root' })
export class AgendaService {
  private readonly api = inject(Api);
  private readonly cabeceras = () => ({ 'X-Dispositivo-Id': obtenerDispositivoId() });

  private post<T>(ruta: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.post<T>(ruta, { opId: nuevoOpId(), ...cuerpo }, false, this.cabeceras()));
  }
  private put<T>(ruta: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.put<T>(ruta, { opId: nuevoOpId(), ...cuerpo }, this.cabeceras()));
  }
  private patch<T>(ruta: string, cuerpo: object): Promise<T> {
    return firstValueFrom(this.api.patch<T>(ruta, { opId: nuevoOpId(), ...cuerpo }, this.cabeceras()));
  }
  private delete<T>(ruta: string, versionEsperada: number): Promise<T> {
    return firstValueFrom(this.api.delete<T>(ruta, { versionEsperada, opId: nuevoOpId() }, this.cabeceras()));
  }

  configuracion(): Promise<ConfiguracionAgenda> {
    return firstValueFrom(this.api.get<ConfiguracionAgenda>('/agenda/configuracion'));
  }

  // ---------- Horarios ----------
  guardarHorarioClinica(dias: DiaHorario[], versionEsperada: number): Promise<ResultadoHorario> {
    return this.put('/agenda/horarios/clinica', { dias, versionEsperada });
  }
  /** Sin `versionEsperada` crea el horario propio del doctor. */
  guardarHorarioDoctor(doctorId: string, dias: DiaHorario[], versionEsperada?: number): Promise<ResultadoHorario> {
    return this.put(`/agenda/horarios/doctores/${doctorId}`, versionEsperada === undefined ? { dias } : { dias, versionEsperada });
  }
  quitarHorarioDoctor(doctorId: string, versionEsperada: number): Promise<ResultadoHorario> {
    return this.delete(`/agenda/horarios/doctores/${doctorId}`, versionEsperada);
  }

  // ---------- Bloqueos ----------
  listarBloqueos(desde: string, hasta: string, doctorId?: string): Promise<Bloqueo[]> {
    return firstValueFrom(this.api.get<Bloqueo[]>('/agenda/bloqueos', { desde, hasta, doctorId }));
  }
  /** El id lo genera el cliente (UUID v4). */
  crearBloqueo(datos: DatosBloqueo): Promise<unknown> {
    const { doctorId, motivoTexto, ...resto } = datos;
    return this.post('/agenda/bloqueos', { id: crypto.randomUUID(), ...resto, ...(doctorId ? { doctorId } : {}), ...(motivoTexto ? { motivoTexto } : {}) });
  }
  editarBloqueo(id: string, datos: DatosBloqueo, versionEsperada: number): Promise<unknown> {
    return this.patch(`/agenda/bloqueos/${id}`, { ...datos, versionEsperada });
  }
  eliminarBloqueo(id: string, versionEsperada: number): Promise<unknown> {
    return this.delete(`/agenda/bloqueos/${id}`, versionEsperada);
  }
  revalidarBloqueo(id: string): Promise<unknown> {
    return this.post(`/agenda/bloqueos/${id}/revalidar`, {});
  }

  // ---------- Sillones ----------
  crearSillon(nombre: string): Promise<unknown> {
    return this.post('/agenda/sillones', { nombre });
  }
  renombrarSillon(id: string, nombre: string, versionEsperada: number): Promise<unknown> {
    return this.patch(`/agenda/sillones/${id}`, { nombre, versionEsperada });
  }
  /** Al desactivar responde `citasFuturasAfectadas` (en la raíz de la respuesta). */
  async cambiarEstadoSillon(id: string, activo: boolean, versionEsperada: number): Promise<CitaAfectada[]> {
    const r = await this.patch<{ citasFuturasAfectadas?: CitaAfectada[] } | null>(`/agenda/sillones/${id}`, { activo, versionEsperada });
    return r?.citasFuturasAfectadas ?? [];
  }

  // ---------- Montos (versión de la clínica) ----------
  guardarMontos(montoAnticipo: string, montoCancelacion: string, versionEsperada: number): Promise<unknown> {
    return this.put('/agenda/montos', { montoAnticipo, montoCancelacion, versionEsperada });
  }

  // ---------- Catálogos ----------
  crearEntrada(tipo: TipoCatalogo, nombre: string): Promise<unknown> {
    return this.post(`/agenda/catalogos/${tipo}`, { nombre });
  }
  editarEntrada(id: string, cambios: { nombre?: string; activo?: boolean }, versionEsperada: number): Promise<unknown> {
    return this.patch(`/agenda/catalogos/entradas/${id}`, { ...cambios, versionEsperada });
  }
  /** Todas las entradas del catálogo (activas e inactivas), en el orden nuevo. */
  ordenarCatalogo(tipo: TipoCatalogo, orden: { id: string; versionEsperada: number }[]): Promise<unknown> {
    return this.put(`/agenda/catalogos/${tipo}/orden`, { orden });
  }
}
