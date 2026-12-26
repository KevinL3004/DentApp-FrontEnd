import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { clic, errorPortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalEvolucion, PortalHistoria, PortalMisDatos } from './portal-mi-informacion';

describe('Mi información', () => {
  const servicio = { perfil: vi.fn(), historia: vi.fn(), notas: vi.fn() };

  async function montar<T>(tipo: new () => T): Promise<ComponentFixture<T>> {
    TestBed.configureTestingModule({ imports: [tipo], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesionFalsa() }, { provide: PortalService, useValue: servicio }] });
    const f = TestBed.createComponent(tipo);
    f.detectChanges();
    await esperar(f);
    return f;
  }
  beforeEach(() => Object.values(servicio).forEach((f) => f.mockReset()));

  it('Mis datos: solo lectura, DPI tal como llega enmascarado y la forma de corregirlo', async () => {
    servicio.perfil.mockResolvedValue({ id: 'p', nombres: 'Ana', apellidos: 'Pérez', telefono: '+50255551234', correo: 'ana@correo.test', fechaNacimiento: '1990-03-05', ocupacion: null, estadoCivil: 'CASADO', municipioCodigo: null, dpiParcial: '****0101', relacion: 'TITULAR' });
    const f = await montar(PortalMisDatos);
    expect(texto(f)).toContain('Ana Pérez');
    expect(texto(f)).toContain('05/03/1990');
    expect(texto(f)).toContain('****0101');
    expect(texto(f)).toContain('Para corregir tus datos, llama a la clínica.');
    expect((f.nativeElement as HTMLElement).querySelectorAll('input, textarea')).toHaveLength(0);
  });

  it('Mi historia sin registro: estado vacío', async () => {
    servicio.historia.mockResolvedValue({ existe: false, alertas: [] });
    const f = await montar(PortalHistoria);
    expect(texto(f)).toContain('Tu doctor aún no ha registrado tu historia.');
  });

  it('Mi historia con datos: muestra antecedentes, alergias y alertas visibles', async () => {
    servicio.historia.mockResolvedValue({ existe: true, antecedentesMedicos: {}, alergias: {}, medicamentos: {}, alertas: ['ALERGIA_PENICILINA'], actualizadoEn: '2026-12-01T10:00:00Z' });
    const f = await montar(PortalHistoria);
    expect(texto(f)).toContain('Alertas');
    expect((f.nativeElement as HTMLElement).querySelectorAll('h2').length).toBeGreaterThanOrEqual(2);
  });

  it('Mi evolución: solo texto plano (nunca HTML) y «Ver más notas» con cursor', async () => {
    servicio.notas
      .mockResolvedValueOnce({ items: [{ id: 'n1', fechaAtencion: '2026-12-10', doctor: 'Dra. Ana', piezas: [16, 17], comentario: '<img src=x onerror=alert(1)> Resina', adendas: [] }], siguienteCursor: 'abc' })
      .mockResolvedValueOnce({ items: [{ id: 'n2', fechaAtencion: '2026-11-10', doctor: 'Dra. Ana', piezas: [], comentario: 'Limpieza', adendas: [] }], siguienteCursor: null });
    const f = await montar(PortalEvolucion);
    expect((f.nativeElement as HTMLElement).querySelector('img')).toBeNull();
    expect(texto(f)).toContain('<img src=x onerror=alert(1)> Resina');
    expect(texto(f)).toContain('Pieza');
    clic(f, 'Ver más notas');
    await esperar(f);
    expect(servicio.notas).toHaveBeenLastCalledWith('e1', 'abc');
    expect(texto(f)).toContain('Limpieza');
    expect(texto(f)).not.toContain('Ver más notas');
  });

  it('Mi evolución sin notas compartidas: estado vacío', async () => {
    servicio.notas.mockResolvedValue({ items: [], siguienteCursor: null });
    const f = await montar(PortalEvolucion);
    expect(texto(f)).toContain('Todavía no hay notas compartidas contigo.');
  });

  it('un 404 uniforme se muestra como «no encontrado»', async () => {
    servicio.historia.mockRejectedValue(errorPortal(404));
    const f = await montar(PortalHistoria);
    expect(texto(f)).toContain('No encontramos esta información');
  });
});
