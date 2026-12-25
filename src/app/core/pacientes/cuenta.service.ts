import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { obtenerDispositivoId } from '../auth/dispositivo';
import { Api } from '../http/api';
import { DatosAbono, EstadoCuenta, ResultadoAbono } from './plan.models';

/** Estado de cuenta, abonos y comprobantes (`docs/api/lanzamiento.md` §5; módulo `pagos` del backend). */
@Injectable({ providedIn: 'root' })
export class CuentaService {
  private readonly api = inject(Api);

  estadoCuenta(pacienteId: string): Promise<EstadoCuenta> {
    return firstValueFrom(this.api.get<EstadoCuenta>(`/pacientes/${pacienteId}/estado-cuenta`));
  }

  /** `opId` e `id` los decide quien llama (se reutilizan si se reintenta el mismo abono). El monto es texto «200.00». */
  abonar(pacienteId: string, opId: string, id: string, datos: DatosAbono): Promise<ResultadoAbono> {
    const cuerpo = { opId, id, monto: datos.monto, pagadoEn: datos.pagadoEn, medio: datos.medio, ...(datos.referencia ? { referencia: datos.referencia } : {}) };
    return firstValueFrom(this.api.post<ResultadoAbono>(`/pacientes/${pacienteId}/abonos`, cuerpo, false, { 'X-Dispositivo-Id': obtenerDispositivoId() }));
  }

  /** Multipart con el campo «archivo» (JPG/PNG ≤ 5 MB). Reemplazar uno existente solo lo puede DOCTOR o ENCARGADA. */
  adjuntarComprobante(pagoId: string, archivo: File): Promise<{ pagoId: string; comprobanteArchivoId: string; version: number }> {
    const cuerpo = new FormData();
    cuerpo.append('archivo', archivo);
    return firstValueFrom(this.api.post(`/pagos/${pagoId}/comprobante`, cuerpo));
  }
}
