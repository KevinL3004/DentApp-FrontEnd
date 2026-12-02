import { HttpClient } from '@angular/common/http';
import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { resolveApiUrl } from './api-url';

/** Configuración en tiempo de ejecución (public/config.json): mismo build para cualquier entorno. */
@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  private readonly _apiUrl = signal<string | null>(null);
  private readonly _configError = signal(false);

  /** apiUrl validada, o null si falta o no es segura. */
  readonly apiUrl = this._apiUrl.asReadonly();
  readonly configError = this._configError.asReadonly();

  /** Nunca lanza: ante cualquier problema deja `configError` activo para que la UI lo muestre. */
  async load(): Promise<void> {
    try {
      const config = await firstValueFrom(this.http.get<{ apiUrl?: unknown }>('config.json'));
      const apiUrl = resolveApiUrl(config?.apiUrl, this.document.location.hostname);
      this._apiUrl.set(apiUrl);
      this._configError.set(apiUrl === null);
    } catch {
      this._apiUrl.set(null);
      this._configError.set(true);
    }
  }
}
