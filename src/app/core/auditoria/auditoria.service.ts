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

  /** Lista de acciones del servidor; tolera forma de arreglo o `{ acciones | items }`. Falla → null. */
  async acciones(): Promise<string[] | null> {
    try {
      const r = await firstValueFrom(this.api.get<unknown>('/auditoria/acciones'));
      const lista = Array.isArray(r) ? r : ((r as { acciones?: unknown; items?: unknown })?.acciones ?? (r as { items?: unknown })?.items);
      return Array.isArray(lista) ? lista.filter((a): a is string => typeof a === 'string') : null;
    } catch {
      return null;
    }
  }
}
