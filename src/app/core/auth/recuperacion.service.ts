import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Api } from '../http/api';

/**
 * «Olvidé mi contraseña» del personal (endpoints públicos, sin Bearer). El token del enlace solo pasa por aquí: nunca se guarda
 * en storage, consola ni URL.
 */
@Injectable({ providedIn: 'root' })
export class RecuperacionService {
  private readonly api = inject(Api);

  /** `POST /auth/password/olvido`: responde siempre 202 con el mismo cuerpo, exista o no la cuenta. */
  solicitar(correo: string): Promise<void> {
    return firstValueFrom(this.api.post<unknown>('/auth/password/olvido', { correo })).then(() => undefined);
  }

  /** `POST /auth/password/restablecer` (204). 400 `ENLACE_INVALIDO` si el enlace venció o ya se usó. */
  restablecer(token: string, nuevaPassword: string): Promise<void> {
    return firstValueFrom(this.api.post<void>('/auth/password/restablecer', { token, nuevaPassword }));
  }
}
