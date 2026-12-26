import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Intencion } from '../../core/agenda/intencion';
import { AuthService } from '../../core/auth/auth.service';
import { leerError } from '../../core/http/api-error';
import { mensajeErrorPlan, planDesactualizado } from '../../core/pacientes/errores-plan';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { LineaPlan, OpcionesPlan, Plan, Tratamiento } from '../../core/pacientes/plan.models';
import { PlanService } from '../../core/pacientes/plan.service';
import {
  ETIQUETA_ESTADO_PLAN, dineroApi, dineroHablado, lineaCorregible, lineaEditable, lineasVisibles, permisosPlan, planEditable, planRequiereAtencion, textoLinea,
} from '../../core/pacientes/plan.util';
import { TratamientosService } from '../../core/pacientes/tratamientos.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { fechaCorta, fechaDeIsoLocal, hoyLocal } from '../../shared/util/fechas';
import { DatosLineaDialogo, LineaDialogo, LineaListaParaEnviar } from './linea-dialogo';
import { AccionPlanDialogo, CrearPlanDialogo, DatosAccionPlan, DatosCrearPlan, ResultadoPlanDialogo, TipoAccionPlan } from './plan-dialogos';

/** Pestaña «Plan»: planes del paciente, líneas, totales (los da el API) y transiciones. Los permisos de UI son comodidad; el API revalida. */
@Component({
  selector: 'dentapp-plan-paciente',
  imports: [MatButtonModule, MatMenuModule, Aviso, Icon, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .barra { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; justify-content: space-between; margin-block-end: var(--dentapp-space-3); }
    .selector { list-style: none; margin: 0 0 var(--dentapp-space-4); padding: 0; display: grid; gap: var(--dentapp-space-2); }
    .tarjeta { inline-size: 100%; text-align: start; background: var(--dentapp-surface); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md);
      padding: var(--dentapp-space-3) var(--dentapp-space-4); color: var(--dentapp-ink); font: inherit; cursor: pointer; display: flex; flex-wrap: wrap; gap: var(--dentapp-space-1) var(--dentapp-space-4); min-block-size: 44px; }
    .tarjeta[aria-current='true'] { border-color: var(--dentapp-primary); border-width: 2px; }
    .detalle { display: grid; gap: var(--dentapp-space-3); }
    .cab { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2) var(--dentapp-space-3); align-items: center; }
    .cab h3 { margin: 0; font-size: 1.125rem; font-weight: 500; }
    .acciones { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); align-items: center; }
    .num { text-align: end; font-variant-numeric: tabular-nums; }
    table.tabla th.num { text-align: end; }
    .fila-acc { display: flex; gap: var(--dentapp-space-1); align-items: center; justify-content: flex-end; }
    dl.totales { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0;
      padding: var(--dentapp-space-3) var(--dentapp-space-4); background: var(--dentapp-surface-alt); border: 1px solid var(--dentapp-divider); border-radius: var(--dentapp-radius-md); }
    dl.totales dt { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    dl.totales dd { margin: 0; font-weight: 500; font-variant-numeric: tabular-nums; }
    .nota { color: var(--dentapp-ink-muted); font-size: 0.875rem; margin: 0; }
    @media (max-width: 767px) { .num, table.tabla th.num { text-align: start; } .fila-acc { justify-content: flex-start; } }
  `,
  template: `
    <h2 class="subtitulo" tabindex="-1">Plan de tratamiento</h2>
    <p class="sr-only" role="status">{{ anuncio() }}</p>
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="mensaje()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      }
      @default {
        @if (errorAccion()) { <dentapp-aviso kind="error" rol="alert">{{ errorAccion() }}</dentapp-aviso> }
        @if (planes().length === 0) {
          <dentapp-state kind="empty" message="Este paciente no tiene plan de tratamiento.">
            @if (permisos().crearPlan) { <button mat-stroked-button type="button" (click)="crear()">Crear plan</button> }
          </dentapp-state>
        } @else {
          <div class="barra">
            @if (planes().length > 1) { <p class="nota">{{ planes().length }} planes</p> } @else { <span></span> }
            @if (permisos().crearPlan) { <button mat-stroked-button type="button" (click)="crear()">Crear plan</button> }
          </div>
          @if (planes().length > 1) {
            <ul class="selector" aria-label="Planes del paciente">
              @for (p of planes(); track p.id) {
                <li>
                  <button type="button" class="tarjeta" [attr.aria-current]="p.id === actual()?.id ? 'true' : null" (click)="seleccionar(p.id)">
                    <span><strong>{{ p.doctorTratante.nombre }}</strong> · {{ etiqueta(p) }}</span>
                    <span>Total {{ dinero(p.totales.total) }} · Saldo {{ dinero(p.totales.saldo) }}</span>
                    @if (p.venceEn) { <span>Vence {{ fecha(p.venceEn) }}</span> }
                  </button>
                </li>
              }
            </ul>
          }
          @if (actual(); as p) {
            <section class="detalle" [attr.aria-label]="'Plan de ' + p.doctorTratante.nombre">
              <div class="cab">
                <h3>Plan · {{ p.doctorTratante.nombre }}</h3>
                <span class="chip" [class.chip--alerta]="requiereAtencion(p)"><dentapp-icon [name]="p.estado === 'COMPLETADO' ? 'check_circle' : 'info'" /> {{ etiqueta(p) }}</span>
                @if (p.venceEn && (p.estado === 'PROPUESTO' || p.estado === 'ACEPTADO')) { <span class="nota">Vence {{ fecha(p.venceEn) }}</span> }
              </div>
              @if (p.estado === 'VENCIDO') {
                <dentapp-aviso kind="warning" rol="note">
                  @if (permisos().reactivar) { Este plan venció el {{ fechaVencido(p) }}. Reactívalo para continuar. }
                  @else { Este plan venció el {{ fechaVencido(p) }}. Pide a la encargada o al doctor que lo reactive. }
                </dentapp-aviso>
              }

              <div class="acciones">
                @if (p.estado === 'PROPUESTO') { <button mat-flat-button type="button" (click)="accion('aceptar', p)">Aceptar plan</button> }
                @if (p.estado === 'VENCIDO' && permisos().reactivar) { <button mat-flat-button type="button" (click)="reactivar(p)">Reactivar</button> }
                @if (editable(p)) { <button mat-stroked-button type="button" (click)="agregar(p)">Agregar tratamiento</button> }
                @if (p.estado === 'PROPUESTO' && permisos().rechazar) { <button mat-stroked-button type="button" class="btn-peligro" (click)="rechazar(p)">Rechazar plan</button> }
                <button mat-stroked-button type="button" class="btn-neutro" [attr.aria-disabled]="generandoPdf()" (click)="descargarPdf(p)">{{ generandoPdf() ? 'Generando PDF…' : 'Descargar PDF' }}</button>
              </div>
              <p class="nota">El PDF no incluye historia clínica ni notas.</p>
              @if (errorPdf()) { <dentapp-aviso kind="error" rol="alert">{{ errorPdf() }}</dentapp-aviso> }

              @if (lineas(p).length === 0) {
                <dentapp-state kind="empty" message="Este plan no tiene tratamientos activos." />
              } @else {
                <table class="tabla">
                  <caption class="sr-only">Líneas del plan</caption>
                  <thead>
                    <tr>
                      <th scope="col">Tratamiento</th><th scope="col">Pieza</th><th scope="col">Fecha prog.</th>
                      <th scope="col" class="num">Precio</th><th scope="col" class="num">Desc.</th><th scope="col" class="num">A cobrar</th>
                      <th scope="col">Estado</th><th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of lineas(p); track l.id) {
                      <tr>
                        <td>{{ l.nombre }}@if (l.precioMotivo && permisos().verMotivos) { <span class="nota"><br />Motivo: {{ l.precioMotivo }}</span> }</td>
                        <td data-etiqueta="Pieza">{{ l.piezas.length ? l.piezas.join(', ') : '—' }}</td>
                        <td data-etiqueta="Fecha programada">{{ l.fechaProgramada ? fechaLocal(l.fechaProgramada) : '—' }}</td>
                        <td class="num" data-etiqueta="Precio">{{ dinero(l.precio) }}</td>
                        <td class="num" data-etiqueta="Descuento">{{ dinero(l.descuento) }}</td>
                        <td class="num" data-etiqueta="A cobrar" [attr.aria-label]="'A cobrar: ' + hablado(l.montoCobrar)">{{ dinero(l.montoCobrar) }}</td>
                        <td data-etiqueta="Estado">{{ estadoLinea(l) }}</td>
                        <td>
                          <div class="fila-acc">
                            @if (p.estado === 'ACEPTADO' && l.estado === 'PENDIENTE') {
                              <button mat-stroked-button type="button" [attr.aria-label]="'Realizar ' + l.nombre" (click)="accion('realizar', p, l)">Realizar</button>
                            }
                            @if (hayMenu(p, l)) {
                              <button mat-icon-button type="button" [matMenuTriggerFor]="menu" [matMenuTriggerData]="{ p: p, l: l }" [attr.aria-label]="'Más acciones de ' + l.nombre"><dentapp-icon name="more_vert" /></button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              }

              <dl class="totales" aria-label="Totales del plan">
                <div><dt>Total</dt><dd>{{ dinero(p.totales.total) }}</dd></div>
                <div><dt>Descuento</dt><dd>{{ dinero(p.totales.descuento) }}</dd></div>
                <div><dt>Realizado</dt><dd>{{ dinero(p.totales.realizado) }}</dd></div>
                <div><dt>Pendiente por realizar</dt><dd>{{ dinero(p.totales.pendientePorRealizar) }}</dd></div>
                <div><dt>Pagado</dt><dd>{{ dinero(p.totales.pagado) }}</dd></div>
                <div><dt>Saldo</dt><dd>{{ dinero(p.totales.saldo) }}</dd></div>
              </dl>
              <p class="sr-only" aria-live="polite">Total {{ hablado(p.totales.total) }}, saldo {{ hablado(p.totales.saldo) }}</p>
            </section>
          }
        }
      }
    }

    <mat-menu #menu="matMenu">
      <ng-template matMenuContent let-p="p" let-l="l">
        @if (lineaEditable(p, l)) {
          <button mat-menu-item type="button" (click)="editar(p, l)">Editar</button>
          <button mat-menu-item type="button" (click)="accion('quitar', p, l)">Quitar</button>
        }
        @if (corregible(p, l)) { <button mat-menu-item type="button" (click)="accion('corregir', p, l)">Corregir</button> }
      </ng-template>
    </mat-menu>
  `,
})
export class PlanPaciente {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(PlanService);
  private readonly catalogo = inject(TratamientosService);
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly intencion = new Intencion();
  /** Descargas del PDF cuya URL del blob aún no se liberó (se liberan a los 10 s o al destruir la pantalla). */
  private readonly urlsPdf = new Map<ReturnType<typeof setTimeout>, string>();

  protected readonly permisos = computed(() => permisosPlan(this.auth.usuario()?.rol));
  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  protected readonly planes = signal<Plan[]>([]);
  protected readonly seleccionado = signal<string | null>(null);
  protected readonly errorAccion = signal('');
  protected readonly errorPdf = signal('');
  protected readonly generandoPdf = signal(false);
  protected readonly anuncio = signal('');
  private tratamientos: Tratamiento[] | null = null;
  private pedido = 0;

  /** Plan abierto: el elegido; si no, el primero que requiere atención; si no, el primero. */
  protected readonly actual = computed(() => {
    const l = this.planes();
    return l.find((p) => p.id === this.seleccionado()) ?? l.find((p) => planRequiereAtencion(p.estado)) ?? l[0] ?? null;
  });

  protected readonly dinero = dineroApi;
  protected readonly hablado = dineroHablado;
  protected readonly fecha = fechaCorta;
  protected readonly fechaLocal = fechaDeIsoLocal;
  protected readonly fechaVencido = (p: Plan) => ((p.vencidoEn ?? p.venceEn) ? fechaCorta((p.vencidoEn ?? p.venceEn)!) : '');
  protected readonly lineas = lineasVisibles;
  protected readonly lineaEditable = lineaEditable;
  protected readonly requiereAtencion = (p: Plan) => planRequiereAtencion(p.estado);
  protected readonly etiqueta = (p: Plan) => ETIQUETA_ESTADO_PLAN[p.estado];
  protected readonly estadoLinea = textoLinea;
  protected readonly editable = (p: Plan) => planEditable(p.estado);
  protected readonly corregible = (p: Plan, l: LineaPlan) => lineaCorregible(p, l, this.permisos());
  protected readonly hayMenu = (p: Plan, l: LineaPlan) => lineaEditable(p, l) || this.corregible(p, l);

  constructor() {
    effect(() => {
      if (this.store.id()) untracked(() => void this.cargar());
    });
    inject(DestroyRef).onDestroy(() => {
      for (const [timer, url] of this.urlsPdf) {
        clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      this.urlsPdf.clear();
    });
  }

  protected async cargar(silencioso = false): Promise<boolean> {
    const n = ++this.pedido;
    if (!silencioso) this.estado.set('cargando');
    try {
      const l = await this.servicio.listar(this.store.id());
      if (n !== this.pedido) return true;
      this.planes.set(l);
      this.estado.set('listo');
      return true;
    } catch (e) {
      if (n !== this.pedido) return false;
      if (!silencioso) {
        this.mensaje.set(mensajeErrorPlan(e, { noEncontrado: 'No encontramos este paciente. Puede que ya no esté disponible.' }));
        this.estado.set('error');
      }
      return false;
    }
  }

  protected seleccionar(id: string): void {
    this.seleccionado.set(id);
  }

  /** Cuando un comando devuelve el plan nuevo, lo reemplaza en la lista y lo deja abierto. */
  private aplicar(p: Plan, texto: string): void {
    this.planes.update((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [p, ...l]));
    this.seleccionado.set(p.id);
    this.errorAccion.set('');
    this.anuncio.set(texto);
    this.snack.open(texto, undefined, { duration: 5000 });
    void this.store.recargar();
  }

  private async recargarPorCambio(texto: string): Promise<void> {
    await this.cargar(true);
    this.errorAccion.set(texto);
  }

  private resultado(r: ResultadoPlanDialogo | undefined, texto: string): void {
    if (!r) return;
    if ('abrirPlanId' in r) {
      void this.cargar(true).then(() => this.seleccionado.set(r.abrirPlanId));
    } else if ('desactualizado' in r) {
      void this.recargarPorCambio(r.desactualizado);
    } else {
      this.aplicar(r, texto);
    }
  }

  private async catalogoCompleto(): Promise<Tratamiento[]> {
    this.tratamientos ??= await this.catalogo.listar();
    return this.tratamientos;
  }

  protected async crear(): Promise<void> {
    this.errorAccion.set('');
    try {
      const [tratamientos, { doctores }] = await Promise.all([this.catalogoCompleto(), this.servicio.opciones()]);
      const yo = this.auth.usuario()?.id ?? '';
      const datos: DatosCrearPlan = {
        pacienteId: this.store.id(), tratamientos, doctores, permisos: this.permisos(),
        doctorPorDefecto: doctores.some((d) => d.id === yo) ? yo : (doctores.length === 1 ? doctores[0].id : null),
      };
      if (doctores.length === 0) return void this.errorAccion.set('No hay doctores activos para asignar el plan.');
      this.dialogo.open<CrearPlanDialogo, DatosCrearPlan, ResultadoPlanDialogo>(CrearPlanDialogo, { maxWidth: '640px', data: datos })
        .afterClosed().subscribe((r) => this.resultado(r, 'Plan guardado.'));
    } catch (e) {
      this.errorAccion.set(mensajeErrorPlan(e));
    }
  }

  protected async accion(tipo: TipoAccionPlan, plan: Plan, linea?: LineaPlan): Promise<void> {
    this.errorAccion.set('');
    const datos: DatosAccionPlan = { tipo, plan, linea };
    try {
      if (tipo === 'rechazar' || tipo === 'realizar') {
        const o: OpcionesPlan = await this.servicio.opciones();
        if (tipo === 'rechazar') datos.motivos = o.motivosRechazo;
        else datos.doctores = o.doctores;
      }
    } catch (e) {
      this.errorAccion.set(mensajeErrorPlan(e));
      return;
    }
    const textos: Record<TipoAccionPlan, string> = {
      aceptar: 'Plan aceptado.', rechazar: 'Plan rechazado.', realizar: 'Tratamiento realizado. Se generó el cargo.', corregir: 'Cargo corregido.', quitar: 'Tratamiento quitado.',
    };
    this.dialogo.open<AccionPlanDialogo, DatosAccionPlan, ResultadoPlanDialogo>(AccionPlanDialogo, { maxWidth: '560px', data: datos })
      .afterClosed().subscribe((r) => this.resultado(r, textos[tipo]));
  }

  protected rechazar(plan: Plan): void {
    void this.accion('rechazar', plan);
  }

  protected reactivar(plan: Plan): void {
    this.dialogo.open(Confirmar, {
      maxWidth: '480px',
      data: {
        titulo: 'Reactivar plan', cuerpo: 'El plan volverá a estar propuesto y se podrá aceptar de nuevo.', accion: 'Reactivar',
        ejecutar: async () => {
          const { opId } = this.intencion.para(`reactivar:${plan.id}`);
          const r = await this.servicio.reactivar(plan.id, opId, plan.version);
          this.intencion.concluir(); // aplicado: la próxima reactivación es otra intención (otro opId)
          return r;
        },
        mensajeError: (e: unknown) => {
          if (leerError(e).codigo === 'OP_ID_EN_USO') this.intencion.concluir();
          if (planDesactualizado(e)) void this.cargar(true);
          return mensajeErrorPlan(e);
        },
      },
    }).afterClosed().subscribe((r) => {
      if (r) this.aplicar(r as Plan, 'Plan reactivado.');
    });
  }

  // ----- líneas -----

  protected async agregar(plan: Plan): Promise<void> {
    await this.abrirLinea(plan, undefined);
  }

  protected async editar(plan: Plan, linea: LineaPlan): Promise<void> {
    await this.abrirLinea(plan, linea);
  }

  private async abrirLinea(plan: Plan, linea: LineaPlan | undefined): Promise<void> {
    this.errorAccion.set('');
    let tratamientos: Tratamiento[];
    try {
      tratamientos = await this.catalogoCompleto();
    } catch (e) {
      this.errorAccion.set(mensajeErrorPlan(e));
      return;
    }
    const datos: DatosLineaDialogo = { tratamientos, permisos: this.permisos(), linea };
    this.dialogo.open<LineaDialogo, DatosLineaDialogo, LineaListaParaEnviar>(LineaDialogo, { maxWidth: '560px', data: datos })
      .afterClosed().subscribe((l) => {
        if (l) void this.guardarLinea(plan, linea, l);
      });
  }

  private async guardarLinea(plan: Plan, linea: LineaPlan | undefined, l: LineaListaParaEnviar): Promise<void> {
    const { catalogoId: _omitido, ...cambios } = l.entrada;
    void _omitido;
    if (linea && Object.keys(cambios).length === 0) return;
    const { opId } = this.intencion.para(JSON.stringify({ p: plan.id, l: linea?.id, e: l.entrada }));
    try {
      const nuevo = linea
        ? await this.servicio.editarLinea(plan.id, linea.id, opId, plan.version, cambios)
        : await this.servicio.agregarLinea(plan.id, opId, plan.version, l.entrada);
      this.intencion.concluir();
      this.aplicar(nuevo, linea ? 'Tratamiento actualizado.' : 'Tratamiento agregado.');
    } catch (e) {
      if (leerError(e).codigo === 'OP_ID_EN_USO') this.intencion.concluir();
      const texto = mensajeErrorPlan(e);
      if (planDesactualizado(e)) await this.recargarPorCambio(texto);
      else this.errorAccion.set(texto);
    }
  }

  // ----- PDF -----

  protected async descargarPdf(plan: Plan): Promise<void> {
    if (this.generandoPdf()) return;
    this.generandoPdf.set(true);
    this.errorPdf.set('');
    try {
      const blob = await this.servicio.pdf(plan.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `plan-${hoyLocal()}.pdf`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      const timer = setTimeout(() => {
        this.urlsPdf.delete(timer);
        URL.revokeObjectURL(url);
      }, 10_000);
      this.urlsPdf.set(timer, url);
    } catch (e) {
      const r = leerError(e);
      this.errorPdf.set(r.status === 429 || r.status === 403 || r.status === 404 ? mensajeErrorPlan(e) : 'No se pudo generar el PDF. Reintenta.');
    } finally {
      this.generandoPdf.set(false);
    }
  }
}
