import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { esConflicto, mensajeErrorExpediente } from '../../core/pacientes/errores-expediente';
import { ExpedienteStore } from '../../core/pacientes/expediente.store';
import { permisosExpediente } from '../../core/pacientes/expediente.util';
import { HistoriaService } from '../../core/pacientes/historia.service';
import {
  ANTECEDENTES, CampoHistoria, MAX_DETALLE, MAX_MEDICAMENTOS, SECCIONES, SI_NO_NOSABE,
  escribir, etiquetaAlerta, leer, limpiarDatos, textoCampo,
} from '../../core/pacientes/historia-esquema';
import { AlertaHistoria, DatosHistoria, Historia } from '../../core/pacientes/pacientes.models';
import { Aviso } from '../../shared/aviso/aviso';
import { State } from '../../shared/state/state';
import { fechaCorta } from '../../shared/util/fechas';
import { ConCambios, protegerSalida } from '../administracion/agenda/sin-guardar.guard';

interface Medicamento {
  nombre?: string;
  dosis?: string;
  frecuencia?: string;
}

/** Pestaña «Historia»: formulario estándar de 6 secciones. Solo el DOCTOR edita; los demás roles leen. */
@Component({
  selector: 'dentapp-historia-clinica',
  imports: [MatButtonModule, MatCheckboxModule, MatExpansionModule, MatFormFieldModule, MatInputModule, MatRadioModule, MatSelectModule, RouterLink, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .cab { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--dentapp-space-2); margin-block-end: var(--dentapp-space-3); }
    .cab p { margin: 0; }
    dl { display: grid; grid-template-columns: minmax(140px, 260px) 1fr; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0; }
    dt { color: var(--dentapp-ink-muted); }
    dd { margin: 0; overflow-wrap: anywhere; }
    @media (max-width: 599px) { dl { grid-template-columns: 1fr; gap: 0; } dd { margin-block-end: var(--dentapp-space-2); } }
    .campo { margin-block-end: var(--dentapp-space-3); }
    .campo > span.etiqueta { display: block; font-weight: 500; margin-block-end: var(--dentapp-space-1); }
    mat-form-field { inline-size: 100%; max-inline-size: 560px; }
    .med { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-2); align-items: flex-start; }
    .med mat-form-field { flex: 1 1 160px; }
    .alertas ul { list-style: none; margin: 0 0 var(--dentapp-space-3); padding: 0; display: grid; gap: var(--dentapp-space-2); }
    .alertas li { display: flex; flex-wrap: wrap; align-items: center; gap: var(--dentapp-space-2); }
    .barra { position: sticky; inset-block-end: 0; background: var(--dentapp-bg); padding-block: var(--dentapp-space-3); margin-block-start: var(--dentapp-space-3); }
    mat-accordion { display: block; }
  `,
  template: `
    @switch (estado()) {
      @case ('cargando') { <dentapp-state kind="loading" message="Cargando…" /> }
      @case ('error') {
        <dentapp-state kind="error" [message]="mensaje()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      }
      @default {
        <h2 class="subtitulo" tabindex="-1">Historia clínica</h2>
        @if (!historia() && !editando()) {
          <dentapp-state kind="empty" message="Todavía no hay historia clínica.">
            @if (permisos().editarHistoria) { <button mat-stroked-button type="button" (click)="editar()">Crear historia</button> }
          </dentapp-state>
        } @else {
          <div class="cab">
            @if (historia(); as h) {
              <p>Actualizada el {{ fecha(h.actualizadoEn) }}{{ h.actualizadoPor.nombre ? ' por ' + h.actualizadoPor.nombre : '' }} · versión {{ h.version }}</p>
            } @else { <p>Historia nueva (sin guardar)</p> }
            @if (permisos().verVersiones && !editando() && historia()) {
              <a mat-button routerLink="versiones">Historial de versiones</a>
            }
          </div>
          @if (!permisos().editarHistoria) { <p class="texto-suave">Solo el doctor edita la historia.</p> }
          @if (avisoAlertas()) { <dentapp-aviso kind="info" rol="status">Alertas actualizadas: {{ avisoAlertas() }}</dentapp-aviso> }

          <mat-accordion multi>
            @for (s of secciones; track s.id) {
              <mat-expansion-panel [expanded]="abierta(s.id)" (opened)="abrir(s.id, true)" (closed)="abrir(s.id, false)">
                <mat-expansion-panel-header>
                  <mat-panel-title><h3 style="margin:0;font-size:1rem;font-weight:500">{{ s.titulo }}</h3></mat-panel-title>
                  <mat-panel-description>{{ resumenSeccion(s.id) }}</mat-panel-description>
                </mat-expansion-panel-header>
                @if (!editando()) {
                  <dl>
                    @for (c of s.campos; track c.ruta) {
                      @if (valorLectura(c); as v) { <dt>{{ c.etiqueta }}</dt><dd>{{ v }}</dd> }
                    }
                  </dl>
                  @if (!seccionTieneDatos(s.id)) { <p class="texto-suave">Sin datos en esta sección.</p> }
                } @else {
                  @for (c of s.campos; track c.ruta) {
                    @switch (c.t) {
                      @case ('ant') {
                        <div class="campo">
                          <span class="etiqueta" [id]="'l-' + c.ruta">{{ c.etiqueta }}</span>
                          <mat-radio-group [attr.aria-labelledby]="'l-' + c.ruta" [value]="valor(c.ruta + '.respuesta')" (change)="poner(c.ruta + '.respuesta', $event.value)">
                            @for (o of siNoNoSabe; track o[0]) { <mat-radio-button [value]="o[0]">{{ o[1] }}</mat-radio-button> }
                          </mat-radio-group>
                          @if (valor(c.ruta + '.respuesta')) { <button mat-button type="button" (click)="poner(c.ruta + '.respuesta', undefined)">Sin responder: {{ c.etiqueta }}</button> }
                          @if (valor(c.ruta + '.respuesta') === 'SI') {
                            <mat-form-field appearance="outline">
                              <mat-label>Detalle de {{ c.etiqueta }}</mat-label>
                              <input matInput [attr.maxlength]="maxDetalle" [value]="valor(c.ruta + '.detalle') ?? ''" (input)="poner(c.ruta + '.detalle', $any($event.target).value)" />
                              <mat-hint align="end">{{ largo(c.ruta + '.detalle') }}/{{ maxDetalle }}</mat-hint>
                            </mat-form-field>
                          }
                        </div>
                      }
                      @case ('opciones') {
                        <div class="campo">
                          <span class="etiqueta" [id]="'l-' + c.ruta">{{ c.etiqueta }}</span>
                          <mat-radio-group [attr.aria-labelledby]="'l-' + c.ruta" [value]="valor(c.ruta)" (change)="poner(c.ruta, $event.value)">
                            @for (o of c.opciones; track o[0]) { <mat-radio-button [value]="o[0]">{{ o[1] }}</mat-radio-button> }
                          </mat-radio-group>
                        </div>
                      }
                      @case ('texto') {
                        <mat-form-field appearance="outline" class="campo">
                          <mat-label>{{ c.etiqueta }}</mat-label>
                          @if (c.largo) {
                            <textarea matInput rows="3" [attr.maxlength]="c.max" [value]="valor(c.ruta) ?? ''" (input)="poner(c.ruta, $any($event.target).value)"></textarea>
                          } @else {
                            <input matInput [attr.maxlength]="c.max" [value]="valor(c.ruta) ?? ''" (input)="poner(c.ruta, $any($event.target).value)" />
                          }
                          <mat-hint align="end">{{ largo(c.ruta) }}/{{ c.max }}</mat-hint>
                        </mat-form-field>
                      }
                      @case ('bool') {
                        <div class="campo"><mat-checkbox [checked]="valor(c.ruta) === true" (change)="poner(c.ruta, $event.checked ? true : undefined)">{{ c.etiqueta }}</mat-checkbox></div>
                      }
                      @case ('entero') {
                        <mat-form-field appearance="outline" class="campo">
                          <mat-label>{{ c.etiqueta }}</mat-label>
                          <input matInput type="number" inputmode="numeric" [min]="c.min" [max]="c.max" [value]="valor(c.ruta) ?? ''" (input)="ponerEntero(c.ruta, $any($event.target).value)" />
                          <mat-hint>De {{ c.min }} a {{ c.max }}</mat-hint>
                        </mat-form-field>
                      }
                      @case ('medicamentos') {
                        <div class="campo">
                          <span class="etiqueta">{{ c.etiqueta }}</span>
                          @for (m of medicamentos(); track $index; let i = $index) {
                            <div class="med">
                              <mat-form-field appearance="outline"><mat-label>Nombre {{ i + 1 }}</mat-label><input matInput maxlength="80" [value]="m.nombre ?? ''" (input)="ponerMed(i, 'nombre', $any($event.target).value)" /></mat-form-field>
                              <mat-form-field appearance="outline"><mat-label>Dosis {{ i + 1 }}</mat-label><input matInput maxlength="40" [value]="m.dosis ?? ''" (input)="ponerMed(i, 'dosis', $any($event.target).value)" /></mat-form-field>
                              <mat-form-field appearance="outline"><mat-label>Frecuencia {{ i + 1 }}</mat-label><input matInput maxlength="40" [value]="m.frecuencia ?? ''" (input)="ponerMed(i, 'frecuencia', $any($event.target).value)" /></mat-form-field>
                              <button mat-button type="button" (click)="quitarMed(i)">Quitar medicamento {{ i + 1 }}</button>
                            </div>
                          }
                          @if (medicamentos().length < maxMeds) { <button mat-stroked-button type="button" (click)="agregarMed()">Agregar medicamento</button> }
                        </div>
                      }
                    }
                  }
                }
              </mat-expansion-panel>
            }
            <mat-expansion-panel [expanded]="abierta('alertas')" (opened)="abrir('alertas', true)" (closed)="abrir('alertas', false)">
              <mat-expansion-panel-header><mat-panel-title><h3 style="margin:0;font-size:1rem;font-weight:500">Alertas médicas</h3></mat-panel-title></mat-expansion-panel-header>
              <div class="alertas">
                @if (alertasVista().length === 0) { <p class="texto-suave">Sin alertas.</p> }
                <ul>
                  @for (a of alertasVista(); track a.clave) {
                    <li>
                      <span>{{ etiqueta(a.clave) }} · {{ a.origen === 'AUTO' ? 'Automática' : 'Manual' }}{{ a.visiblePaciente ? ' · visible para el paciente' : '' }}</span>
                      @if (editando() && a.origen === 'MANUAL') { <button mat-button type="button" class="btn-peligro" (click)="quitarAlerta(a.clave)">Quitar {{ etiqueta(a.clave) }}</button> }
                    </li>
                  }
                </ul>
                @if (editando()) {
                  <mat-form-field appearance="outline">
                    <mat-label>Antecedente</mat-label>
                    <mat-select [value]="nuevaClave()" (selectionChange)="nuevaClave.set($event.value)">
                      @for (a of antecedentes; track a.clave) { <mat-option [value]="a.clave">{{ a.etiqueta }}</mat-option> }
                    </mat-select>
                  </mat-form-field>
                  <div><mat-checkbox [checked]="nuevaVisible()" (change)="nuevaVisible.set($event.checked)">Visible para el paciente</mat-checkbox></div>
                  <button mat-stroked-button type="button" [attr.aria-disabled]="!nuevaClave()" (click)="agregarAlerta()">Agregar alerta</button>
                }
              </div>
            </mat-expansion-panel>
          </mat-accordion>

          @if (errores().length) { <dentapp-aviso kind="error" rol="alert">Revisa estos campos: {{ errores().join(', ') }}.</dentapp-aviso> }
          @if (info()) { <dentapp-aviso kind="info" rol="status">{{ info() }}</dentapp-aviso> }
          @if (error()) {
            <dentapp-aviso kind="error" rol="alert">
              {{ error() }}
              @if (conflicto()) { <div><button mat-stroked-button type="button" (click)="recargar()">Recargar</button></div> }
            </dentapp-aviso>
          }
          @if (editando()) {
            <div class="barra fila-acciones">
              <button mat-flat-button type="button" [attr.aria-disabled]="enCurso()" (click)="guardar()">{{ enCurso() ? 'Guardando…' : 'Guardar historia' }}</button>
              <button mat-button type="button" (click)="cancelar()">Cancelar</button>
            </div>
          } @else if (permisos().editarHistoria && historia()) {
            <div class="fila-acciones"><button mat-stroked-button type="button" (click)="editar()">Editar historia</button></div>
          }
        }
      }
    }
  `,
})
export class HistoriaClinica implements ConCambios {
  private readonly store = inject(ExpedienteStore);
  private readonly servicio = inject(HistoriaService);
  private readonly auth = inject(AuthService);
  private readonly snack = inject(MatSnackBar);

  protected readonly secciones = SECCIONES;
  protected readonly siNoNoSabe = SI_NO_NOSABE;
  protected readonly antecedentes = ANTECEDENTES;
  protected readonly maxDetalle = MAX_DETALLE;
  protected readonly maxMeds = MAX_MEDICAMENTOS;
  protected readonly etiqueta = etiquetaAlerta;
  protected readonly fecha = fechaCorta;
  protected readonly permisos = computed(() => permisosExpediente(this.auth.usuario()?.rol));

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly mensaje = signal('');
  protected readonly historia = signal<Historia | null>(null);
  protected readonly editando = signal(false);
  protected readonly borrador = signal<DatosHistoria>({});
  protected readonly enCurso = signal(false);
  protected readonly error = signal('');
  protected readonly errores = signal<string[]>([]);
  protected readonly conflicto = signal(false);
  protected readonly info = signal('');
  protected readonly avisoAlertas = signal('');
  protected readonly nuevaClave = signal('');
  protected readonly nuevaVisible = signal(false);
  private readonly agregadas = signal<{ clave: string; visiblePaciente: boolean }[]>([]);
  private readonly quitadas = signal<string[]>([]);
  private readonly abiertas = signal<Set<string>>(new Set(['motivo']));

  /** Mientras se edita se muestra el borrador; si no, lo guardado. */
  private readonly datos = computed<DatosHistoria>(() => (this.editando() ? this.borrador() : (this.historia()?.datos ?? {})));
  protected readonly medicamentos = computed<Medicamento[]>(() => (leer(this.datos(), 'medicamentos.lista') as Medicamento[] | undefined) ?? []);
  protected readonly alertasVista = computed<AlertaHistoria[]>(() => {
    const base = (this.historia()?.alertas ?? []).filter((a) => !this.quitadas().includes(a.clave));
    if (!this.editando()) return base;
    return [...base, ...this.agregadas().map((a) => ({ clave: a.clave, origen: 'MANUAL' as const, visiblePaciente: a.visiblePaciente }))];
  });

  constructor() {
    protegerSalida(() => this.hayCambios());
    effect(() => {
      const id = this.store.id();
      if (id) untracked(() => void this.cargar());
    });
  }

  hayCambios(): boolean {
    return this.editando();
  }

  protected async cargar(): Promise<void> {
    const id = this.store.id();
    this.estado.set('cargando');
    try {
      this.historia.set(await this.servicio.leer(id));
      this.estado.set('listo');
    } catch (e) {
      this.mensaje.set(mensajeErrorExpediente(e));
      this.estado.set('error');
    }
  }

  protected abierta(id: string): boolean {
    return this.abiertas().has(id);
  }
  protected abrir(id: string, si: boolean): void {
    this.abiertas.update((s) => {
      const n = new Set(s);
      if (si) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  // ---------- Lectura ----------

  protected valor(ruta: string): unknown {
    return leer(this.datos(), ruta);
  }
  protected largo(ruta: string): number {
    const v = leer(this.datos(), ruta);
    return typeof v === 'string' ? v.length : 0;
  }

  protected valorLectura(c: CampoHistoria): string {
    return textoCampo(this.datos(), c);
  }

  protected seccionTieneDatos(id: string): boolean {
    return SECCIONES.find((s) => s.id === id)!.campos.some((c) => this.valorLectura(c) !== '');
  }

  protected resumenSeccion(id: string): string {
    const s = SECCIONES.find((x) => x.id === id)!;
    const n = s.campos.filter((c) => c.t === 'ant' && leer(this.datos(), `${c.ruta}.respuesta`) === 'SI').length;
    return n ? `(${n} con Sí)` : '';
  }

  // ---------- Edición ----------

  protected editar(): void {
    this.borrador.set(structuredClone(this.historia()?.datos ?? {}));
    this.agregadas.set([]);
    this.quitadas.set([]);
    this.error.set('');
    this.errores.set([]);
    this.conflicto.set(false);
    this.avisoAlertas.set('');
    this.editando.set(true);
    SECCIONES.forEach((s) => this.abrir(s.id, true));
  }

  protected cancelar(): void {
    this.agregadas.set([]);
    this.quitadas.set([]);
    this.editando.set(false);
    this.info.set('');
    this.error.set('');
    this.errores.set([]);
  }

  protected poner(ruta: string, valor: unknown): void {
    this.borrador.update((d) => escribir(d, ruta, valor === '' ? undefined : valor));
  }

  protected ponerEntero(ruta: string, texto: string): void {
    this.poner(ruta, texto.trim() === '' || Number.isNaN(Number(texto)) ? undefined : Number(texto));
  }

  protected agregarMed(): void {
    this.poner('medicamentos.lista', [...this.medicamentos(), {}]);
  }
  protected quitarMed(i: number): void {
    this.poner('medicamentos.lista', this.medicamentos().filter((_, k) => k !== i));
  }
  protected ponerMed(i: number, campo: keyof Medicamento, valor: string): void {
    this.poner('medicamentos.lista', this.medicamentos().map((m, k) => (k === i ? { ...m, [campo]: valor } : m)));
  }

  protected agregarAlerta(): void {
    const clave = this.nuevaClave();
    if (!clave || this.alertasVista().some((a) => a.clave === clave)) return;
    this.agregadas.update((l) => [...l, { clave, visiblePaciente: this.nuevaVisible() }]);
    this.nuevaClave.set('');
    this.nuevaVisible.set(false);
  }

  protected quitarAlerta(clave: string): void {
    if (this.agregadas().some((a) => a.clave === clave)) this.agregadas.update((l) => l.filter((a) => a.clave !== clave));
    else this.quitadas.update((l) => [...l, clave]);
  }

  /** Enteros fuera de rango (los textos ya se cortan con `maxlength`). */
  private fueraDeRango(): string[] {
    const d = this.borrador();
    return SECCIONES.flatMap((s) => s.campos)
      .filter((c) => c.t === 'entero')
      .filter((c) => {
        const v = leer(d, c.ruta);
        return typeof v === 'number' && (!Number.isInteger(v) || v < c.min || v > c.max);
      })
      .map((c) => c.etiqueta);
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.errores.set(this.fueraDeRango());
    if (this.errores().length) return;
    this.enCurso.set(true);
    this.error.set('');
    this.info.set('');
    this.conflicto.set(false);
    const antes = this.historia()?.alertas.map((a) => a.clave).sort().join('|') ?? '';
    try {
      await this.servicio.guardar(this.store.id(), {
        versionEsperada: this.historia()?.version ?? 0,
        formularioVersion: 1,
        datos: limpiarDatos(this.borrador()),
        alertasManuales: { agregar: this.agregadas(), quitar: this.quitadas() },
      });
      this.editando.set(false);
      this.snack.open('Historia guardada.', undefined, { duration: 5000 });
      this.historia.set(await this.servicio.leer(this.store.id()));
      const despues = this.historia()?.alertas ?? [];
      this.avisoAlertas.set(despues.map((a) => a.clave).sort().join('|') !== antes ? despues.map((a) => etiquetaAlerta(a.clave)).join(', ') || 'sin alertas' : '');
      void this.store.recargar();
    } catch (e) {
      this.conflicto.set(esConflicto(e));
      this.error.set(mensajeErrorExpediente(e, { acceso: 'Solo el doctor puede editar la historia.' }));
    } finally {
      this.enCurso.set(false);
    }
  }

  /** «Recargar» tras un 409: trae la versión nueva y conserva el borrador para guardarlo de nuevo. */
  protected async recargar(): Promise<void> {
    try {
      this.historia.set(await this.servicio.leer(this.store.id()));
      this.conflicto.set(false);
      this.error.set('');
      this.info.set('Recargamos la historia. Tu borrador sigue aquí: revísalo y guarda de nuevo.');
    } catch (e) {
      this.error.set(mensajeErrorExpediente(e));
    }
  }
}
