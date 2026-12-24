import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';
import { GuardarHistoria, Historia, VersionHistoria, VersionHistoriaResumen } from './pacientes.models';

/** Historia clínica (contrato §4). `leer` devuelve `null` si aún no existe. Solo el DOCTOR escribe y ve versiones. */
@Injectable({ providedIn: 'root' })
export class HistoriaService {
  private readonly api = inject(Api);

  leer(pacienteId: string): Promise<Historia | null> {
    return firstValueFrom(this.api.get<Historia | null>(`/pacientes/${pacienteId}/historia`));
  }

  guardar(pacienteId: string, cuerpo: GuardarHistoria): Promise<{ version: number }> {
    return firstValueFrom(this.api.put(`/pacientes/${pacienteId}/historia`, cuerpo));
  }

  versiones(pacienteId: string): Promise<VersionHistoriaResumen[]> {
    return firstValueFrom(this.api.get<VersionHistoriaResumen[]>(`/pacientes/${pacienteId}/historia/versiones`));
  }

  version(pacienteId: string, numero: number): Promise<VersionHistoria> {
    return firstValueFrom(this.api.get<VersionHistoria>(`/pacientes/${pacienteId}/historia/versiones/${numero}`));
  }
}
