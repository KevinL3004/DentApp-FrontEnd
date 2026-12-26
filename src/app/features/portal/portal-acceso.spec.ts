import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { enviar, errorPortal, escribir, esperar, texto } from '../../../testing/portal';
import { PortalAcceso } from './portal-acceso';

describe('PortalAcceso', () => {
  const servicio = { solicitarAcceso: vi.fn() };
  let fixture: ComponentFixture<PortalAcceso>;

  beforeEach(() => {
    servicio.solicitarAcceso.mockReset();
    TestBed.configureTestingModule({ imports: [PortalAcceso], providers: [provideRouter([]), { provide: PortalService, useValue: servicio }] });
    fixture = TestBed.createComponent(PortalAcceso);
    fixture.detectChanges();
  });
  const enviarForm = async () => {
    enviar(fixture);
    await esperar(fixture);
  };

  it('sin el código de la clínica no envía y lo pide', async () => {
    await enviarForm();
    expect(servicio.solicitarAcceso).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Escribe el código de la clínica.');
  });

  it('para mí en otra clínica: envía el código en minúsculas y muestra la confirmación en revisión', async () => {
    servicio.solicitarAcceso.mockResolvedValue({});
    escribir(fixture, 0, ' Clinica-Sonrisa ');
    await enviarForm();
    expect(servicio.solicitarAcceso).toHaveBeenCalledWith({ clinicaSlug: 'clinica-sonrisa', tipo: 'TITULAR' });
    expect(texto(fixture)).toContain('en aprobación');
  });

  it('error de red: muestra el texto y conserva el formulario para reintentar', async () => {
    servicio.solicitarAcceso.mockRejectedValue(errorPortal(0));
    escribir(fixture, 0, 'clinica-sonrisa');
    await enviarForm();
    expect(texto(fixture)).toContain('Necesitas conexión a internet');
    expect((fixture.nativeElement as HTMLElement).querySelector('form')).not.toBeNull();
  });

  it('un 404 no revela nada de la clínica y un 429 espera 30 s', async () => {
    servicio.solicitarAcceso.mockRejectedValueOnce(errorPortal(404));
    escribir(fixture, 0, 'clinica-sonrisa');
    await enviarForm();
    expect(texto(fixture)).toContain('Este código no está disponible.');
    servicio.solicitarAcceso.mockRejectedValueOnce(errorPortal(429));
    await enviarForm();
    expect(texto(fixture)).toContain('Espera 30 s');
  });

  it('para un menor exige nombres, apellidos y que sea menor de edad', async () => {
    (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('mat-radio-button input')[1].click();
    fixture.detectChanges();
    escribir(fixture, 0, 'clinica-sonrisa');
    await enviarForm();
    expect(servicio.solicitarAcceso).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Escribe los nombres.');
    escribir(fixture, 1, 'Luis');
    escribir(fixture, 2, 'Pérez');
    escribir(fixture, 3, '01/01/1990');
    await enviarForm();
    expect(texto(fixture)).toContain('Para un adulto, la solicitud la hace la propia persona.');
  });
});
