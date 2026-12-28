import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { authCon } from '../../../testing/expediente';
import { PortalAdminShell } from './portal-admin-shell';

describe('PortalAdminShell (navegación del portal)', () => {
  let fixture: ComponentFixture<PortalAdminShell>;
  const el = () => fixture.nativeElement as HTMLElement;
  const enlaces = () => [...el().querySelectorAll<HTMLAnchorElement>('nav a')];

  function montar(rol: 'DOCTOR' | 'ASISTENTE_ENCARGADA' | 'ASISTENTE' = 'DOCTOR') {
    TestBed.configureTestingModule({ imports: [PortalAdminShell], providers: [provideRouter([]), authCon(rol)] });
    fixture = TestBed.createComponent(PortalAdminShell);
    fixture.detectChanges();
  }

  it('al enfocar un enlace de la navegación lo trae a la vista (scroll interno a 360 px)', () => {
    montar();
    const enlace = enlaces()[2];
    const espia = vi.fn();
    enlace.scrollIntoView = espia;
    enlace.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(espia).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest' });
  });

  it('mantiene el orden de tabulación de los enlaces', () => {
    montar();
    expect(enlaces().map((a) => a.textContent?.trim())).toEqual([
      'Solicitudes de cuenta',
      'Pagos por validar',
      'Borrado de cuentas',
      'Configuración del portal',
    ]);
  });

  it('la ASISTENTE no ve Borrado ni Configuración', () => {
    montar('ASISTENTE');
    expect(enlaces().map((a) => a.textContent?.trim())).toEqual(['Solicitudes de cuenta', 'Pagos por validar']);
  });
});
