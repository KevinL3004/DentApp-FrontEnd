import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Router, provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { TemaService } from '../../core/tema/tema.service';
import { clic, enviar, errorPortal, escribir, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalEliminarDialogo, PortalMiCuenta } from './portal-mi-cuenta';

const sesiones = [
  { id: 's1', cliente: 'WEB', dispositivoNombre: 'Chrome en Mac', creadoEn: '2026-12-25T10:00:00Z', ultimaActividadEn: '2026-12-25T11:00:00Z', actual: true },
  { id: 's2', cliente: 'MOVIL', dispositivoNombre: 'Pixel', creadoEn: '2026-12-24T10:00:00Z', ultimaActividadEn: '2026-12-24T11:00:00Z', actual: false },
];

describe('PortalMiCuenta', () => {
  let fixture: ComponentFixture<PortalMiCuenta>;
  let sesion: ReturnType<typeof sesionFalsa>;
  let servicio: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    localStorage.clear();
    sesion = sesionFalsa();
    servicio = {
      sesiones: vi.fn().mockResolvedValue(sesiones),
      cerrarSesionRemota: vi.fn().mockResolvedValue(undefined),
      actualizarCuenta: vi.fn(),
      eliminarCuenta: vi.fn(),
    };
    TestBed.configureTestingModule({ imports: [PortalMiCuenta], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }, { provide: PortalService, useValue: servicio }] });
    fixture = TestBed.createComponent(PortalMiCuenta);
    fixture.detectChanges();
    await esperar(fixture);
  });

  it('lista las sesiones: la actual sin botón de cerrar y las otras con nombre accesible', () => {
    expect(texto(fixture)).toContain('Esta sesión');
    const cerrar = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button[aria-label^="Cerrar la sesión de"]');
    expect(cerrar).toHaveLength(1);
    expect(cerrar[0].getAttribute('aria-label')).toBe('Cerrar la sesión de Pixel');
  });

  it('cerrar una sesión remota la revoca y recarga la lista', async () => {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('button[aria-label^="Cerrar la sesión de"]')!.click();
    await esperar(fixture);
    expect(servicio['cerrarSesionRemota']).toHaveBeenCalledWith('s2');
    expect(servicio['sesiones']).toHaveBeenCalledTimes(2);
  });

  it('cerrar sesión en todos los dispositivos', () => {
    clic(fixture, 'Cerrar sesión en todos los dispositivos');
    expect(sesion.cerrarSesion).toHaveBeenCalledWith(true);
    clic(fixture, 'Cerrar sesión');
  });

  it('cambiar el tema es inmediato y solo local (nunca va al servidor)', async () => {
    const tema = TestBed.inject(TemaService);
    (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('mat-radio-button input')[2].click();
    await esperar(fixture, 1);
    expect(tema.preferencia()).toBe('oscuro');
    expect(localStorage.getItem('dentapp.tema')).toBe('oscuro');
  });

  describe('datos de acceso', () => {
    // Campos del formulario de acceso, en orden: celular, correo, contraseña actual (el primero de la página es del de acceso).
    const llenar = (celular: string, correo: string, pass: string) => {
      escribir(fixture, 0, celular);
      escribir(fixture, 1, correo);
      escribir(fixture, 2, pass);
    };
    const enviarAcceso = async () => {
      (fixture.nativeElement as HTMLElement).querySelectorAll('form')[0].dispatchEvent(new Event('submit'));
      await esperar(fixture);
    };

    it('sin ningún cambio no llama al servidor', async () => {
      llenar('', '', 'clave-larga-123');
      await enviarAcceso();
      expect(servicio['actualizarCuenta']).not.toHaveBeenCalled();
      expect(texto(fixture)).toContain('Escribe el celular o el correo que quieres cambiar.');
    });

    it('envía el celular con +502 y la contraseña actual, y recarga la cuenta', async () => {
      servicio['actualizarCuenta'].mockResolvedValue({});
      llenar('5555 9999', '', 'clave-larga-123');
      await enviarAcceso();
      expect(servicio['actualizarCuenta']).toHaveBeenCalledWith('clave-larga-123', { celular: '+50255559999' });
      expect(sesion.cargarCuenta).toHaveBeenCalled();
      expect(texto(fixture)).toContain('Datos de acceso actualizados.');
    });

    it('un 401 PASSWORD_ACTUAL_INCORRECTA solo marca el campo: no cierra ni expira la sesión', async () => {
      servicio['actualizarCuenta'].mockRejectedValue(errorPortal(401, 'PASSWORD_ACTUAL_INCORRECTA'));
      llenar('', 'nuevo@correo.test', 'equivocada-123');
      await enviarAcceso();
      expect(texto(fixture)).toContain('La contraseña actual no es correcta.');
      expect(sesion.cerrarSesion).not.toHaveBeenCalled();
      expect(sesion.expirar).not.toHaveBeenCalled();
    });

    it('IDENTIFICADOR_NO_DISPONIBLE da un texto que no revela de quién es el dato; 429 espera 30 s', async () => {
      servicio['actualizarCuenta'].mockRejectedValueOnce(errorPortal(409, 'IDENTIFICADOR_NO_DISPONIBLE'));
      llenar('', 'otro@correo.test', 'clave-larga-123');
      await enviarAcceso();
      expect(texto(fixture)).toContain('Ese celular o correo no está disponible.');
      servicio['actualizarCuenta'].mockRejectedValueOnce(errorPortal(429));
      escribir(fixture, 2, 'clave-larga-123');
      await enviarAcceso();
      expect(texto(fixture)).toContain('Espera 30 s');
    });
  });

  it('eliminar la cuenta abre un diálogo que pide la contraseña', async () => {
    const dialogo = TestBed.inject(MatDialog);
    const abrir = vi.spyOn(dialogo, 'open');
    clic(fixture, 'Eliminar mi cuenta');
    expect(abrir).toHaveBeenCalledWith(PortalEliminarDialogo, expect.anything());
    abrir.mockRestore();
    dialogo.closeAll();
  });
});

describe('PortalEliminarDialogo', () => {
  let sesion: ReturnType<typeof sesionFalsa>;
  const servicio = { eliminarCuenta: vi.fn() };
  const ref = { close: vi.fn(), disableClose: false };
  let fixture: ComponentFixture<PortalEliminarDialogo>;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    sesion = sesionFalsa();
    servicio.eliminarCuenta.mockReset();
    ref.close.mockReset();
    const { MatDialogRef } = await import('@angular/material/dialog');
    TestBed.configureTestingModule({
      imports: [PortalEliminarDialogo],
      providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }, { provide: PortalService, useValue: servicio }, { provide: MatDialogRef, useValue: ref }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PortalEliminarDialogo);
    fixture.detectChanges();
  });

  it('sin contraseña no llama al servidor', async () => {
    enviar(fixture);
    await esperar(fixture, 1);
    expect(servicio.eliminarCuenta).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Escribe tu contraseña para confirmar.');
  });

  it('contraseña incorrecta (401): solo marca el campo y no cierra la sesión', async () => {
    servicio.eliminarCuenta.mockRejectedValue(errorPortal(401, 'PASSWORD_ACTUAL_INCORRECTA'));
    escribir(fixture, 0, 'equivocada-123');
    enviar(fixture);
    await esperar(fixture);
    expect(texto(fixture)).toContain('La contraseña no es correcta.');
    expect(sesion.cuentaEliminada).not.toHaveBeenCalled();
    expect(sesion.cerrarSesion).not.toHaveBeenCalled();
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('éxito: limpia la sesión local y muestra la pantalla neutra', async () => {
    servicio.eliminarCuenta.mockResolvedValue(undefined);
    escribir(fixture, 0, 'clave-larga-123');
    enviar(fixture);
    await esperar(fixture);
    expect(servicio.eliminarCuenta).toHaveBeenCalledWith('clave-larga-123');
    expect(sesion.cuentaEliminada).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/portal/cuenta-eliminada']);
  });
});
