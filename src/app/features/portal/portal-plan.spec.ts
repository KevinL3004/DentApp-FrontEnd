import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { clic, errorPortal, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalPlan } from './portal-plan';

const linea = (id: string, extra: object = {}) => ({ id, nombre: 'Resina oclusal', piezas: [16], estado: 'PENDIENTE', realizadaEn: null, fechaProgramada: null, precio: '350.00', descuento: '50.00', montoCobrar: '300.00', orden: 1, ...extra });
const plan = (extra: object = {}) => ({
  id: 'p1', estado: 'ACEPTADO', doctorTratante: { nombre: 'Dr. Ruiz' },
  totales: { total: '350.00', descuento: '50.00', realizado: '0.00', pendientePorRealizar: '300.00', pagado: '100.00', saldo: '0.00' },
  lineas: [linea('l1'), linea('l2', { nombre: 'Línea quitada', estado: 'QUITADA', orden: 2 })], ...extra,
});

describe('PortalPlan', () => {
  const servicio = { planes: vi.fn() };
  async function crear(): Promise<ComponentFixture<PortalPlan>> {
    TestBed.configureTestingModule({ imports: [PortalPlan], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesionFalsa() }, { provide: PortalService, useValue: servicio }] });
    const f = TestBed.createComponent(PortalPlan);
    f.detectChanges();
    await esperar(f);
    return f;
  }
  beforeEach(() => {
    servicio.planes.mockReset();
  });

  it('muestra totales y líneas con estado en texto; oculta las quitadas y no ofrece acciones ni PDF', async () => {
    servicio.planes.mockResolvedValue([plan()]);
    const f = await crear();
    expect(texto(f)).toContain('Aceptado · Con Dr. Ruiz');
    expect(texto(f)).toContain('Q 350.00');
    expect(texto(f)).toContain('Resina oclusal');
    expect(texto(f)).toContain('Pendiente');
    expect(texto(f)).not.toContain('Línea quitada');
    expect(texto(f)).not.toMatch(/PDF|Descargar/);
    expect((f.nativeElement as HTMLElement).querySelectorAll('input, textarea')).toHaveLength(0);
  });

  it('sin planes: estado vacío', async () => {
    servicio.planes.mockResolvedValue([]);
    const f = await crear();
    expect(texto(f)).toContain('Tu doctor aún no ha preparado un plan.');
  });

  it('varios planes: se puede cambiar de plan', async () => {
    servicio.planes.mockResolvedValue([plan(), plan({ id: 'p2', estado: 'COMPLETADO', doctorTratante: { nombre: 'Dra. Paz' } })]);
    const f = await crear();
    expect(texto(f)).toContain('Con Dr. Ruiz');
    clic(f, 'Completado');
    await esperar(f, 1);
    expect(texto(f)).toContain('Completado · Con Dra. Paz');
  });

  it('error: muestra el texto y reintenta', async () => {
    servicio.planes.mockRejectedValueOnce(errorPortal(503)).mockResolvedValueOnce([plan()]);
    const f = await crear();
    expect(texto(f)).toContain('No se pudo cargar.');
    clic(f, 'Reintentar');
    await esperar(f);
    expect(texto(f)).toContain('Resina oclusal');
  });
});
