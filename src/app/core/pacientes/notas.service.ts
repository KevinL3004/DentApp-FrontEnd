import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import { DatosNota, Nota, PaginaNotas } from './pacientes.models';

/** Notas de evolución y adendas (contrato §4). Los ids de entidades nuevas los genera quien llama (UUID v4). */
@Injectable({ providedIn: 'root' })
export class NotasService {
  private readonly api = inject(Api);

  listar(pacienteId: string, filtros: { pieza?: number; doctorId?: string; cursor?: string | null } = {}): Promise<PaginaNotas> {
    return firstValueFrom(this.api.get<PaginaNotas>(`/pacientes/${pacienteId}/notas`, { pieza: filtros.pieza, doctorId: filtros.doctorId, cursor: filtros.cursor }));
  }

  crear(pacienteId: string, id: string, datos: DatosNota): Promise<Nota> {
    return firstValueFrom(this.api.post(`/pacientes/${pacienteId}/notas`, { id, ...datos }));
  }

  /** El texto y las piezas solo se editan ≤ 24 h; la visibilidad (EQUIPO/SOLO_DOCTORES) siempre salvo COMPARTIDA. */
  editar(id: string, versionEsperada: number, cambios: { comentario?: string; piezas?: number[]; visibilidad?: 'EQUIPO' | 'SOLO_DOCTORES' }): Promise<Nota> {
    return firstValueFrom(this.api.patch(`/notas/${id}`, { versionEsperada, ...cambios }));
  }

  /** `confirmado: true` solo se envía desde el diálogo explícito. */
  compartir(id: string, versionEsperada: number): Promise<Nota> {
    return firstValueFrom(this.api.post(`/notas/${id}/compartir`, { versionEsperada, confirmado: true }));
  }

  dejarDeCompartir(id: string, versionEsperada: number): Promise<Nota> {
    return firstValueFrom(this.api.post(`/notas/${id}/dejar-de-compartir`, { versionEsperada, confirmado: true }));
  }

  crearAdenda(notaId: string, id: string, texto: string, visibilidad: 'EQUIPO' | 'SOLO_DOCTORES'): Promise<unknown> {
    return firstValueFrom(this.api.post(`/notas/${notaId}/adendas`, { id, texto, visibilidad }));
  }

  compartirAdenda(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`/adendas/${id}/compartir`, { confirmado: true }));
  }

  dejarDeCompartirAdenda(id: string): Promise<unknown> {
    return firstValueFrom(this.api.post(`/adendas/${id}/dejar-de-compartir`, { confirmado: true }));
  }
}
