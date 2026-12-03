import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';

export interface RegistroAuditoria {
  id: string;
  creadoEn: string;
  usuarioId: string | null;
  usuarioNombre: string | null;
  accion: string;
  cambio: unknown;
  ip: string | null;
  cliente: 'WEB' | 'MOVIL' | null;
}

export interface FiltroAuditoria {
  desde?: string;
  hasta?: string;
  usuarioId?: string;
  accion?: string;
  pagina: number;
  tamano: number;
}

@Injectable({ providedIn: 'root' })
export class AuditoriaService {
  private readonly api = inject(Api);

  listar(f: FiltroAuditoria): Promise<{ items: RegistroAuditoria[]; total: number }> {
    return firstValueFrom(
      this.api.get<{ items: RegistroAuditoria[]; total: number }>('/auditoria', { ...f }),
    );
  }

  /** Lista cerrada de acciones (arreglo plano de textos). Si falla, la pantalla usa su lista fija. */
  async acciones(): Promise<string[] | null> {
    try {
      const r = await firstValueFrom(this.api.get<string[]>('/auditoria/acciones'));
      return Array.isArray(r) ? r.filter((a) => typeof a === 'string') : null;
    } catch {
      return null;
    }
  }
}
