import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import { ResumenInicio } from './inicio.models';

/**
 * Resumen de la pantalla de inicio del personal (`GET /inicio/resumen`, una sola llamada, `no-store`). Lo que devuelve (nombres de
 * pacientes, montos) vive solo en la memoria de la pantalla: no se guarda en storage ni en la URL. El API decide qué bloques envía
 * según el rol (p. ej. sin `finanzas` para la ASISTENTE).
 */
@Injectable({ providedIn: 'root' })
export class InicioService {
  private readonly api = inject(Api);

  resumen(): Promise<ResumenInicio> {
    return firstValueFrom(this.api.get<ResumenInicio>('/inicio/resumen'));
  }
}
