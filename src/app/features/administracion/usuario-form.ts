import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { NOMBRE_ROL, Rol } from '../../core/auth/auth.models';
import { leerError, mensajeError } from '../../core/http/api-error';
import { CambiosUsuario, UsuarioDto } from '../../core/usuarios/usuarios.models';
import { UsuariosService } from '../../core/usuarios/usuarios.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { Confirmar } from '../../shared/dialogos/confirmar';
import { PasswordTemporalDialogo } from '../../shared/dialogos/password-temporal';
import { Icon } from '../../shared/state/icon';
import { State } from '../../shared/state/state';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

const correoOk = (c: AbstractControl<string>): ValidationErrors | null =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.value.trim()) ? null : { formato: true };

/** Alta (`/nuevo`) y edición (`/:id/editar`) de usuarios del personal. */
@Component({
  selector: 'dentapp-usuario-form',
  imports: [ReactiveFormsModule, RouterLink, MatCardModule, MatButtonModule, MatFormFieldModule, MatSelectModule, Campo, Aviso, State, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.tarjeta { padding: var(--dentapp-space-4); } a.volver { display: inline-flex; align-items: center; gap: var(--dentapp-space-1); min-block-size: 44px; margin-block-end: var(--dentapp-space-2); } mat-form-field { inline-size: 100%; }`,
  template: `
    <div class="pagina--estrecha">
      <a class="volver" routerLink="/administracion/usuarios"><dentapp-icon name="arrow_back" /> Volver a usuarios</a>
      <h1 class="titulo" tabindex="-1">{{ editando ? 'Editar usuario' : 'Nuevo usuario' }}</h1>

      @if (estado() === 'cargando') {
        <dentapp-state kind="loading" message="Cargando…" />
      } @else if (estado() === 'no-encontrado') {
        <dentapp-state kind="error" title="No encontramos a este usuario" message="Puede que ya no exista o que no tengas acceso a él.">
          <a mat-stroked-button routerLink="/administracion/usuarios">Volver a usuarios</a>
        </dentapp-state>
      } @else if (estado() === 'error') {
        <dentapp-state kind="error" [message]="error()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      } @else {
        <mat-card appearance="outlined" class="tarjeta">
          <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
            @if (resumen()) { <dentapp-aviso kind="error" rol="alert">{{ resumen() }}</dentapp-aviso> }
            @if (conflicto()) {
              <dentapp-aviso kind="warning" rol="alert">
                Otra persona modificó este usuario mientras lo editabas.
                <button mat-button type="button" (click)="cargar()">Cargar los datos nuevos</button>
              </dentapp-aviso>
            }
            <dentapp-campo etiqueta="Nombre completo" [maxlength]="120" autocapitalize="words" [control]="form.controls.nombre" [errores]="{ required: 'Escribe el nombre completo.' }" />
            <dentapp-campo etiqueta="Correo (con el que iniciará sesión)" tipo="email" inputmode="email" [maxlength]="254" [control]="form.controls.correo"
              [errores]="{ required: 'Escribe el correo.', formato: 'Revisa el correo: parece incompleto.' }" />
            @if (cambiaCorreo()) { <p class="texto-suave" role="status">Cambiará el correo con el que esta persona inicia sesión.</p> }

            <mat-form-field appearance="outline">
              <mat-label>Rol</mat-label>
              <mat-select [formControl]="form.controls.rol" (selectionChange)="alCambiarRol()">
                @for (r of rolesDisponibles(); track r) { <mat-option [value]="r">{{ nombreRol(r) }}</mat-option> }
              </mat-select>
              @if (rolFijo()) { <mat-hint>{{ editando ? 'No puedes cambiar tu propio rol.' : 'Como encargada puedes crear asistentes.' }}</mat-hint> }
              <mat-error>Elige un rol.</mat-error>
            </mat-form-field>
            @if (cambiaRol()) { <p class="texto-suave" role="status">Al cambiar el rol se cerrarán las sesiones de esta persona.</p> }

            @if (esDoctor()) {
              <dentapp-campo etiqueta="Número de colegiado" [maxlength]="40" [control]="form.controls.colegiado" [errores]="{ required: 'El número de colegiado es obligatorio para un doctor.' }" />
            }
            @if (!editando) {
              <p class="texto-suave">Al guardar recibirás una contraseña temporal para entregársela a la persona. Deberá cambiarla y configurar su verificación en dos pasos al entrar.</p>
            }
            <div class="fila-acciones">
              <button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear usuario' }}</button>
              <a mat-button routerLink="/administracion/usuarios">Cancelar</a>
            </div>
          </form>
        </mat-card>
      }
    </div>
  `,
})
export class UsuarioForm {
  private readonly usuarios = inject(UsuariosService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly dialogo = inject(MatDialog);
  private readonly snack = inject(MatSnackBar);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly editando = this.id !== null;
  protected readonly estado = signal<'cargando' | 'listo' | 'error' | 'no-encontrado'>(this.editando ? 'cargando' : 'listo');
  protected readonly error = signal('');
  protected readonly resumen = signal<string | null>(null);
  protected readonly conflicto = signal(false);
  protected readonly enCurso = signal(false);
  private original: UsuarioDto | null = null;

  private readonly miRol = computed(() => this.auth.usuario()?.rol);
  private readonly esYo = () => this.editando && this.id === this.auth.usuario()?.id;
  protected readonly rolesDisponibles = computed<Rol[]>(() =>
    this.miRol() === 'DOCTOR' ? ['DOCTOR', 'ASISTENTE_ENCARGADA', 'ASISTENTE'] : ['ASISTENTE'],
  );
  protected readonly rolFijo = () => (this.miRol() !== 'DOCTOR' && !this.editando) || this.esYo();

  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: ['', [Validators.required, Validators.maxLength(120)]],
    correo: ['', [Validators.required, correoOk, Validators.maxLength(254)]],
    rol: ['' as Rol | '', [Validators.required]],
    colegiado: ['', [Validators.maxLength(40)]],
  });
  // El valor de rol se refleja en una señal para mostrar u ocultar el colegiado.
  private readonly rolActual = signal<Rol | ''>('');
  protected readonly esDoctor = computed(() => this.rolActual() === 'DOCTOR');
  protected readonly cambiaRol = computed(() => this.editando && !!this.original && this.rolActual() !== this.original.rol);
  protected readonly correoActual = signal('');
  protected readonly cambiaCorreo = computed(
    () => this.editando && !!this.original && this.correoActual().trim().toLowerCase() !== this.original.correo,
  );

  constructor() {
    this.form.controls.correo.valueChanges.subscribe((v) => this.correoActual.set(v));
    if (this.editando) void this.cargar();
    else if (this.miRol() !== 'DOCTOR') this.fijarRol('ASISTENTE');
  }

  protected nombreRol = (r: Rol) => NOMBRE_ROL[r];

  private fijarRol(r: Rol | ''): void {
    if (this.rolFijo()) this.form.controls.rol.disable();
    this.form.controls.rol.setValue(r);
    this.rolActual.set(r);
    this.actualizarColegiado();
  }

  protected alCambiarRol(): void {
    this.rolActual.set(this.form.controls.rol.value);
    this.actualizarColegiado();
  }

  private actualizarColegiado(): void {
    const c = this.form.controls.colegiado;
    c.setValidators(this.esDoctor() ? [Validators.required, Validators.maxLength(40)] : [Validators.maxLength(40)]);
    c.updateValueAndValidity();
  }

  protected async cargar(): Promise<void> {
    if (!this.id) return;
    this.estado.set('cargando');
    this.conflicto.set(false);
    try {
      const u = await this.usuarios.obtener(this.id);
      this.original = u;
      this.form.setValue({ nombre: u.nombre, correo: u.correo, rol: u.rol, colegiado: u.colegiado ?? '' });
      this.correoActual.set(u.correo);
      this.fijarRol(u.rol);
      this.estado.set('listo');
    } catch (e) {
      if (leerError(e).status === 404) this.estado.set('no-encontrado');
      else {
        this.error.set(mensajeError(e));
        this.estado.set('error');
      }
    }
  }

  protected async guardar(): Promise<void> {
    if (this.enCurso()) return;
    this.resumen.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.resumen.set(this.contarInvalidos());
      const r = this.raiz();
      if (r) enfocarPrimerInvalido(r.nativeElement);
      return;
    }
    const v = this.form.getRawValue();
    const nombre = v.nombre.trim();
    const correo = v.correo.trim().toLowerCase();
    if (!nombre) {
      this.form.controls.nombre.setValue('');
      return;
    }
    const rol = v.rol as Rol;
    const colegiado = v.colegiado.trim();
    this.enCurso.set(true);
    try {
      if (this.editando) await this.guardarEdicion(nombre, correo, rol, colegiado);
      else await this.crear(nombre, correo, rol, colegiado);
    } catch (e) {
      this.mostrarError(e);
    } finally {
      this.enCurso.set(false);
    }
  }

  private contarInvalidos(): string {
    const n = Object.values(this.form.controls).filter((c) => c.invalid).length;
    return `Revisa ${n} ${n === 1 ? 'campo' : 'campos'}.`;
  }

  private async crear(nombre: string, correo: string, rol: Rol, colegiado: string): Promise<void> {
    const r = await this.usuarios.crear({ nombre, correo, rol, ...(rol === 'DOCTOR' ? { colegiado } : {}) });
    const ref = this.dialogo.open(PasswordTemporalDialogo, {
      disableClose: true,
      maxWidth: '520px',
      data: { nombre: r.usuario.nombre, password: r.passwordTemporal, venceEn: r.passwordTemporalExpiraEn },
    });
    await firstValueFrom(ref.afterClosed());
    this.snack.open('Usuario creado.', undefined, { duration: 5000 });
    await this.router.navigate(['/administracion/usuarios']);
  }

  private async guardarEdicion(nombre: string, correo: string, rol: Rol, colegiado: string): Promise<void> {
    const o = this.original!;
    const cambios: CambiosUsuario = { version: o.version };
    if (nombre !== o.nombre) cambios.nombre = nombre;
    if (correo !== o.correo) cambios.correo = correo;
    if (rol !== o.rol) cambios.rol = rol;
    if (rol === 'DOCTOR' && colegiado !== (o.colegiado ?? '')) cambios.colegiado = colegiado;
    if (Object.keys(cambios).length === 1) {
      this.snack.open('No hay cambios para guardar.', undefined, { duration: 5000 });
      return;
    }
    if (cambios.rol && (rol === 'DOCTOR' || o.rol === 'DOCTOR')) {
      const ok = await this.confirmarCambioRol(o.nombre, rol);
      if (!ok) return;
    }
    // Una persona edita su propio nombre por /usuarios/me (el rol y el correo no se cambian a sí mismos).
    if (this.esYo() && !cambios.correo && !cambios.rol && !cambios.colegiado) await this.usuarios.actualizarMe(nombre, o.version);
    else await this.usuarios.editar(o.id, cambios);
    if (this.esYo()) await this.auth.recargarUsuario();
    this.snack.open('Cambios guardados.', undefined, { duration: 5000 });
    await this.router.navigate(['/administracion/usuarios']);
  }

  private confirmarCambioRol(nombre: string, rol: Rol): Promise<boolean> {
    return firstValueFrom(
      this.dialogo
        .open(Confirmar, {
          maxWidth: '480px',
          data: {
            titulo: `¿Cambiar el rol de ${nombre} a ${NOMBRE_ROL[rol]}?`,
            cuerpo: 'Se cerrarán sus sesiones.',
            accion: 'Cambiar rol',
            ejecutar: async () => true,
          },
        })
        .afterClosed(),
    ).then((r) => r === true);
  }

  private mostrarError(e: unknown): void {
    const f = this.form.controls;
    const { codigo } = leerError(e);
    if (codigo === 'CORREO_REGISTRADO') {
      f.correo.setErrors({ api: mensajeError(e) });
      f.correo.markAsTouched();
      this.raiz()?.nativeElement.querySelector<HTMLElement>('input[type=email]')?.focus();
    } else if (codigo === 'COLEGIADO_REQUERIDO') {
      f.colegiado.setErrors({ api: mensajeError(e) });
      f.colegiado.markAsTouched();
    } else if (codigo === 'VERSION') {
      this.conflicto.set(true);
    } else if (leerError(e).tiempoAgotado && !this.editando) {
      this.resumen.set('No pudimos confirmar si se creó. Revisa la lista de usuarios antes de intentarlo otra vez.');
    } else if (leerError(e).status === 404) {
      this.estado.set('no-encontrado');
    } else {
      this.resumen.set(mensajeError(e));
    }
  }
}
