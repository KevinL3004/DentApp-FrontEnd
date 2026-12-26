import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { clic, errorPortal, esperar, texto } from '../../../testing/portal';
import { PortalClinica } from './portal-clinica';

describe('PortalClinica', () => {
  const servicio = { clinica: vi.fn() };

  async function crear(slug: string): Promise<ComponentFixture<PortalClinica>> {
    TestBed.configureTestingModule({
      imports: [PortalClinica],
      providers: [provideRouter([]), { provide: PortalService, useValue: servicio }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['slug', slug]]) } } }],
    });
    const f = TestBed.createComponent(PortalClinica);
    f.detectChanges();
    await esperar(f);
    return f;
  }
  beforeEach(() => {
    servicio.clinica.mockReset();
  });

  it('muestra el nombre de la clínica con «Crear cuenta» y «Entrar»', async () => {
    servicio.clinica.mockResolvedValue({ nombre: 'Clínica Sonrisa' });
    const f = await crear('clinica-sonrisa');
    expect(texto(f)).toContain('Clínica Sonrisa');
    expect((f.nativeElement as HTMLElement).querySelector('a[href="/p/clinica-sonrisa/registro"]')).not.toBeNull();
    expect(texto(f)).toContain('Entrar');
  });

  it('un código con formato inválido no llama al servidor y dice «enlace no disponible»', async () => {
    const f = await crear('MAL CODIGO!');
    expect(servicio.clinica).not.toHaveBeenCalled();
    expect(texto(f)).toContain('Este enlace no está disponible.');
    expect(texto(f)).not.toContain('Reintentar');
  });

  it('404: mismo texto uniforme, sin reintento', async () => {
    servicio.clinica.mockRejectedValue(errorPortal(404));
    const f = await crear('clinica-inexistente');
    expect(texto(f)).toContain('Este enlace no está disponible.');
    expect(texto(f)).not.toContain('Reintentar');
  });

  it('error de red: permite reintentar y al reintentar carga', async () => {
    servicio.clinica.mockRejectedValueOnce(errorPortal(0)).mockResolvedValueOnce({ nombre: 'Clínica Sonrisa' });
    const f = await crear('clinica-sonrisa');
    expect(texto(f)).toContain('Necesitas conexión a internet');
    clic(f, 'Reintentar');
    await esperar(f);
    expect(texto(f)).toContain('Clínica Sonrisa');
  });

  it('429: el botón espera 30 s', async () => {
    servicio.clinica.mockRejectedValue(errorPortal(429));
    const f = await crear('clinica-sonrisa');
    expect(texto(f)).toContain('Reintentar en 30 s');
  });
});
