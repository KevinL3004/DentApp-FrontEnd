import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { AuthService } from '../../core/auth/auth.service';
import { errorHttp } from '../../../testing/expediente';
import { asentar, boton, textoDe } from '../../../testing/portal-admin';
import { PortalAdminService } from '../../core/portal-admin/portal-admin.service';
import { Component, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { PasswordTemporalPortalDialogo, configPasswordTemporal } from './password-temporal-portal';

@Component({ template: '' })
class Vacia {}

const CLAVE = 'Zk7-Mq2-Xp9-Ab4';

describe('PasswordTemporalPortalDialogo (A3)', () => {
  const api = { passwordTemporal: vi.fn() };
  let fixture: ComponentFixture<PasswordTemporalPortalDialogo>;
  const el = () => fixture.nativeElement as HTMLElement;
  const escribir = (i: number, v: string) => {
    const c = el().querySelectorAll<HTMLInputElement>('input:not([type=radio])')[i];
    c.value = v;
    c.dispatchEvent(new Event('input'));
  };
  const metodo = (i: number) => {
    el().querySelectorAll<HTMLInputElement>('mat-radio-button input')[i].click();
    fixture.detectChanges();
  };
  const generar = async () => {
    el().querySelector('form')!.dispatchEvent(new Event('submit'));
    await asentar(fixture);
  };

  beforeEach(() => {
    api.passwordTemporal.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [PasswordTemporalPortalDialogo],
      providers: [{ provide: PortalAdminService, useValue: api }, { provide: MAT_DIALOG_DATA, useValue: { cuentaId: 'cta-1' } }, { provide: MatDialogRef, useValue: { close: vi.fn() } }, { provide: AuthService, useValue: { usuario: signal({ id: 'u1' }) } }],
    });
    fixture = TestBed.createComponent(PasswordTemporalPortalDialogo);
    fixture.detectChanges();
  });

  it('sin método de verificación no genera nada', async () => {
    await generar();
    expect(api.passwordTemporal).not.toHaveBeenCalled();
    expect(textoDe(el())).toContain('Indica cómo verificaste la identidad.');
  });

  it('genera con el método elegido, muestra la clave una vez y no la deja en storage ni en el DOM oculto', async () => {
    api.passwordTemporal.mockResolvedValue({ passwordTemporal: CLAVE, expiraEn: '2027-01-12T15:00:00.000Z' });
    metodo(1);
    await generar();
    expect(api.passwordTemporal).toHaveBeenCalledWith('cta-1', 'PRESENCIAL_DPI', {});
    expect(textoDe(el())).toContain(CLAVE);
    expect(textoDe(el())).toContain('No se volverá a mostrar.');
    expect(JSON.stringify({ ...localStorage })).not.toContain(CLAVE);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(CLAVE);
    expect(el().querySelector('[aria-live]')?.textContent ?? '').not.toContain(CLAVE);
  });

  it('al destruir el diálogo la clave se borra de la señal', async () => {
    api.passwordTemporal.mockResolvedValue({ passwordTemporal: CLAVE, expiraEn: '2027-01-12T15:00:00.000Z' });
    metodo(0);
    await generar();
    const comp = fixture.componentInstance as unknown as { clave(): string };
    expect(comp.clave()).toBe(CLAVE);
    fixture.destroy();
    expect(comp.clave()).toBe('');
  });

  it('no escribe la clave en la consola', async () => {
    const espias = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
    api.passwordTemporal.mockResolvedValue({ passwordTemporal: CLAVE, expiraEn: '2027-01-12T15:00:00.000Z' });
    metodo(0);
    await generar();
    for (const e of espias) expect(JSON.stringify(e.mock.calls)).not.toContain(CLAVE);
    espias.forEach((e) => e.mockRestore());
  });

  it('envía las correcciones opcionales de celular (+502) y correo', async () => {
    api.passwordTemporal.mockResolvedValue({ passwordTemporal: CLAVE, expiraEn: '2027-01-12T15:00:00.000Z' });
    metodo(0);
    escribir(0, '5555-1234');
    escribir(1, 'ana@correo.com');
    await generar();
    expect(api.passwordTemporal).toHaveBeenCalledWith('cta-1', 'LLAMADA_NUMERO_FICHA', { celular: '+50255551234', correo: 'ana@correo.com' });
  });

  it('celular o correo inválidos no se envían', async () => {
    metodo(0);
    escribir(0, '123');
    await generar();
    expect(textoDe(el())).toContain('El celular debe tener 8 dígitos.');
    escribir(0, '');
    escribir(1, 'no-es-correo');
    await generar();
    expect(textoDe(el())).toContain('Escribe un correo válido.');
    expect(api.passwordTemporal).not.toHaveBeenCalled();
  });

  it.each([
    [403, undefined, 'Tu rol no permite esta acción.'],
    [404, undefined, 'No encontramos esta información.'],
    [409, 'CAMBIO_PASSWORD_PENDIENTE', 'La persona aún no cambia su contraseña temporal.'],
    [422, 'IDENTIFICADOR_NO_DISPONIBLE', 'Ese celular o correo no está disponible.'],
    [500, undefined, 'No se pudo completar. Inténtalo de nuevo.'],
    [0, undefined, 'Necesitas conexión a internet'],
  ])('error %s %s: muestra el texto, no muestra clave y permite reintentar', async (status, codigo, texto) => {
    api.passwordTemporal.mockRejectedValueOnce(errorHttp(status, codigo));
    metodo(0);
    await generar();
    expect(textoDe(el())).toContain(texto);
    expect(el().querySelector('.clave')).toBeNull();
    expect(boton(el(), 'Generar contraseña temporal')!.disabled).toBe(false);
  });

  it('429: texto del límite por hora y botón bloqueado 30 s', async () => {
    api.passwordTemporal.mockRejectedValueOnce(errorHttp(429));
    metodo(0);
    await generar();
    expect(textoDe(el())).toContain('Llegaste al límite de acciones de acceso por hora. Se avisó al doctor.');
    expect(boton(el(), 'Generar contraseña temporal')!.disabled).toBe(true);
    await generar();
    expect(api.passwordTemporal).toHaveBeenCalledTimes(1);
  });

  it('avisa de borrar el portapapeles tras entregar la contraseña', async () => {
    api.passwordTemporal.mockResolvedValue({ passwordTemporal: CLAVE, expiraEn: '2027-01-12T15:00:00.000Z' });
    metodo(0);
    await generar();
    expect(textoDe(el())).toContain('borra el portapapeles');
  });
});

describe('PasswordTemporalPortalDialogo: cierre al navegar (cierre de sesión)', () => {
  it('con la configuración real, el diálogo se cierra al cambiar de ruta y la clave no sobrevive', async () => {
    TestBed.resetTestingModule();
    const api = { passwordTemporal: vi.fn().mockResolvedValue({ passwordTemporal: CLAVE, expiraEn: '2027-01-12T15:00:00.000Z' }) };
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'a', component: Vacia }, { path: 'login', component: Vacia }]), { provide: PortalAdminService, useValue: api }, { provide: AuthService, useValue: { usuario: signal({ id: 'u1' }) } }],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/a');
    const dialogo = TestBed.inject(MatDialog);
    const ref = dialogo.open(PasswordTemporalPortalDialogo, configPasswordTemporal('cta-1'));
    expect(dialogo.openDialogs).toHaveLength(1);
    expect(configPasswordTemporal('cta-1').closeOnNavigation).toBe(true);
    expect(ref.getState()).toBe(MatDialogState.OPEN);
    await router.navigateByUrl('/login');
    await new Promise((r) => setTimeout(r, 50));
    expect(ref.getState()).not.toBe(MatDialogState.OPEN);
    expect((ref.componentInstance as unknown as { clave(): string }).clave()).toBe('');
  });

  it('al cerrar sesión (usuario = null) el diálogo se cierra aunque no haya navegación', async () => {
    TestBed.resetTestingModule();
    const usuario = signal<{ id: string } | null>({ id: 'u1' });
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PortalAdminService, useValue: {} }, { provide: AuthService, useValue: { usuario } }] });
    const dialogo = TestBed.inject(MatDialog);
    const ref = dialogo.open(PasswordTemporalPortalDialogo, configPasswordTemporal('cta-1'));
    await new Promise((r) => setTimeout(r));
    expect(ref.getState()).toBe(MatDialogState.OPEN);
    usuario.set(null);
    TestBed.tick();
    await new Promise((r) => setTimeout(r, 50));
    expect(ref.getState()).not.toBe(MatDialogState.OPEN);
  });
});
