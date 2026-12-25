import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import { Tratamiento } from './plan.models';

/** Catálogo de tratamientos (`GET/POST /tratamientos`, `PATCH /tratamientos/:id`). Nunca se borra: se desactiva. */
@Injectable({ providedIn: 'root' })
export class TratamientosService {
  private readonly api = inject(Api);
  private readonly cab = () => ({ 'X-Dispositivo-Id': obtenerDispositivoId() });

  listar(filtros: { q?: string; activo?: boolean } = {}): Promise<Tratamiento[]> {
    return firstValueFrom(this.api.get<Tratamiento[]>('/tratamientos', { q: filtros.q, activo: filtros.activo }));
  }

  /** `precioSugerido` es texto con 2 decimales («350.00»). */
  crear(datos: { nombre: string; precioSugerido: string; activo: boolean }): Promise<Tratamiento> {
    return firstValueFrom(this.api.post<Tratamiento>('/tratamientos', datos, false, this.cab()));
  }

  editar(id: string, versionEsperada: number, cambios: { nombre?: string; precioSugerido?: string; activo?: boolean }): Promise<Tratamiento> {
    return firstValueFrom(this.api.patch<Tratamiento>(`/tratamientos/${id}`, { versionEsperada, ...cambios }, this.cab()));
  }
}
