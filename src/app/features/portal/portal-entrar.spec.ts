import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { TEXTO_CREDENCIALES } from '../../core/portal/portal-errores';
import { enviar, errorPortal, escribir, sesionFalsa, texto } from '../../../testing/portal';
import { PortalEntrar } from './portal-entrar';

describe('PortalEntrar', () => {
  let fixture: ComponentFixture<PortalEntrar>;
  let sesion: ReturnType<typeof sesionFalsa>;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    sesion = sesionFalsa();
    TestBed.configureTestingModule({ imports: [PortalEntrar], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }] });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PortalEntrar);
    fixture.detectChanges();
  });

  const llenar = (id = '55551234', pass = 'clave-larga-123') => {
    escribir(fixture, 0, id);
    escribir(fixture, 1, pass);
  };
  const completar = async () => {
    enviar(fixture);
    await fixture.whenStable();
    fixture.detectChanges();
  };

  it('campos vacíos: no llama al servidor y pide los datos', async () => {
    await completar();
    expect(sesion.login).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Escribe tu celular o tu correo.');
  });

  it('un 401 da siempre el mismo texto y limpia la contraseña sin revelar nada', async () => {
    sesion.login.mockRejectedValue(errorPortal(401, 'CREDENCIALES_INVALIDAS'));
    llenar();
    await completar();
    expect(texto(fixture)).toContain(TEXTO_CREDENCIALES);
    expect(texto(fixture)).not.toContain('bloqueada');
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('input')[1].value).toBe('');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('429 sin Retry-After: botón deshabilitado con 30 s de espera', async () => {
    sesion.login.mockRejectedValue(errorPortal(429));
    llenar();
    await completar();
    const boton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type=submit]')!;
    expect(boton.disabled).toBe(true);
    expect(boton.textContent).toContain('Espera 30 s');
  });

  it('sin red muestra el texto de conexión', async () => {
    sesion.login.mockRejectedValue(errorPortal(0));
    llenar();
    await completar();
    expect(texto(fixture)).toContain('Necesitas conexión a internet');
  });

  it('éxito: va al inicio del portal; con contraseña temporal, al cambio obligatorio', async () => {
    sesion.login.mockResolvedValue(undefined);
    llenar();
    await completar();
    expect(navigate).toHaveBeenCalledWith(['/portal']);

    sesion.debeCambiarPassword.set(true);
    llenar();
    await completar();
    expect(navigate).toHaveBeenLastCalledWith(['/portal/cambiar-password']);
  });

  it('muestra el aviso de la sesión anterior y ofrece reintentar el cierre si quedó pendiente', () => {
    sesion.aviso.set('No se pudo cerrar la sesión en el servidor.');
    sesion.salidaPendiente.set(true);
    fixture.detectChanges();
    expect(texto(fixture)).toContain('No se pudo cerrar la sesión');
    expect(texto(fixture)).toContain('Reintentar cierre de sesión');
  });
});
