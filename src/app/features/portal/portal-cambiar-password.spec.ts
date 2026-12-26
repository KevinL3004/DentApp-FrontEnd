import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { enviar, errorPortal, escribir, sesionFalsa, texto } from '../../../testing/portal';
import { PortalCambiarPassword } from './portal-cambiar-password';

describe('PortalCambiarPassword', () => {
  let sesion: ReturnType<typeof sesionFalsa>;
  let navigate: ReturnType<typeof vi.spyOn>;

  function crear(obligatorio: boolean): ComponentFixture<PortalCambiarPassword> {
    sesion = sesionFalsa();
    TestBed.configureTestingModule({
      imports: [PortalCambiarPassword],
      providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesion }, { provide: ActivatedRoute, useValue: { snapshot: { data: { obligatorio } } } }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = TestBed.createComponent(PortalCambiarPassword);
    f.detectChanges();
    return f;
  }
  const completar = async (f: ComponentFixture<PortalCambiarPassword>) => {
    enviar(f);
    await f.whenStable();
    f.detectChanges();
  };

  it('obligatorio: pide la contraseña temporal y ofrece cerrar sesión', () => {
    const f = crear(true);
    expect(texto(f)).toContain('Crea tu contraseña');
    expect(texto(f)).toContain('Contraseña temporal');
    expect(texto(f)).toContain('Cerrar sesión');
  });

  it('valida mínimo de 12, coincidencia y que la nueva sea distinta; no llama al servidor', async () => {
    const f = crear(true);
    escribir(f, 0, 'temporal-123456');
    escribir(f, 1, 'corta');
    escribir(f, 2, 'otra');
    await completar(f);
    expect(sesion.cambiarPassword).not.toHaveBeenCalled();
    expect(texto(f)).toContain('Usa al menos 12 caracteres.');
    expect(texto(f)).toContain('Las contraseñas no coinciden.');
  });

  it('un 401 PASSWORD_ACTUAL_INCORRECTA solo marca el campo: no cierra la sesión', async () => {
    const f = crear(true);
    sesion.cambiarPassword.mockRejectedValue(errorPortal(401, 'PASSWORD_ACTUAL_INCORRECTA'));
    escribir(f, 0, 'temporal-equivocada');
    escribir(f, 1, 'una-frase-larga-nueva');
    escribir(f, 2, 'una-frase-larga-nueva');
    await completar(f);
    expect(sesion.cambiarPassword).toHaveBeenCalledWith('temporal-equivocada', 'una-frase-larga-nueva');
    expect(texto(f)).toContain('La contraseña temporal no es correcta.');
    expect(sesion.cerrarSesion).not.toHaveBeenCalled();
    expect(sesion.expirar).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('éxito obligatorio: va al inicio del portal', async () => {
    const f = crear(true);
    sesion.cambiarPassword.mockResolvedValue(undefined);
    escribir(f, 0, 'temporal-123456');
    escribir(f, 1, 'una-frase-larga-nueva');
    escribir(f, 2, 'una-frase-larga-nueva');
    await completar(f);
    expect(navigate).toHaveBeenCalledWith(['/portal']);
  });

  it('voluntario (en Cuenta): pide la contraseña actual y no ofrece cerrar sesión', () => {
    const f = crear(false);
    expect(texto(f)).toContain('Contraseña actual');
    expect(texto(f)).not.toContain('Crea tu contraseña');
  });
});
