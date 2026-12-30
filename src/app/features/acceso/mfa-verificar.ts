import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormGroupDirective, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Aviso } from '../../shared/aviso/aviso';
import { Campo } from '../../shared/campo/campo';
import { RecordarDispositivo } from '../../shared/recordar-dispositivo/recordar-dispositivo';
import { enfocarPrimerInvalido, limpiarCodigo } from '../../shared/util/formularios';
import { manejarErrorMfa } from './errores-mfa';

const recuperacionCompleta = (c: { value: string }) =>
  c.value.replace(/[\s-]/g, '').length >= 16 ? null : { corto: true };

@Component({
  selector: 'dentapp-mfa-verificar',
  imports: [ReactiveFormsModule, MatCardModule, MatButtonModule, MatProgressBarModule, Campo, Aviso, RecordarDispositivo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="acceso">
      <p class="acceso__marca" aria-hidden="true">Dent<span>App</span></p>
      <mat-card appearance="outlined" class="acceso__tarjeta">
        @if (!recuperacion()) {
          <h1 class="titulo" tabindex="-1">Verifica que eres tú</h1>
          <p class="texto-suave">Abre tu app autenticadora y escribe el código de 6 dígitos de DentApp.</p>
        } @else {
          <h1 class="titulo" tabindex="-1">Usa un código de recuperación</h1>
          <p class="texto-suave">Cada código sirve una sola vez. Después de entrar, pide que te restablezcan la verificación.</p>
        }
        <form class="pila" [formGroup]="form" (ngSubmit)="verificar()" novalidate #formulario>
          @if (error()) { <dentapp-aviso kind="error" rol="alert">{{ error() }}</dentapp-aviso> }
          @if (!recuperacion()) {
            <dentapp-campo
              etiqueta="Código de 6 dígitos"
              autocomplete="one-time-code"
              inputmode="numeric"
              [autofoco]="true"
              [mono]="true"
              [soloLectura]="enCurso()"
              [control]="form.controls.codigo"
              [errores]="{ required: msgCodigo, pattern: msgCodigo }"
            />
          } @else {
            <dentapp-campo
              etiqueta="Código de recuperación"
              autocomplete="off"
              autocapitalize="characters"
              ayuda="Ejemplo: 7K2M-9QXD-4PTR-8VWB. Sirve con o sin guiones."
              [maxlength]="40"
              [autofoco]="true"
              [mono]="true"
              [soloLectura]="enCurso()"
              [control]="form.controls.recuperacion"
              [errores]="{ required: msgRecuperacion, corto: msgRecuperacion }"
            />
          }
          <dentapp-recordar-dispositivo [(marcada)]="recordar" />
          @if (enCurso()) { <mat-progress-bar mode="indeterminate" aria-label="Verificando" /> }
          <button mat-flat-button type="submit" class="btn-ancho" [attr.aria-disabled]="enCurso()">{{ enCurso() ? 'Verificando…' : 'Verificar' }}</button>
          <button mat-button type="button" (click)="alternar()">
            {{ recuperacion() ? 'Volver al código de 6 dígitos' : 'Usar un código de recuperación' }}
          </button>
          <button mat-button type="button" (click)="volver()">Volver a iniciar sesión</button>
        </form>
      </mat-card>
    </div>
  `,
})
export class MfaVerificar {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly raiz = viewChild.required<ElementRef<HTMLElement>>('formulario');
  private readonly directiva = viewChild.required(FormGroupDirective);

  protected readonly msgCodigo = 'Escribe los 6 dígitos que muestra tu app.';
  protected readonly msgRecuperacion = 'Escribe el código de recuperación completo.';
  protected readonly recuperacion = signal(false);
  protected readonly recordar = signal(true);
  protected readonly enCurso = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    codigo: ['', [Validators.required, Validators.pattern(/^\d{6}$/)]],
    recuperacion: ['', [Validators.required, recuperacionCompleta]],
  });

  constructor() {
    limpiarCodigo(this.form.controls.codigo);
  }

  protected alternar(): void {
    this.recuperacion.update((v) => !v);
    this.error.set(null);
    this.directiva().resetForm();
    this.enfocarCampo();
  }

  protected volver(): void {
    this.auth.volverAlLogin();
  }

  private enfocarCampo(): void {
    setTimeout(() => this.raiz().nativeElement.querySelector<HTMLElement>('input')?.focus());
  }

  protected async verificar(): Promise<void> {
    if (this.enCurso()) return;
    const modoRecuperacion = this.recuperacion();
    const control = modoRecuperacion ? this.form.controls.recuperacion : this.form.controls.codigo;
    control.markAsTouched();
    if (control.invalid) {
      enfocarPrimerInvalido(this.raiz().nativeElement);
      return;
    }
    this.enCurso.set(true);
    this.error.set(null);
    try {
      await this.auth.verificarMfa(
        modoRecuperacion
          ? { codigoRecuperacion: control.value.trim().toUpperCase() }
          : { codigo: control.value },
        this.recordar(),
      );
      await this.router.navigateByUrl(this.auth.destinoPostLogin());
    } catch (e) {
      const r = manejarErrorMfa(e, this.auth);
      if (r.tipo === 'codigo') {
        this.error.set(
          modoRecuperacion
            ? 'Ese código de recuperación no es válido o ya se usó.'
            : 'El código no es correcto. Prueba con el que muestra tu app ahora.',
        );
        // resetForm limpia también el estado "enviado": si no, además del aviso saldría "Escribe los 6 dígitos".
        this.directiva().resetForm();
        this.enfocarCampo();
      } else if (r.tipo === 'mensaje') {
        this.error.set(r.texto);
      }
    } finally {
      this.enCurso.set(false);
    }
  }
}
