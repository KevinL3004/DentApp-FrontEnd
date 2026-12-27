import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PRIVACIDAD_VERSION, TERMINOS_VERSION } from '../../core/portal/portal.constantes';
import { State } from '../../shared/state/state';
import { BloqueLegal, parsearTextoLegal } from './texto-legal';

export type DocumentoLegal = 'privacidad' | 'terminos';

/**
 * `version` DEBE coincidir con `PORTAL_PRIVACIDAD_VERSION` / `PORTAL_TERMINOS_VERSION` del backend y con los
 * `--dart-define=PORTAL_*_VERSION` del móvil (ver CLAUDE.md, «Textos legales»). Se leen de `portal.constantes.ts`: es el único sitio de la web.
 */
const DOCUMENTOS: Record<DocumentoLegal, { titulo: string; version: string; otro: DocumentoLegal; textoOtro: string }> = {
  privacidad: { titulo: 'Aviso de privacidad', version: PRIVACIDAD_VERSION, otro: 'terminos', textoOtro: 'Términos de uso' },
  terminos: { titulo: 'Términos de uso', version: TERMINOS_VERSION, otro: 'privacidad', textoOtro: 'Aviso de privacidad' },
};

/**
 * Página pública (sin sesión) con el texto legal. El texto vive en `public/legal/<documento>.md` y se muestra como texto
 * plano (interpolación, sin `innerHTML`). Si el archivo falta (el servidor devolvería `index.html`) o está vacío, es un error.
 */
@Component({
  selector: 'dentapp-pagina-legal',
  imports: [MatButtonModule, RouterLink, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 760px; margin-inline: auto; line-height: 1.6; font-size: 1.0625rem; }
    .version { color: var(--dentapp-ink-muted); margin: 0 0 var(--dentapp-space-6); }
    h2 { font-size: 1.375rem; line-height: 1.75rem; font-weight: 500; margin: var(--dentapp-space-6) 0 var(--dentapp-space-2); }
    h3 { font-size: 1.1875rem; font-weight: 500; margin: var(--dentapp-space-4) 0 var(--dentapp-space-2); }
    h4 { font-size: 1.0625rem; font-weight: 500; margin: var(--dentapp-space-4) 0 var(--dentapp-space-2); }
    p, ul { margin: 0 0 var(--dentapp-space-4); overflow-wrap: anywhere; }
    li { margin-block-end: var(--dentapp-space-1); }
    a { color: var(--dentapp-primary); }
    a:focus-visible { outline: 3px solid var(--dentapp-primary); outline-offset: 2px; }
    .otro { margin-block-start: var(--dentapp-space-8); padding-block-start: var(--dentapp-space-4); border-block-start: 1px solid var(--dentapp-divider); }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">{{ doc ? doc.titulo : 'Documento no disponible' }}</h1>
    @if (doc) { <p class="version">Versión {{ doc.version }}</p> }
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" message="No pudimos cargar este documento. Revisa tu conexión e inténtalo de nuevo.">
          @if (doc) { <button mat-stroked-button type="button" (click)="cargar()">Reintentar</button> }
        </dentapp-state>
      }
      @default {
        <div>
          @for (b of bloques(); track $index) {
            @switch (b.tipo) {
              @case ('h') {
                @switch (b.nivel) {
                  @case (2) { <h2>{{ b.texto }}</h2> }
                  @case (3) { <h3>{{ b.texto }}</h3> }
                  @default { <h4>{{ b.texto }}</h4> }
                }
              }
              @case ('ul') { <ul>@for (i of b.items; track $index) { <li>{{ i }}</li> }</ul> }
              @default { <p>{{ b.texto }}</p> }
            }
          }
        </div>
      }
    }
    @if (doc) {
      <p class="otro">
        Ver también:
        <a [routerLink]="['/legal', doc.otro]" target="_blank" rel="noopener noreferrer">{{ doc.textoOtro }}<span class="sr-only"> (se abre en una pestaña nueva)</span></a> ·
        <a routerLink="/legal/eliminar-cuenta" target="_blank" rel="noopener noreferrer">Eliminar mi cuenta<span class="sr-only"> (se abre en una pestaña nueva)</span></a>
      </p>
    }
  `,
})
export class PaginaLegal {
  private readonly http = inject(HttpClient);
  /** `null` si la ruta trae un `data.documento` desconocido: se muestra el error, nunca otro documento (fail secure). */
  private readonly clave: DocumentoLegal | null = this.leerClave(inject(ActivatedRoute).snapshot.data['documento']);
  protected readonly doc = this.clave ? DOCUMENTOS[this.clave] : null;
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>(this.clave ? 'cargando' : 'error');
  protected readonly bloques = signal<BloqueLegal[]>([]);
  private pedido = 0;

  constructor() {
    void this.cargar();
  }

  private leerClave(v: unknown): DocumentoLegal | null {
    return v === 'privacidad' || v === 'terminos' ? v : null;
  }

  protected async cargar(): Promise<void> {
    if (!this.clave) return;
    const mio = ++this.pedido;
    this.estado.set('cargando');
    try {
      const md = await firstValueFrom(this.http.get(`/legal/${this.clave}.md`, { responseType: 'text' }));
      if (mio !== this.pedido) return;
      const bloques = parsearTextoLegal(md);
      // Sin el archivo, el servidor devuelve index.html (fallback de la SPA): no se muestra como si fuera el texto legal.
      if (!bloques.length || /^\s*<(!doctype|html)\b/i.test(md)) throw new Error('documento no válido');
      this.bloques.set(bloques);
      this.estado.set('listo');
    } catch {
      if (mio === this.pedido) this.estado.set('error');
    }
  }
}
