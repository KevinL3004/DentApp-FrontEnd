import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AvisosService } from '../../core/portal-admin/avisos.service';
import { Icon } from '../../shared/state/icon';

/**
 * A6. Campana de avisos del personal (`dentapp-campana`). Sondea `GET /avisos` cada 2 minutos mientras existe (un contador de generación
 * descarta respuestas viejas) y se limpia al cerrar sesión o al desaparecer de la barra. Sin «marcar leído»: cada aviso desaparece al
 * resolverse. El número nunca es el único indicador: el botón lleva el texto «Avisos, N pendientes». La región `aria-live` solo anuncia altas
 * nuevas. La sección de actividad inusual existe solo para el DOCTOR (ver `seccionesAvisos`).
 */
@Component({
  selector: 'dentapp-campana',
  imports: [NgTemplateOutlet, MatButtonModule, MatMenuModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: inline-flex; align-items: center; }
    .boton { position: relative; }
    .insignia { position: absolute; inset-block-start: 2px; inset-inline-end: 2px; min-inline-size: 18px; block-size: 18px; padding-inline: 4px; box-sizing: border-box; border-radius: 9px;
      background: var(--dentapp-error); color: var(--dentapp-on-error); font-size: 0.6875rem; line-height: 18px; text-align: center; font-weight: 500; font-variant-numeric: tabular-nums; }
    .fallo { position: absolute; inset-block-end: 4px; inset-inline-end: 4px; inline-size: 14px; block-size: 14px; color: var(--dentapp-warning); }
    .fallo dentapp-icon { inline-size: 14px; block-size: 14px; }
    .panel { display: flex; flex-direction: column; padding-block: var(--dentapp-space-1); max-block-size: 70vh; overflow-y: auto; }
    .panel h2 { margin: 0; padding: var(--dentapp-space-2) var(--dentapp-space-4) var(--dentapp-space-1); font-size: 0.875rem; color: var(--dentapp-ink-muted); font-weight: 500; }
    .nota { margin: 0; padding: var(--dentapp-space-3) var(--dentapp-space-4); color: var(--dentapp-ink); }
    .nota--fallo { display: flex; gap: var(--dentapp-space-2); align-items: center; background: var(--dentapp-warning-bg); }
    .item { display: flex; flex-direction: column; gap: 2px; line-height: 1.3; padding-block: var(--dentapp-space-1); min-block-size: 44px; justify-content: center; }
    .item__detalle { font-size: 0.8125rem; color: var(--dentapp-ink-muted); }
    .item__alerta { font-size: 0.8125rem; font-weight: 500; display: inline-flex; gap: 4px; align-items: center; }
    .item__alerta dentapp-icon { inline-size: 1rem; block-size: 1rem; color: var(--dentapp-warning); }
  `,
  template: `
    <button mat-icon-button type="button" class="boton" [matMenuTriggerFor]="panel" [attr.aria-label]="etiqueta()">
      <dentapp-icon name="notifications" />
      @if (avisos.total() > 0) { <span class="insignia" aria-hidden="true">{{ avisos.total() > 99 ? '99+' : avisos.total() }}</span> }
      @if (avisos.fallo()) { <span class="fallo" aria-hidden="true"><dentapp-icon name="warning" /></span> }
    </button>
    <span class="sr-only" role="status" aria-live="polite">{{ avisos.anuncio() }}</span>
    <mat-menu #panel="matMenu" class="campana-panel" xPosition="before">
      <div class="panel">
        @if (avisos.fallo()) {
          <p class="nota nota--fallo" role="status"><dentapp-icon name="warning" /> No se pudieron actualizar los avisos.</p>
        }
        @if (avisos.total() === 0 && !avisos.fallo()) { <p class="nota">No hay avisos pendientes.</p> }
        @for (s of avisos.secciones(); track s.clave) {
          <section [attr.aria-labelledby]="'campana-' + s.clave">
            <h2 [id]="'campana-' + s.clave">{{ s.titulo }} ({{ s.items.length }})</h2>
            @for (i of s.items; track i.clave) {
              @if (i.ruta) {
                <a mat-menu-item [routerLink]="i.ruta"><span class="item"><ng-container [ngTemplateOutlet]="fila" [ngTemplateOutletContext]="{ i }" /></span></a>
              } @else {
                <div class="nota"><span class="item"><ng-container [ngTemplateOutlet]="fila" [ngTemplateOutletContext]="{ i }" /></span></div>
              }
            }
          </section>
        }
      </div>
    </mat-menu>
    <ng-template #fila let-i="i">
      <span>{{ i.texto }}</span>
      @if (i.detalle) { <span class="item__detalle">{{ i.detalle }}</span> }
      @if (i.alerta) { <span class="item__alerta"><dentapp-icon name="warning" /> {{ i.alerta }}</span> }
    </ng-template>
  `,
})
export class Campana {
  protected readonly avisos = inject(AvisosService);
  private readonly auth = inject(AuthService);
  /** Solo cambia con la identidad: refrescar el perfil (objeto nuevo, mismo id) no reinicia el sondeo. */
  private readonly usuarioId = computed(() => this.auth.usuario()?.id);

  constructor() {
    // Sin sesión no se sondea ni queda nada en memoria (cierre de sesión, también el de otra pestaña). Si cambia la identidad
    // (A → B sin pasar por «sin sesión») se descartan los avisos de A y se empieza de cero para B.
    effect(() => {
      const id = this.usuarioId();
      untracked(() => {
        this.avisos.detener();
        if (id) this.avisos.iniciar();
      });
    });
    inject(DestroyRef).onDestroy(() => this.avisos.detener());
  }

  protected etiqueta(): string {
    const n = this.avisos.total();
    return `Avisos, ${n} ${n === 1 ? 'pendiente' : 'pendientes'}${this.avisos.fallo() ? '. No se pudieron actualizar' : ''}`;
  }
}
