import { ChangeDetectionStrategy, Component, input, model, signal } from '@angular/core';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { DiaEditable, ErroresDia, NOMBRE_DIA, abrirDia } from '../../../core/agenda/horario';
import { Icon } from '../../../shared/state/icon';
import { OPCIONES_HORA, OpcionHora } from '../../../shared/util/horas';

type Campo = 'apertura' | 'cierre' | 'pausaInicio' | 'pausaFin';

/**
 * Editor semanal compartido por «Horario de la clínica» y «Horario por doctor».
 * Siete filas Lunes…Domingo en una tabla semántica (≥768 px) que pasa a una tarjeta por día en 360 px.
 * Las horas son `mat-select` cada 15 min en 12 h con a. m./p. m. (UA-5). Los errores los calcula la pantalla.
 */
@Component({
  selector: 'dentapp-editor-horario',
  imports: [MatSlideToggleModule, MatSelectModule, MatFormFieldModule, MatCheckboxModule, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; }
    .dia { font-weight: 500; }
    .estado { display: block; color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    .cerrado { color: var(--dentapp-ink-muted); }
    mat-form-field { inline-size: 100%; }
    td, th { vertical-align: top; }
    .error-campo { display: flex; gap: var(--dentapp-space-1); align-items: flex-start; color: var(--dentapp-error); font-size: 0.875rem; margin: var(--dentapp-space-1) 0 0; }
    .error-campo dentapp-icon { inline-size: 1rem; block-size: 1rem; margin-block-start: 2px; }
    .invalido { --mat-form-field-outlined-outline-color: var(--dentapp-error); --mat-form-field-outlined-hover-outline-color: var(--dentapp-error); --mat-form-field-outlined-focus-outline-color: var(--dentapp-error); --mat-form-field-outlined-label-text-color: var(--dentapp-error); --mat-form-field-outlined-focus-label-text-color: var(--dentapp-error); }
    .con-pausa { display: flex; align-items: center; min-block-size: 56px; }
    @media (min-width: 768px) {
      table { table-layout: fixed; }
      th[scope='row'] { inline-size: 11rem; }
      th[scope='col']:nth-child(4) { inline-size: 7.5rem; }
    }
    @media (max-width: 767px) {
      tr th[scope='row'] { display: block; padding: var(--dentapp-space-2) var(--dentapp-space-4); }
      .con-pausa { min-block-size: 48px; }
    }
  `,
  template: `
    <table class="tabla">
      <caption class="sr-only">{{ titulo() }}</caption>
      <thead>
        <tr>
          <th scope="col">Día</th><th scope="col">Abre</th><th scope="col">Cierra</th>
          <th scope="col">Con pausa</th><th scope="col">Pausa desde</th><th scope="col">Pausa hasta</th>
        </tr>
      </thead>
      <tbody>
        @for (d of dias(); track d.dia; let i = $index) {
          <tr>
            <th scope="row" class="dia">
              <mat-slide-toggle [checked]="d.abierto" [attr.aria-label]="nombre(i) + ': ' + (d.abierto ? 'abierto' : 'cerrado')" (change)="alternar(i, $event.checked)">{{ nombre(i) }}</mat-slide-toggle>
              <span class="estado" aria-hidden="true">{{ d.abierto ? 'Abierto' : 'Cerrado' }}</span>
            </th>
            @if (d.abierto) {
              <td>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" [class.invalido]="!!errores()[d.dia]?.apertura">
                  <mat-label>Abre</mat-label>
                  <mat-select [value]="d.apertura" [aria-describedby]="errores()[d.dia]?.apertura ? 'err-' + d.dia + '-apertura'  : ''" (focus)="activar(d.dia + '-apertura')" (selectionChange)="poner(i, 'apertura', $event.value)">
                    @for (o of opcionesDe(d.dia + '-apertura', d.apertura); track o.valor) { <mat-option [value]="o.valor">{{ o.texto }}</mat-option> }
                  </mat-select>
                  @if (errores()[d.dia]?.apertura) { <p class="error-campo" [id]="'err-' + d.dia + '-apertura'"><dentapp-icon name="error" /> {{ errores()[d.dia]?.apertura }}</p> }
                </mat-form-field>
              </td>
              <td>
                <mat-form-field appearance="outline" subscriptSizing="dynamic" [class.invalido]="!!errores()[d.dia]?.cierre">
                  <mat-label>Cierra</mat-label>
                  <mat-select [value]="d.cierre" [aria-describedby]="errores()[d.dia]?.cierre ? 'err-' + d.dia + '-cierre'  : ''" (focus)="activar(d.dia + '-cierre')" (selectionChange)="poner(i, 'cierre', $event.value)">
                    @for (o of opcionesDe(d.dia + '-cierre', d.cierre); track o.valor) { <mat-option [value]="o.valor">{{ o.texto }}</mat-option> }
                  </mat-select>
                  @if (errores()[d.dia]?.cierre) { <p class="error-campo" [id]="'err-' + d.dia + '-cierre'"><dentapp-icon name="error" /> {{ errores()[d.dia]?.cierre }}</p> }
                </mat-form-field>
              </td>
              <td class="con-pausa-celda">
                <div class="con-pausa"><mat-checkbox [checked]="d.conPausa" (change)="alternarPausa(i, $event.checked)">Con pausa</mat-checkbox></div>
              </td>
              @if (d.conPausa) {
                <td>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" [class.invalido]="!!errores()[d.dia]?.pausa">
                    <mat-label>Pausa desde</mat-label>
                    <mat-select [value]="d.pausaInicio" [aria-describedby]="errores()[d.dia]?.pausa ? 'err-' + d.dia + '-pausa'  : ''" (focus)="activar(d.dia + '-pausaInicio')" (selectionChange)="poner(i, 'pausaInicio', $event.value)">
                      @for (o of opcionesDe(d.dia + '-pausaInicio', d.pausaInicio); track o.valor) { <mat-option [value]="o.valor">{{ o.texto }}</mat-option> }
                    </mat-select>
                    @if (errores()[d.dia]?.pausa) { <p class="error-campo" [id]="'err-' + d.dia + '-pausa'"><dentapp-icon name="error" /> {{ errores()[d.dia]?.pausa }}</p> }
                  </mat-form-field>
                </td>
                <td>
                  <mat-form-field appearance="outline" subscriptSizing="dynamic" [class.invalido]="!!errores()[d.dia]?.pausa">
                    <mat-label>Pausa hasta</mat-label>
                    <mat-select [value]="d.pausaFin" [aria-describedby]="errores()[d.dia]?.pausa ? 'err-' + d.dia + '-pausa'  : ''" (focus)="activar(d.dia + '-pausaFin')" (selectionChange)="poner(i, 'pausaFin', $event.value)">
                      @for (o of opcionesDe(d.dia + '-pausaFin', d.pausaFin); track o.valor) { <mat-option [value]="o.valor">{{ o.texto }}</mat-option> }
                    </mat-select>
                  </mat-form-field>
                </td>
              } @else {
                <td></td><td></td>
              }
            } @else {
              <td class="cerrado" colspan="5">Cerrado</td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
})
export class EditorHorario {
  readonly dias = model.required<DiaEditable[]>();
  readonly errores = input<Record<number, ErroresDia>>({});
  readonly titulo = input('Horario semanal');

  /**
   * Son 96 opciones × 4 selects × 7 días: solo el select enfocado carga la lista completa; los demás
   * muestran únicamente la opción elegida (el foco siempre llega antes de abrir el panel).
   */
  private readonly activo = signal<string | null>(null);
  protected activar(clave: string): void {
    this.activo.set(clave);
  }
  protected opcionesDe(clave: string, valor: number | null): readonly OpcionHora[] {
    if (this.activo() === clave) return OPCIONES_HORA;
    return OPCIONES_HORA.filter((o) => o.valor === valor);
  }
  protected readonly nombre = (i: number) => NOMBRE_DIA[i];
  protected alternar(i: number, abierto: boolean): void {
    this.dias.update((ds) =>
      abierto ? abrirDia(ds, i) : ds.map((d, j) => (j === i ? { ...d, abierto: false, apertura: null, cierre: null, conPausa: false, pausaInicio: null, pausaFin: null } : d)),
    );
  }

  protected poner(i: number, campo: Campo, valor: number): void {
    this.dias.update((ds) => ds.map((d, j) => (j === i ? { ...d, [campo]: valor } : d)));
  }

  /** Al marcar «Con pausa» se propone 12:00 p. m. a 1:00 p. m. si cabe dentro del horario. */
  protected alternarPausa(i: number, conPausa: boolean): void {
    this.dias.update((ds) =>
      ds.map((d, j) => {
        if (j !== i) return d;
        if (!conPausa) return { ...d, conPausa: false, pausaInicio: null, pausaFin: null };
        const cabe = d.apertura !== null && d.cierre !== null && d.apertura < 720 && 780 < d.cierre;
        return { ...d, conPausa: true, pausaInicio: cabe ? 720 : null, pausaFin: cabe ? 780 : null };
      }),
    );
  }
}
