import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AuthService } from '../../core/auth/auth.service';
import { NOMBRE_ROL } from '../../core/auth/auth.models';
import { leerError, mensajeError } from '../../core/http/api-error';
import { UsuarioDto } from '../../core/usuarios/usuarios.models';
import { UsuariosService } from '../../core/usuarios/usuarios.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { State } from '../../shared/state/state';
import { enfocarPrimerInvalido } from '../../shared/util/formularios';

@Component({
  selector: 'dentapp-mis-datos',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, Campo, Aviso, State],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `dl { display: grid; grid-template-columns: max-content 1fr; gap: var(--dentapp-space-2) var(--dentapp-space-4); margin: 0 0 var(--dentapp-space-4); } dt { color: var(--dentapp-ink-muted); } dd { margin: 0; overflow-wrap: anywhere; } .tarjeta { padding: var(--dentapp-space-4); }`,
  template: `
    <div class="pagina--estrecha">
      <h1 class="titulo" tabindex="-1">Mis datos</h1>
      @if (estado() === 'cargando') {
        <dentapp-state kind="loading" message="Cargando…" />
      } @else if (estado() === 'error') {
        <dentapp-state kind="error" [message]="error()"><button mat-stroked-button type="button" (click)="cargar()">Reintentar</button></dentapp-state>
      } @else {
        <mat-card appearance="outlined" class="tarjeta">
          <form class="pila" [formGroup]="form" (ngSubmit)="guardar()" novalidate #formulario>
            @if (exito()) { <dentapp-aviso kind="success" rol="status">Nombre actualizado.</dentapp-aviso> }
            @if (aviso()) { <dentapp-aviso kind="error" rol="alert">{{ aviso() }}</dentapp-aviso> }
            <dentapp-campo etiqueta="Nombre completo" autocomplete="name" [maxlength]="120" [control]="form.controls.nombre" [errores]="{ required: 'Escribe tu nombre.' }" />
            <dl>
              <dt>Correo</dt><dd>{{ usuario()?.correo }}</dd>
              <dt>Rol</dt><dd>{{ rol() }}</dd>
              @if (usuario()?.colegiado) { <dt>Colegiado</dt><dd>{{ usuario()?.colegiado }}</dd> }
            </dl>
            <div><button mat-flat-button type="submit" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Guardando…' : 'Guardar' }}</button></div>
          </form>
        </mat-card>
      }
    </div>
  `,
})
export class MisDatos {
  private readonly usuarios = inject(UsuariosService);
  private readonly auth = inject(AuthService);
  private readonly raiz = viewChild<ElementRef<HTMLElement>>('formulario');

  protected readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');
  protected readonly error = signal('');
  protected readonly usuario = signal<UsuarioDto | null>(null);
  protected readonly enCurso = signal(false);
  protected readonly exito = signal(false);
  protected readonly aviso = signal<string | null>(null);
  protected readonly form = inject(NonNullableFormBuilder).group({ nombre: ['', [Validators.required, Validators.maxLength(120)]] });

  constructor() {
    void this.cargar();
  }

  protected rol(): string {
    const u = this.usuario();
    return u ? NOMBRE_ROL[u.rol] : '';
  }

  protected async cargar(): Promise<void> {
    this.estado.set('cargando');
    try {
      const u = await this.usuarios.me();
      this.usuario.set(u);
      this.form.setValue({ nombre: u.nombre });
      this.estado.set('listo');
    } catch (e) {
      this.error.set(mensajeError(e));
      this.estado.set('error');
    }
  }

  protected async guardar(): Promise<void> {
    const u = this.usuario();
    if (this.enCurso() || !u) return;
    this.form.markAllAsTouched();
    this.exito.set(false);
    this.aviso.set(null);
    const nombre = this.form.controls.nombre.value.trim();
    if (!nombre) this.form.controls.nombre.setValue('');
    if (this.form.invalid || !nombre) {
      const r = this.raiz();
      if (r) enfocarPrimerInvalido(r.nativeElement);
      return;
    }
    this.enCurso.set(true);
    try {
      const actualizado = await this.usuarios.actualizarMe(nombre, u.version);
      this.usuario.set(actualizado);
      this.form.setValue({ nombre: actualizado.nombre });
      await this.auth.recargarUsuario();
      this.exito.set(true);
    } catch (e) {
      this.aviso.set(mensajeError(e));
      if (leerError(e).codigo === 'VERSION') await this.cargar();
    } finally {
      this.enCurso.set(false);
    }
  }
}
