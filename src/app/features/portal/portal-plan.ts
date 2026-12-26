import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { crearCarga } from '../../core/portal/carga';
import { dineroApi, dineroHablado, ETIQUETA_ESTADO_PLAN } from '../../core/pacientes/plan.util';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { LineaPlanPortal, PlanPortal } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { State } from '../../shared/state/state';
import { fechaCorta, fechaDeIsoLocal } from '../../shared/util/fechas';
import { PortalEstado } from './portal-estado';
import { PortalInfoNav } from './portal-info-nav';

/** Texto de estado de una línea, siempre en palabras. */
export function textoLineaPortal(l: Pick<LineaPlanPortal, 'estado' | 'realizadaEn'>): string {
  if (l.estado === 'REALIZADA') return l.realizadaEn ? `Realizada el ${fechaCorta(l.realizadaEn)}` : 'Realizada';
  return 'Pendiente';
}

/** P10. Plan de tratamiento en solo lectura (sin motivos ni notas internas; el servidor ya filtra con lista blanca). */
@Component({
  selector: 'dentapp-portal-plan',
  imports: [State, PortalEstado, PortalInfoNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul.selector { list-style: none; margin: 0 0 var(--dentapp-space-4); padding: 0; display: grid; gap: var(--dentapp-space-2); }
    .tarjeta { inline-size: 100%; text-align: start; background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); padding: var(--dentapp-space-3) var(--dentapp-space-4);
      color: var(--dentapp-ink); font: inherit; cursor: pointer; display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1) var(--dentapp-space-4); min-block-size: 44px; }
    .tarjeta[aria-current='true'] { border: 2px solid var(--dentapp-primary); }
    dl.totales { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0 0 var(--dentapp-space-4); padding: var(--dentapp-space-3) var(--dentapp-space-4);
      background: var(--dentapp-surface-alt); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); }
    dl.totales dt { color: var(--dentapp-ink-muted); font-size: 0.875rem; } dl.totales dd { margin: 0; font-weight: 500; font-variant-numeric: tabular-nums; }
    .num { text-align: end; font-variant-numeric: tabular-nums; } table.tabla th.num { text-align: end; }
    @media (max-width: 767px) { .num, table.tabla th.num { text-align: start; } }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Mi plan de tratamiento</h1>
    <dentapp-portal-info-nav />
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo') {
      @if (planes().length === 0) {
        <dentapp-state kind="empty" message="Tu doctor aún no ha preparado un plan." />
      } @else {
        @if (planes().length > 1) {
          <ul class="selector" aria-label="Tus planes">
            @for (p of planes(); track p.id) {
              <li>
                <button type="button" class="tarjeta" [attr.aria-current]="p.id === actual()?.id" (click)="elegido.set(p.id)">
                  <span>{{ estadoPlan(p) }}</span><span>Con {{ p.doctorTratante.nombre }}</span><span>Total {{ dinero(p.totales.total) }}</span>
                </button>
              </li>
            }
          </ul>
        }
        @if (actual(); as p) {
          <h2 class="subtitulo">{{ estadoPlan(p) }} · Con {{ p.doctorTratante.nombre }}</h2>
          <dl class="totales" aria-label="Totales del plan">
            <div><dt>Total</dt><dd>{{ dinero(p.totales.total) }}</dd></div>
            <div><dt>Descuento</dt><dd>{{ dinero(p.totales.descuento) }}</dd></div>
            <div><dt>Realizado</dt><dd>{{ dinero(p.totales.realizado) }}</dd></div>
            <div><dt>Pendiente por realizar</dt><dd>{{ dinero(p.totales.pendientePorRealizar) }}</dd></div>
            <div><dt>Pagado</dt><dd>{{ dinero(p.totales.pagado) }}</dd></div>
            <div><dt>Saldo</dt><dd [attr.aria-label]="'Saldo: ' + hablado(p.totales.saldo)">{{ dinero(p.totales.saldo) }}</dd></div>
          </dl>
          <table class="tabla">
            <caption class="sr-only">Tratamientos del plan</caption>
            <thead><tr><th scope="col">Tratamiento</th><th scope="col">Piezas</th><th scope="col">Estado</th><th scope="col" class="num">Precio</th><th scope="col" class="num">Descuento</th><th scope="col" class="num">A cobrar</th></tr></thead>
            <tbody>
              @for (l of lineas(p); track l.id) {
                <tr>
                  <td>{{ l.nombre }}@if (l.fechaProgramada) { <span class="sr-only"> programada el </span><br /><small>{{ fechaProg(l.fechaProgramada) }}</small> }</td>
                  <td data-etiqueta="Piezas">{{ l.piezas.length ? l.piezas.join(', ') : '—' }}</td>
                  <td data-etiqueta="Estado">{{ textoLinea(l) }}</td>
                  <td class="num" data-etiqueta="Precio">{{ dinero(l.precio) }}</td>
                  <td class="num" data-etiqueta="Descuento">{{ dinero(l.descuento) }}</td>
                  <td class="num" data-etiqueta="A cobrar">{{ dinero(l.montoCobrar) }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      }
    }
  `,
})
export class PortalPlan {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);

  protected readonly carga = crearCarga(() => this.servicio.planes(this.sesion.enlaceId()!));
  protected readonly planes = computed(() => this.carga.datos() ?? []);
  protected readonly elegido = signal<string | null>(null);
  protected readonly actual = computed<PlanPortal | null>(() => this.planes().find((p) => p.id === this.elegido()) ?? this.planes()[0] ?? null);

  protected readonly dinero = dineroApi;
  protected readonly hablado = dineroHablado;
  protected readonly textoLinea = textoLineaPortal;
  protected readonly fechaProg = (f: string) => `Programada: ${fechaDeIsoLocal(f)}`;
  protected readonly estadoPlan = (p: PlanPortal) => ETIQUETA_ESTADO_PLAN[p.estado] ?? p.estado;
  protected readonly lineas = (p: PlanPortal) => p.lineas.filter((l) => l.estado !== 'QUITADA').sort((a, b) => a.orden - b.orden);

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) {
        untracked(() => {
          this.elegido.set(null);
          void this.carga.cargar();
        });
      }
    });
  }
}
