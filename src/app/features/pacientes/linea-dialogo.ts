import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { merge } from 'rxjs';
import { parsearPiezas } from '../../core/pacientes/expediente.util';
import { LineaEntrada, LineaPlan, Tratamiento } from '../../core/pacientes/plan.models';
import {
  BorradorLinea, MAX_MOTIVO, PermisosPlan, desdeCobrar, desdeDescuento, exigeMotivo, hayErroresLinea, textoMonto, validarLinea,
} from '../../core/pacientes/plan.util';
import { Campo } from '../../shared/campo/campo';
import { MontoCampo } from '../../shared/monto-campo/monto-campo';
import { ponerErrores } from '../../shared/util/errores-campos';
import { centavosDeApi, normalizarMonto, parsearMonto } from '../../shared/util/moneda';

export interface DatosLineaDialogo {
  /** Catálogo para elegir (solo activos en altas). */
  tratamientos: Tratamiento[];
  permisos: PermisosPlan;
  /** Si viene, se edita esa línea (no se cambia el tratamiento). */
  linea?: LineaPlan;
}

/** Línea lista para enviar al API; `nombre` solo sirve para mostrarla en la lista del plan nuevo. */
export interface LineaListaParaEnviar {
  nombre: string;
  entrada: LineaEntrada;
}

const sinTildes = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/**
 * Agregar o editar una línea del plan. `precio − descuento = a cobrar`: al editar el descuento se recalcula «a cobrar»
 * y al revés (vista previa en centavos enteros; el valor final lo da el API). Solo DOCTOR y ENCARGADA cambian precios;
 * la ASISTENTE ve esos campos en solo lectura y el motivo solo aparece si hace falta.
 */
@Component({
  selector: 'dentapp-linea-dialogo',
  imports: [FormsModule, ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatAutocompleteModule, Campo, MontoCampo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-dialog-content { display: flex; flex-direction: column; gap: var(--dentapp-space-2); min-inline-size: min(520px, 80vw); }
    @media (min-width: 640px) { mat-dialog-content { min-inline-size: 480px; } }
    .campo { inline-size: 100%; }
    .fijo { margin: 0 0 var(--dentapp-space-2); font-weight: 500; }
  `,
  template: `
    <h2 mat-dialog-title>{{ datos.linea ? 'Editar tratamiento' : 'Agregar tratamiento' }}</h2>
    <form (ngSubmit)="aceptar()" novalidate>
      <mat-dialog-content>
        @if (datos.linea; as l) {
          <p class="fijo">{{ l.nombre }}</p>
        } @else {
          <mat-form-field appearance="outline" class="campo">
            <mat-label>Tratamiento</mat-label>
            <input matInput [formControl]="busqueda" [matAutocomplete]="auto" autocomplete="off" aria-required="true" />
            <mat-autocomplete #auto="matAutocomplete" (optionSelected)="elegir($event.option.value)" [displayWith]="mostrar">
              @for (t of sugeridos(); track t.id) { <mat-option [value]="t">{{ t.nombre }}</mat-option> }
            </mat-autocomplete>
            <mat-error>{{ errores()['tratamiento'] }}</mat-error>
          </mat-form-field>
        }
        <dentapp-campo etiqueta="Piezas (FDI)" [control]="piezas" ayuda="Ej.: 16, 26" inputmode="numeric" />
        <dentapp-campo etiqueta="Fecha programada (opcional)" tipo="date" [control]="fecha" />
        <dentapp-monto-campo etiqueta="Precio" [control]="precio" [soloLectura]="!datos.permisos.cambiarPrecios" />
        <dentapp-monto-campo etiqueta="Descuento" [control]="descuento" [soloLectura]="!datos.permisos.cambiarPrecios" />
        <dentapp-monto-campo etiqueta="A cobrar" [control]="cobrar" [soloLectura]="!datos.permisos.cambiarPrecios"
          [ayuda]="datos.permisos.cambiarPrecios ? 'Precio menos descuento.' : 'Solo doctor o encargada cambian precios.'" />
        @if (motivoRequerido()) {
          <dentapp-campo etiqueta="Motivo del precio o descuento" [control]="motivo" [maxlength]="maxMotivo" [contador]="true" />
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Cancelar</button>
        <button mat-flat-button type="submit">{{ datos.linea ? 'Guardar cambios' : 'Agregar' }}</button>
      </mat-dialog-actions>
    </form>
  `,
})
export class LineaDialogo {
  protected readonly datos = inject<DatosLineaDialogo>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<LineaDialogo, LineaListaParaEnviar>>(MatDialogRef);
  protected readonly maxMotivo = MAX_MOTIVO;

  private readonly l = this.datos.linea;
  protected readonly busqueda = new FormControl<string | Tratamiento>('', { nonNullable: true });
  protected readonly piezas = new FormControl((this.l?.piezas ?? []).join(', '), { nonNullable: true });
  protected readonly fecha = new FormControl(this.l?.fechaProgramada ?? '', { nonNullable: true });
  protected readonly precio = new FormControl(this.l?.precio ?? '', { nonNullable: true });
  protected readonly descuento = new FormControl(this.l?.descuento ?? '0.00', { nonNullable: true });
  protected readonly cobrar = new FormControl(this.l?.montoCobrar ?? '', { nonNullable: true });
  protected readonly motivo = new FormControl(this.l?.precioMotivo ?? '', { nonNullable: true });

  private readonly elegido = signal<Tratamiento | null>(null);
  private readonly cambios = signal(0);
  protected readonly errores = signal<Partial<Record<string, string>>>({});

  protected readonly sugeridos = computed(() => {
    this.cambios();
    const v = this.busqueda.value;
    const q = sinTildes(typeof v === 'string' ? v.trim() : '');
    const activos = this.datos.tratamientos.filter((t) => t.activo);
    return (q ? activos.filter((t) => sinTildes(t.nombre).includes(q)) : activos).slice(0, 50);
  });

  protected readonly mostrar = (t: Tratamiento | string | null): string => (typeof t === 'string' ? t : (t?.nombre ?? ''));

  /** Precio de catálogo de la línea (al editar, el de su tratamiento si sigue en la lista). */
  private precioCatalogo(): number | null {
    const t = this.l ? this.datos.tratamientos.find((x) => x.id === this.l!.catalogoId) : this.elegido();
    return t ? centavosDeApi(t.precioSugerido) : null;
  }

  private centavos(c: FormControl<string>): number | null {
    const r = parsearMonto(c.value);
    return r.ok ? r.centavos : null;
  }

  /** El motivo se pide si hay descuento o el precio difiere del catálogo; al editar, solo si cambió algo. */
  protected readonly motivoRequerido = computed(() => {
    this.cambios();
    if (!this.datos.permisos.cambiarPrecios) return false;
    const p = this.centavos(this.precio);
    const d = this.centavos(this.descuento) ?? 0;
    if (p === null) return false;
    if (this.l) {
      const cambio = this.l.precio !== this.precio.value || this.l.descuento !== this.descuento.value;
      if (!cambio) return false;
    }
    return exigeMotivo(p, d, this.precioCatalogo());
  });

  constructor() {
    merge(this.busqueda.valueChanges, this.precio.valueChanges, this.descuento.valueChanges, this.cobrar.valueChanges).subscribe(() => this.cambios.update((n) => n + 1));
    this.busqueda.valueChanges.subscribe((v) => {
      if (typeof v === 'string') this.elegido.set(null);
    });
    this.descuento.valueChanges.subscribe((v) => {
      const p = this.centavos(this.precio);
      const m = p === null ? null : desdeDescuento(p, v);
      if (m) this.cobrar.setValue(textoMonto(m.montoCobrar), { emitEvent: false });
    });
    this.cobrar.valueChanges.subscribe((v) => {
      const p = this.centavos(this.precio);
      const m = p === null ? null : desdeCobrar(p, v);
      if (m) this.descuento.setValue(textoMonto(m.descuento), { emitEvent: false });
    });
    this.precio.valueChanges.subscribe((v) => {
      const p = parsearMonto(v);
      const m = p.ok ? desdeDescuento(p.centavos, this.descuento.value || '0') : null;
      if (m) this.cobrar.setValue(textoMonto(m.montoCobrar), { emitEvent: false });
    });
  }

  protected elegir(t: Tratamiento): void {
    this.elegido.set(t);
    this.precio.setValue(t.precioSugerido);
    this.descuento.setValue('0.00', { emitEvent: false });
    this.cobrar.setValue(t.precioSugerido, { emitEvent: false });
    this.cambios.update((n) => n + 1);
  }

  private borrador(): BorradorLinea {
    return {
      tratamiento: this.l ? null : this.elegido(),
      piezas: this.piezas.value,
      fechaProgramada: this.fecha.value,
      precio: this.precio.value,
      descuento: this.descuento.value,
      montoCobrar: this.cobrar.value,
      motivo: this.motivo.value,
    };
  }

  protected aceptar(): void {
    const b = this.borrador();
    b.precio = normalizarMonto(b.precio);
    b.descuento = b.descuento.trim() === '' ? '0.00' : normalizarMonto(b.descuento);
    b.montoCobrar = normalizarMonto(b.montoCobrar);
    const e = validarLinea(b, { cambiaPrecios: this.datos.permisos.cambiarPrecios, motivoRequerido: this.motivoRequerido(), edicion: !!this.l });
    this.errores.set(e);
    ponerErrores({ busqueda: this.busqueda, piezas: this.piezas, fecha: this.fecha, precio: this.precio, descuento: this.descuento, motivo: this.motivo }, {
      busqueda: e.tratamiento, piezas: e.piezas, fecha: e.fechaProgramada, precio: e.precio, descuento: e.descuento, motivo: e.motivo,
    });
    if (hayErroresLinea(e)) return;
    const piezas = parsearPiezas(b.piezas) ?? [];
    const cambia = this.datos.permisos.cambiarPrecios;
    const entrada: LineaEntrada = { catalogoId: this.l?.catalogoId ?? this.elegido()!.id };
    if (this.l) {
      const c: Partial<LineaEntrada> = {};
      if (piezas.join(',') !== this.l.piezas.join(',')) c.piezas = piezas;
      if (b.fechaProgramada && b.fechaProgramada !== this.l.fechaProgramada) c.fechaProgramada = b.fechaProgramada;
      if (cambia && (b.precio !== this.l.precio || b.descuento !== this.l.descuento)) {
        c.precio = b.precio;
        c.descuento = b.descuento;
        c.montoCobrar = b.montoCobrar;
        if (this.motivoRequerido()) c.precioMotivo = b.motivo.trim();
      }
      Object.assign(entrada, c);
    } else {
      if (piezas.length > 0) entrada.piezas = piezas;
      if (b.fechaProgramada) entrada.fechaProgramada = b.fechaProgramada;
      if (cambia) {
        entrada.precio = b.precio;
        entrada.descuento = b.descuento === '' ? '0.00' : b.descuento;
        entrada.montoCobrar = b.montoCobrar;
        if (this.motivoRequerido()) entrada.precioMotivo = b.motivo.trim();
      }
    }
    this.ref.close({ nombre: this.l?.nombre ?? this.elegido()!.nombre, entrada });
  }
}
