import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalEstadoCuenta, visibleParaPaciente } from './portal-estado-cuenta';

const mov = (concepto: string, estado: string, tipo = 'CARGO', monto = '100.00', saldoAcumulado = '100.00') => ({ tipo, concepto, estado, monto, fecha: '2026-12-20T10:00:00Z', saldoAcumulado, cubiertoPorAbono: null });

describe('PortalEstadoCuenta', () => {
  const servicio = { estadoCuenta: vi.fn() };
  let fixture: ComponentFixture<PortalEstadoCuenta>;

  async function crear(datos: object) {
    servicio.estadoCuenta.mockResolvedValue(datos);
    TestBed.configureTestingModule({ imports: [PortalEstadoCuenta], providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesionFalsa() }, { provide: PortalService, useValue: servicio }] });
    fixture = TestBed.createComponent(PortalEstadoCuenta);
    fixture.detectChanges();
    await esperar(fixture);
  }

  it('lo anulado y lo exonerado no se muestra ni se infiere', () => {
    expect(visibleParaPaciente({ estado: 'ANULADO' })).toBe(false);
    expect(visibleParaPaciente({ estado: 'EXONERADO' })).toBe(false);
    expect(visibleParaPaciente({ estado: 'PENDIENTE' })).toBe(true);
  });

  it('muestra solo las filas visibles y el saldo que entrega el API (el cliente no calcula)', async () => {
    await crear({ saldo: '250.00', movimientos: [mov('Resina', 'PENDIENTE'), mov('Cargo borrado', 'ANULADO'), mov('Cargo perdonado', 'EXONERADO')] });
    const filas = (fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr');
    expect(filas).toHaveLength(1);
    expect(texto(fixture)).toContain('Q 250.00');
    expect(texto(fixture)).not.toMatch(/perdonado|borrado|exonerad|anulad/i);
  });

  it('sin movimientos: estado vacío', async () => {
    await crear({ saldo: '0.00', movimientos: [] });
    expect(texto(fixture)).toContain('Todavía no hay movimientos.');
  });

  it('sin acciones de edición: solo lectura', async () => {
    await crear({ saldo: '100.00', movimientos: [mov('Resina', 'PENDIENTE')] });
    expect((fixture.nativeElement as HTMLElement).querySelectorAll('button')).toHaveLength(0);
  });
});
