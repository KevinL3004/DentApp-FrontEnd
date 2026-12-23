import { Injectable } from '@angular/core';

/** Navegación completa fuera de la app (p. ej. a Google para dar un permiso). Existe para poder sustituirla en pruebas. */
@Injectable({ providedIn: 'root' })
export class Navegador {
  ir(url: string): void {
    window.location.assign(url);
  }
}
