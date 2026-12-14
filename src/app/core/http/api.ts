import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer } from 'rxjs';
import { AppConfigService } from '../config/app-config.service';

type Parametros = Record<string, string | number | boolean | undefined | null>;
type Cabeceras = Record<string, string>;

/**
 * Cliente mínimo de la API de DentApp (prefijo validado en AppConfigService).
 * `credenciales` envía/recibe la cookie del refresh token: solo lo usan los endpoints de
 * /auth que entregan o consumen la cookie (activación y verificación MFA, refresh, logout).
 */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly config = inject(AppConfigService);

  private url(ruta: string): string {
    const base = this.config.apiUrl();
    if (!base) throw new Error('API no configurada');
    return base + ruta;
  }

  get<T>(ruta: string, parametros?: Parametros): Observable<T> {
    return defer(() => this.http.get<T>(this.url(ruta), { params: this.params(parametros) }));
  }

  private params(parametros?: Parametros): HttpParams {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(parametros ?? {})) {
      if (v !== undefined && v !== null && v !== '') params = params.set(k, String(v));
    }
    return params;
  }

  post<T>(ruta: string, cuerpo: unknown = {}, credenciales = false, cabeceras?: Cabeceras): Observable<T> {
    return defer(() => this.http.post<T>(this.url(ruta), cuerpo, { withCredentials: credenciales, headers: cabeceras }));
  }

  put<T>(ruta: string, cuerpo: unknown, cabeceras?: Cabeceras): Observable<T> {
    return defer(() => this.http.put<T>(this.url(ruta), cuerpo, { headers: cabeceras }));
  }

  patch<T>(ruta: string, cuerpo: unknown, cabeceras?: Cabeceras): Observable<T> {
    return defer(() => this.http.patch<T>(this.url(ruta), cuerpo, { headers: cabeceras }));
  }

  delete<T>(ruta: string, parametros?: Parametros, cabeceras?: Cabeceras): Observable<T> {
    return defer(() => this.http.delete<T>(this.url(ruta), { params: this.params(parametros), headers: cabeceras }));
  }
}
