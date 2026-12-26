import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { leerError } from '../../core/http/api-error';
import { crearCarga } from '../../core/portal/carga';
import { esperaTras429, mensajePortal } from '../../core/portal/portal-errores';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { SesionPortalDispositivo } from '../../core/portal/portal.models';
import { PortalService } from '../../core/portal/portal.service';
import { MAX_PASSWORD, celular8Digitos, celularParaPortal, correoPortalValido, crearEspera, fechaHoraCorta } from '../../core/portal/portal.util';
import { PreferenciaTema, TemaService } from '../../core/tema/tema.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { Icon } from '../../shared/state/icon';
import { ponerErrores } from '../../shared/util/errores-campos';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';
import { PortalCambiarPassword } from './portal-cambiar-password';
import { PortalEstado } from './portal-estado';

const OPCIONES_TEMA: { valor: PreferenciaTema; texto: string }[] = [
  { valor: 'sistema', texto: 'Igual que el dispositivo' },
  { valor: 'claro', texto: 'Claro' },
  { valor: 'oscuro', texto: 'Oscuro' },
];

/** Diálogo de eliminación de la cuenta: pide la contraseña y llama a `DELETE /portal/cuenta`. */
@Component({
  selector: 'dentapp-portal-eliminar-dialogo',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, Campo, Aviso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>¿Eliminar tu cuenta?</h2>
    <form [formGroup]="form" (ngSubmit)="eliminar()" novalidate>
      <mat-dialog-content>
        <p>Se borra tu acceso al portal y tus avisos. El expediente clínico se conserva en la clínica. Esta acción no se puede deshacer.</p>
        @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
        <dentapp-campo etiqueta="Tu contraseña" tipo="password" autocomplete="current-password" [maxlength]="128" [autofoco]="true" [soloLectura]="enCurso()"
          [control]="form.controls.password" [errores]="{ required: 'Escribe tu contraseña para confirmar.' }" />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close [disabled]="enCurso()">Cancelar</button>
        <button mat-flat-button type="submit" class="destructiva" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
          {{ enCurso() ? 'Eliminando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Eliminar mi cuenta' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `.destructiva { --mat-button-filled-container-color: var(--dentapp-error); --mat-button-filled-label-text-color: var(--dentapp-on-error); } dentapp-aviso { display: block; margin-block-end: var(--dentapp-space-3); }`,
})
export class PortalEliminarDialogo {
  private readonly servicio = inject(PortalService);
  private readonly sesion = inject(PortalSesionService);
  private readonly ref = inject<MatDialogRef<PortalEliminarDialogo, boolean>>(MatDialogRef);
  private readonly router = inject(Router);
  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly espera = crearEspera();
  protected readonly form = inject(NonNullableFormBuilder).group({ password: ['', [Validators.required, Validators.maxLength(MAX_PASSWORD)]] });

  protected async eliminar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.enCurso.set(true);
    this.error.set(null);
    this.ref.disableClose = true;
    try {
      await this.servicio.eliminarCuenta(this.form.getRawValue().password);
      this.ref.close(true);
      this.sesion.cuentaEliminada();
      void this.router.navigate(['/portal/cuenta-eliminada']);
    } catch (e) {
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      const { status, codigo } = leerError(e);
      if (status === 401 && codigo === 'PASSWORD_ACTUAL_INCORRECTA') ponerErrores({ password: this.form.controls.password }, { password: 'La contraseña no es correcta.' });
      else this.error.set(mensajePortal(e));
      this.enCurso.set(false);
      this.ref.disableClose = false;
    }
  }
}

/** P13. Mi cuenta: apariencia, datos de acceso, contraseña, sesiones, eliminar cuenta y cerrar sesión. */
@Component({
  selector: 'dentapp-portal-mi-cuenta',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatRadioModule, MatProgressBarModule, Campo, Aviso, Icon, PortalEstado, PortalCambiarPassword],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    mat-card { padding: var(--dentapp-space-4); margin-block-end: var(--dentapp-space-4); }
    mat-radio-group { display: flex; flex-direction: column; }
    ul { list-style: none; margin: 0 0 var(--dentapp-space-4); padding: 0; display: flex; flex-direction: column; gap: var(--dentapp-space-3); }
    li { display: flex; flex-wrap: wrap; gap: var(--dentapp-space-3); align-items: center; justify-content: space-between; }
    li p { margin: 0; } .meta { color: var(--dentapp-ink-muted); font-size: 0.875rem; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0 0 var(--dentapp-space-4); } dt { color: var(--dentapp-ink-muted); } dd { margin: 0; overflow-wrap: anywhere; }
    .chip-ok { display: inline-flex; align-items: center; gap: var(--dentapp-space-1); font-size: 0.875rem; }
  `,
  template: `
    <div class="pagina--estrecha">
      <h1 class="titulo" tabindex="-1">Mi cuenta</h1>

      <mat-card appearance="outlined">
        <h2 class="subtitulo" id="tema-etiqueta">Apariencia</h2>
        <mat-radio-group aria-labelledby="tema-etiqueta" [value]="tema.preferencia()" (change)="tema.elegir($event.value)">
          @for (o of opciones; track o.valor) { <mat-radio-button [value]="o.valor">{{ o.texto }}</mat-radio-button> }
        </mat-radio-group>
        <p class="texto-suave">Se guarda solo en este dispositivo.</p>
      </mat-card>

      <mat-card appearance="outlined">
        <h2 class="subtitulo">Datos de acceso</h2>
        <dl>
          <dt>Nombre</dt><dd>{{ sesion.cuenta()?.nombres }} {{ sesion.cuenta()?.apellidos }}</dd>
          <dt>Celular</dt><dd>{{ sesion.cuenta()?.celular ?? '—' }}</dd>
          <dt>Correo</dt><dd>{{ sesion.cuenta()?.correo ?? '—' }}</dd>
        </dl>
        <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
          @if (exito()) { <dentapp-aviso kind="success" rol="status">Datos de acceso actualizados.</dentapp-aviso> }
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          <dentapp-campo etiqueta="Nuevo celular (8 dígitos)" inputmode="numeric" autocomplete="tel-national" [maxlength]="9" ayuda="Déjalo vacío si no lo cambias."
            [soloLectura]="enCurso()" [control]="form.controls.celular" [errores]="{ celular: 'Escribe 8 dígitos.' }" />
          <dentapp-campo etiqueta="Nuevo correo" tipo="email" autocomplete="email" [maxlength]="254" ayuda="Déjalo vacío si no lo cambias."
            [soloLectura]="enCurso()" [control]="form.controls.correo" [errores]="{ correo: 'Escribe un correo válido.' }" />
          <dentapp-campo etiqueta="Tu contraseña actual" tipo="password" autocomplete="current-password" [maxlength]="128" ayuda="La pedimos para confirmar el cambio."
            [soloLectura]="enCurso()" [control]="form.controls.password" [errores]="{ required: 'Escribe tu contraseña actual.' }" />
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Guardando" /> }
          <div><button mat-stroked-button type="submit" [attr.aria-disabled]="enCurso()" [disabled]="espera.restante() > 0">
            {{ enCurso() ? 'Guardando…' : espera.restante() > 0 ? 'Espera ' + espera.restante() + ' s' : 'Guardar datos de acceso' }}
          </button></div>
        </form>
      </mat-card>

      <dentapp-portal-cambiar-password />

      <mat-card appearance="outlined">
        <h2 class="subtitulo">Mis sesiones</h2>
        <p class="texto-suave">Lugares donde tu cuenta está abierta. Cierra los que no reconozcas.</p>
        <dentapp-portal-estado [estado]="sesiones.estado()" [mensaje]="sesiones.mensaje()" [espera]="sesiones.espera.restante()" [noEncontrado]="false" (reintentar)="sesiones.cargar()" />
        @if (sesiones.estado() === 'listo') {
          <ul>
            @for (s of sesiones.datos() ?? []; track s.id) {
              <li>
                <div>
                  <p>{{ s.cliente === 'WEB' ? 'Navegador web' : 'App móvil' }}@if (s.dispositivoNombre) { · {{ s.dispositivoNombre }} }</p>
                  <p class="meta">Última actividad: <time [attr.datetime]="s.ultimaActividadEn">{{ fecha(s.ultimaActividadEn) }}</time></p>
                  @if (s.actual) { <span class="chip-ok"><dentapp-icon name="check_circle" /> Esta sesión</span> }
                </div>
                @if (!s.actual) {
                  <button mat-stroked-button class="btn-neutro" type="button" [attr.aria-label]="'Cerrar la sesión de ' + nombreSesion(s)" (click)="cerrarSesionRemota(s)">Cerrar</button>
                }
              </li>
            }
          </ul>
          @if (errorSesion()) { <dentapp-aviso kind="error" rol="alert">{{ errorSesion() }}</dentapp-aviso> }
          <button mat-stroked-button class="btn-peligro" type="button" (click)="cerrarTodas()">Cerrar sesión en todos los dispositivos</button>
        }
      </mat-card>

      <mat-card appearance="outlined">
        <h2 class="subtitulo">Eliminar mi cuenta</h2>
        <p class="texto-suave">Se borra tu acceso al portal. El expediente clínico se conserva en la clínica.</p>
        <button mat-stroked-button class="btn-peligro" type="button" (click)="eliminar()">Eliminar mi cuenta</button>
      </mat-card>

      <div class="fila-acciones"><button mat-flat-button type="button" (click)="salir()">Cerrar sesión</button></div>
    </div>
  `,
})
export class PortalMiCuenta {
  protected readonly sesion = inject(PortalSesionService);
  protected readonly tema = inject(TemaService);
  private readonly servicio = inject(PortalService);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  protected readonly opciones = OPCIONES_TEMA;
  protected readonly fecha = fechaHoraCorta;
  protected readonly enCurso = signal(false);
  protected readonly exito = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly errorSesion = signal<string | null>(null);
  protected readonly espera = crearEspera();
  protected readonly sesiones = crearCarga<SesionPortalDispositivo[]>(() => this.servicio.sesiones());

  protected readonly form = inject(NonNullableFormBuilder).group({
    celular: ['', [(c: { value: string }) => (!c.value.trim() || celular8Digitos(c.value) ? null : { celular: true })]],
    correo: ['', [Validators.maxLength(254), (c: { value: string }) => (!c.value.trim() || correoPortalValido(c.value) ? null : { correo: true })]],
    password: ['', [Validators.required, Validators.maxLength(MAX_PASSWORD)]],
  });

  constructor() {
    void this.sesiones.cargar();
  }

  protected nombreSesion(s: SesionPortalDispositivo): string {
    return s.dispositivoNombre ?? (s.cliente === 'WEB' ? 'navegador web' : 'app móvil');
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso() || this.espera.restante() > 0) return;
    this.exito.set(false);
    this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    const cambios: { celular?: string; correo?: string } = {};
    const cel = v.celular.trim() ? celular8Digitos(v.celular) : null;
    if (cel) cambios.celular = celularParaPortal(cel);
    if (v.correo.trim()) cambios.correo = v.correo.trim();
    if (this.form.invalid) {
      const r = this.raiz()?.nativeElement;
      if (r) enfocarPrimerInvalido(r);
      return;
    }
    if (!cambios.celular && !cambios.correo) {
      this.error.set('Escribe el celular o el correo que quieres cambiar.');
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    try {
      await this.servicio.actualizarCuenta(v.password, cambios);
      await this.sesion.cargarCuenta();
      this.form.reset();
      this.exito.set(true);
    } catch (e) {
      const s = esperaTras429(e);
      if (s) this.espera.iniciar(s);
      const { status, codigo } = leerError(e);
      // Un 401 por contraseña incorrecta solo marca el campo: no renueva ni cierra la sesión.
      if (status === 401 && codigo === 'PASSWORD_ACTUAL_INCORRECTA') ponerErrores({ password: this.form.controls.password }, { password: 'La contraseña actual no es correcta.' });
      else this.error.set(mensajePortal(e));
    } finally {
      this.enCurso.set(false);
    }
  }

  protected async cerrarSesionRemota(s: SesionPortalDispositivo): Promise<void> {
    this.errorSesion.set(null);
    try {
      await this.servicio.cerrarSesionRemota(s.id);
      await this.sesiones.cargar(true);
      this.snack.open('Sesión cerrada.', undefined, { duration: 4000 });
    } catch (e) {
      this.errorSesion.set(mensajePortal(e));
    }
  }

  protected cerrarTodas(): void {
    void this.sesion.cerrarSesion(true);
  }

  protected salir(): void {
    void this.sesion.cerrarSesion();
  }

  protected eliminar(): void {
    this.dialogo.open(PortalEliminarDialogo, { width: '480px', maxWidth: '95vw', autoFocus: 'input' });
  }
}
