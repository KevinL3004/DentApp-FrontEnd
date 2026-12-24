import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { AppConfigService } from '../config/app-config.service';
import { Api } from '../http/api';
import { CambiosPaciente, CitaPaciente, Municipio, Perfil, ResultadoBusqueda, TutorEntrada, Tutor } from './pacientes.models';

/** Pacientes: buscador, perfil, tutores y foto (contrato `docs/api/lanzamiento.md` §3). */
@Injectable({ providedIn: 'root' })
export class PacientesService {
  private readonly api = inject(Api);
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);

  buscar(q: string, limite = 20): Promise<ResultadoBusqueda[]> {
    return firstValueFrom(this.api.get<ResultadoBusqueda[]>('/pacientes', { q, limite }));
  }

  perfil(id: string): Promise<Perfil> {
    return firstValueFrom(this.api.get<Perfil>(`/pacientes/${id}/perfil`));
  }

  /** Comando con `opId` (UUID v4) y `X-Dispositivo-Id`; el mismo `opId` devuelve el resultado original. */
  editar(id: string, versionEsperada: number, cambios: CambiosPaciente, opId: string): Promise<unknown> {
    return firstValueFrom(this.api.patch(`/pacientes/${id}`, { opId, versionEsperada, ...cambios }, { 'X-Dispositivo-Id': obtenerDispositivoId() }));
  }

  /** Reemplaza la lista completa (≤ 3). Sube la versión del paciente. */
  tutores(id: string, versionEsperada: number, tutores: TutorEntrada[]): Promise<{ version: number; tutores: Tutor[] }> {
    return firstValueFrom(this.api.put(`/pacientes/${id}/tutores`, { versionEsperada, tutores }));
  }

  subirFoto(id: string, archivo: File): Promise<{ archivoId: string; version: number }> {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo);
    return firstValueFrom(this.api.post(`/pacientes/${id}/foto`, cuerpo));
  }

  /**
   * Imagen del archivo como `data:` URL (la CSP solo admite `img-src 'self' data:`). Se usa `/contenido`
   * (el API la envía con `Cache-Control: private, no-store`); nada se guarda en disco ni en storage.
   */
  async imagen(archivoId: string): Promise<string> {
    const base = this.config.apiUrl();
    if (!base) throw new Error('API no configurada');
    const blob = await firstValueFrom(this.http.get(`${base}/archivos/${archivoId}/contenido`, { responseType: 'blob' }));
    // Solo imágenes: nunca se convierte en data: URL algo que el API no declare como JPEG/PNG.
    if (blob.type !== 'image/jpeg' && blob.type !== 'image/png') throw new Error('Tipo de imagen no permitido');
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result));
      lector.onerror = () => reject(lector.error);
      lector.readAsDataURL(blob);
    });
  }

  municipios(): Promise<Municipio[]> {
    return firstValueFrom(this.api.get<Municipio[]>('/catalogos/municipios'));
  }

  /** Citas del paciente (ficha de la agenda): solo se usan las del listado. */
  async citas(id: string): Promise<CitaPaciente[]> {
    const r = await firstValueFrom(this.api.get<{ citas: CitaPaciente[] }>(`/pacientes/${id}/ficha`));
    return r.citas;
  }
}
