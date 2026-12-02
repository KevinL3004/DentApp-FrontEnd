import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, throwError, timeout } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

export const HEALTH_TIMEOUT_MS = 8000;

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);

  /** GET {apiUrl}/health. Solo importa el código HTTP; falla por error, por timeout (8 s) o sin apiUrl válida. */
  check(): Observable<void> {
    const apiUrl = this.config.apiUrl();
    if (!apiUrl) return throwError(() => new Error('apiUrl no disponible'));
    return this.http.get(`${apiUrl}/health`, { responseType: 'text' }).pipe(
      timeout(HEALTH_TIMEOUT_MS),
      map(() => undefined),
    );
  }
}
