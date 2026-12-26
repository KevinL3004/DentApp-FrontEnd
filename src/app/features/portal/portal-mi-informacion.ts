import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { crearCarga } from '../../core/portal/carga';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { mensajePortal } from '../../core/portal/portal-errores';
import { NotaPortal, PaginaNotasPortal } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { DatosHistoria } from '../../core/pacientes/pacientes.models';
import { SECCIONES, etiquetaAlerta, textoCampo } from '../../core/pacientes/historia-esquema';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaCorta, fechaDeIsoLocal } from '../../shared/util/fechas';
import { PortalEstado } from './portal-estado';
import { PortalInfoNav } from './portal-info-nav';

const ESTADO_CIVIL: Record<string, string> = { SOLTERO: 'Soltero(a)', CASADO: 'Casado(a)', UNIDO: 'Unido(a)', DIVORCIADO: 'Divorciado(a)', VIUDO: 'Viudo(a)', OTRO: 'Otro' };

const ESTILOS = `
  dl.datos { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--dentapp-space-1) var(--dentapp-space-4); margin: 0 0 var(--dentapp-space-4); }
  dl.datos dt { color: var(--dentapp-ink-muted); font-size: 0.875rem; } dl.datos dd { margin: 0 0 var(--dentapp-space-3); overflow-wrap: anywhere; }
  .nota { padding: var(--dentapp-space-4); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); background: var(--dentapp-surface); margin-block-end: var(--dentapp-space-3); }
  .nota p { margin: 0 0 var(--dentapp-space-2); white-space: pre-wrap; overflow-wrap: anywhere; }
  .alerta { display: flex; gap: var(--dentapp-space-2); align-items: center; padding: var(--dentapp-space-2) var(--dentapp-space-3); background: var(--dentapp-warning-bg); border: 1px solid var(--dentapp-warning); border-radius: var(--dentapp-radius-sm); margin-block-end: var(--dentapp-space-2); }
  .alerta dentapp-icon { color: var(--dentapp-warning); }
  ul.sin-vineta { list-style: none; padding: 0; margin: 0; }
  @media (min-width: 768px) { dl.datos { grid-template-columns: minmax(180px, 1fr) 2fr; } dl.datos dd { margin: 0; } }
`;

/** P11 · Mis datos: solo lectura; el DPI llega enmascarado desde el servidor (nunca se reconstruye). */
@Component({
  selector: 'dentapp-portal-mis-datos',
  imports: [PortalEstado, PortalInfoNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ESTILOS,
  template: `
    <h1 class="titulo" tabindex="-1">Mis datos</h1>
    <dentapp-portal-info-nav />
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo' && carga.datos(); as p) {
      <dl class="datos">
        <dt>Nombre</dt><dd>{{ p.nombres }} {{ p.apellidos }}</dd>
        <dt>Fecha de nacimiento</dt><dd>{{ p.fechaNacimiento ? fecha(p.fechaNacimiento) : '—' }}</dd>
        <dt>Celular</dt><dd>{{ p.telefono ?? '—' }}</dd>
        <dt>Correo</dt><dd>{{ p.correo ?? '—' }}</dd>
        <dt>DPI</dt><dd>{{ p.dpiParcial ?? '—' }}</dd>
        @if (p.ocupacion) { <dt>Ocupación</dt><dd>{{ p.ocupacion }}</dd> }
        @if (p.estadoCivil) { <dt>Estado civil</dt><dd>{{ estadoCivil(p.estadoCivil) }}</dd> }
      </dl>
      <p class="texto-suave">Para corregir tus datos, llama a la clínica.@if (telefono()) { <a [href]="'tel:' + telefono()"> Llamar</a> }</p>
    }
  `,
})
export class PortalMisDatos {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  protected readonly carga = crearCarga(() => this.servicio.perfil(this.sesion.enlaceId()!));
  protected readonly telefono = computed(() => (this.sesion.enlaceActivo()?.clinica.telefono ?? '').replace(/[^\d+]/g, '') || null);
  protected readonly fecha = fechaDeIsoLocal;
  protected readonly estadoCivil = (e: string) => ESTADO_CIVIL[e] ?? e;

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.carga.cargar());
    });
  }
}

interface FilaHistoria {
  etiqueta: string;
  texto: string;
}
interface BloqueHistoria {
  titulo: string;
  filas: FilaHistoria[];
}
const BLOQUES = ['antecedentesMedicos', 'alergias', 'medicamentos'] as const;

/** P11 · Mi historia: antecedentes, alergias, medicamentos y alertas visibles. Solo lectura, sin versiones. */
@Component({
  selector: 'dentapp-portal-historia',
  imports: [Icon, State, PortalEstado, PortalInfoNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ESTILOS,
  template: `
    <h1 class="titulo" tabindex="-1">Mi historia</h1>
    <dentapp-portal-info-nav />
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo' && carga.datos(); as h) {
      @if (!h.existe) {
        <dentapp-state kind="empty" message="Tu doctor aún no ha registrado tu historia." />
      } @else {
        @if (h.alertas.length > 0) {
          <section aria-labelledby="h-alertas">
            <h2 class="subtitulo" id="h-alertas">Alertas</h2>
            @for (a of h.alertas; track a) { <p class="alerta"><dentapp-icon name="warning" /> {{ alerta(a) }}</p> }
          </section>
        }
        @for (b of bloques(); track b.titulo) {
          <section [attr.aria-labelledby]="'h-' + $index">
            <h2 class="subtitulo" [id]="'h-' + $index">{{ b.titulo }}</h2>
            @if (b.filas.length === 0) { <p class="texto-suave">Sin datos registrados.</p> } @else {
              <dl class="datos">@for (f of b.filas; track f.etiqueta) { <dt>{{ f.etiqueta }}</dt><dd>{{ f.texto }}</dd> }</dl>
            }
          </section>
        }
      }
    }
  `,
})
export class PortalHistoria {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  protected readonly carga = crearCarga(() => this.servicio.historia(this.sesion.enlaceId()!));
  protected readonly alerta = etiquetaAlerta;

  protected readonly bloques = computed<BloqueHistoria[]>(() => {
    const h = this.carga.datos();
    if (!h) return [];
    const datos: DatosHistoria = {};
    for (const b of BLOQUES) if (h[b]) datos[b] = h[b];
    return SECCIONES.filter((s) => (BLOQUES as readonly string[]).includes(s.id)).map((s) => ({
      titulo: s.titulo,
      filas: s.campos.map((c) => ({ etiqueta: c.etiqueta, texto: textoCampo(datos, c) })).filter((f) => f.texto !== ''),
    }));
  });

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) untracked(() => void this.carga.cargar());
    });
  }
}

/** P11 · Mi evolución: solo las notas «Compartida», con el texto tal como lo escribió el doctor (nunca editado ni como HTML). */
@Component({
  selector: 'dentapp-portal-evolucion',
  imports: [MatButtonModule, State, PortalEstado, PortalInfoNav],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ESTILOS,
  template: `
    <h1 class="titulo" tabindex="-1">Mi evolución</h1>
    <dentapp-portal-info-nav />
    <dentapp-portal-estado [estado]="carga.estado()" [mensaje]="carga.mensaje()" [espera]="carga.espera.restante()" [noEncontrado]="carga.noEncontrado()" (reintentar)="carga.cargar()" />
    @if (carga.estado() === 'listo') {
      @if (notas().length === 0) {
        <dentapp-state kind="empty" message="Todavía no hay notas compartidas contigo." />
      } @else {
        <ul class="sin-vineta">
          @for (n of notas(); track n.id) {
            <li class="nota">
              <h2 class="subtitulo">{{ fecha(n.fechaAtencion) }}@if (n.doctor) { · {{ n.doctor }} }</h2>
              @if (n.piezas.length > 0) { <p class="texto-suave">Pieza{{ n.piezas.length > 1 ? 's' : '' }}: {{ n.piezas.join(', ') }}</p> }
              <p>{{ n.comentario }}</p>
              @for (a of n.adendas; track a.id) { <p><strong>Adenda del {{ fechaHora(a.creadoEn) }}:</strong> {{ a.texto }}</p> }
            </li>
          }
        </ul>
        @if (siguiente()) {
          @if (errorMas()) { <p class="texto-suave" role="alert">{{ errorMas() }}</p> }
          <button mat-stroked-button type="button" [attr.aria-disabled]="cargandoMas()" (click)="verMas()">{{ cargandoMas() ? 'Cargando…' : 'Ver más notas' }}</button>
        }
      }
    }
  `,
})
export class PortalEvolucion {
  private readonly sesion = inject(PortalSesionService);
  private readonly servicio = inject(PortalService);
  protected readonly carga = crearCarga<PaginaNotasPortal>(() => this.servicio.notas(this.sesion.enlaceId()!));
  private readonly extra = signal<NotaPortal[]>([]);
  protected readonly siguienteExtra = signal<string | null | undefined>(undefined);
  protected readonly notas = computed(() => [...(this.carga.datos()?.items ?? []), ...this.extra()]);
  protected readonly siguiente = computed(() => (this.siguienteExtra() === undefined ? (this.carga.datos()?.siguienteCursor ?? null) : this.siguienteExtra()));
  protected readonly cargandoMas = signal(false);
  protected readonly errorMas = signal('');
  protected readonly fecha = fechaDeIsoLocal;
  protected readonly fechaHora = fechaCorta;

  constructor() {
    effect(() => {
      if (this.sesion.enlaceId()) {
        untracked(() => {
          this.extra.set([]);
          this.siguienteExtra.set(undefined);
          void this.carga.cargar();
        });
      }
    });
  }

  protected async verMas(): Promise<void> {
    const cursor = this.siguiente();
    const e = this.sesion.enlaceId();
    if (!cursor || !e || this.cargandoMas()) return;
    this.cargandoMas.set(true);
    this.errorMas.set('');
    try {
      const p = await this.servicio.notas(e, cursor);
      this.extra.update((x) => [...x, ...p.items]);
      this.siguienteExtra.set(p.siguienteCursor);
    } catch (err) {
      this.errorMas.set(mensajePortal(err));
    } finally {
      this.cargandoMas.set(false);
    }
  }
}
