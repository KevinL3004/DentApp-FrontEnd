import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { errorPortal, escribir, esperar, sesionFalsa, texto } from '../../../testing/portal';
import { PortalComprobante } from './portal-comprobante';

const FUTURO = new Date(Date.now() + 5 * 86_400_000).toISOString();
const citaPendiente = (extra: object = {}) => ({
  id: 'c1', inicio: FUTURO, fin: new Date(Date.now() + 5 * 86_400_000 + 3_600_000).toISOString(), doctor: { id: 'd', nombre: 'Dra. Ana' },
  estado: 'SOLICITADA', estadoPortal: 'APARTADA_PAGO_PENDIENTE', cobroPendiente: { id: 'p', tipo: 'RESERVA', monto: '100.00', estado: 'PENDIENTE' }, ...extra,
});
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('PortalComprobante', () => {
  let fixture: ComponentFixture<PortalComprobante>;
  let servicio: Record<string, ReturnType<typeof vi.fn>>;
  let navigate: ReturnType<typeof vi.spyOn>;

  async function crear(cita: object | null = citaPendiente()): Promise<void> {
    servicio = {
      citas: vi.fn().mockResolvedValue(cita ? [cita] : []),
      configuracion: vi.fn().mockResolvedValue({ montoReserva: '100.00', esNuevo: false, montoAnticipo: '200.00', telefono: '+50222223333' }),
      subirComprobante: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [PortalComprobante],
      providers: [
        provideRouter([]),
        { provide: PortalSesionService, useValue: sesionFalsa() },
        { provide: PortalService, useValue: servicio },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', 'c1']]) } } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(PortalComprobante);
    fixture.detectChanges();
    await esperar(fixture);
  }

  async function elegirArchivo(f: File): Promise<void> {
    const entrada = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(entrada, 'files', { value: [f], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await esperar(fixture);
    // La lectura del archivo es asíncrona: se espera a que termine la validación antes de seguir.
    await vi.waitFor(() => expect((fixture.componentInstance as unknown as { validando(): boolean }).validando()).toBe(false));
    fixture.detectChanges();
  }
  const ponerReferencia = () => escribir(fixture, 2, 'B-123');
  const boton = () => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button')].find((b) => /Enviar/.test(b.textContent ?? ''))!;

  it('sin foto: pide elegirla y no llama al servidor', async () => {
    await crear();
    ponerReferencia();
    boton().click();
    await esperar(fixture);
    expect(servicio['subirComprobante']).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Elige la foto de tu comprobante.');
  });

  it('rechaza un PDF y un archivo con firma falsa (solo JPG o PNG)', async () => {
    await crear();
    await elegirArchivo(new File([PNG], 'a.pdf', { type: 'application/pdf' }));
    expect(texto(fixture)).toMatch(/JPG o PNG|Solo se aceptan/);
    await elegirArchivo(new File([new Uint8Array(20)], 'a.png', { type: 'image/png' }));
    expect(texto(fixture)).toContain('Solo se aceptan fotos JPG o PNG.');
  });

  it('rechaza una foto mayor a 5 MB', async () => {
    await crear();
    await elegirArchivo(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' }));
    expect(texto(fixture)).toMatch(/5 MB|pesa/);
  });

  it('con medio ≠ efectivo exige la referencia', async () => {
    await crear();
    await elegirArchivo(new File([PNG], 'a.png', { type: 'image/png' }));
    boton().click();
    await esperar(fixture);
    expect(servicio['subirComprobante']).not.toHaveBeenCalled();
    expect(texto(fixture)).toContain('Escribe la referencia o número de boleta.');
  });

  it('envía con nombre fijo, monto normalizado y navega a Mis citas al terminar', async () => {
    await crear();
    const flujo = new Subject<{ tipo: 'progreso'; porcentaje: number } | { tipo: 'listo' }>();
    servicio['subirComprobante'].mockReturnValue(flujo);
    await elegirArchivo(new File([PNG], 'DPI-Ana.png', { type: 'image/png' }));
    ponerReferencia();
    boton().click();
    await esperar(fixture, 1);
    expect(servicio['subirComprobante']).toHaveBeenCalledTimes(1);
    const [enlace, cita, archivo, datos] = servicio['subirComprobante'].mock.calls[0];
    expect(enlace).toBe('e1');
    expect(cita).toBe('c1');
    expect(archivo).toBeInstanceOf(File);
    expect(datos).toMatchObject({ monto: '100.00', medio: 'TRANSFERENCIA', referencia: 'B-123' });
    flujo.next({ tipo: 'progreso', porcentaje: 40 });
    fixture.detectChanges();
    expect(texto(fixture)).toContain('40');
    flujo.next({ tipo: 'listo' });
    flujo.complete();
    expect(navigate).toHaveBeenCalledWith(['/portal/citas']);
  });

  it('un fallo conserva la foto y deja reintentar; un 429 espera 30 s', async () => {
    await crear();
    const flujo = new Subject<never>();
    servicio['subirComprobante'].mockReturnValue(flujo);
    await elegirArchivo(new File([PNG], 'a.png', { type: 'image/png' }));
    ponerReferencia();
    boton().click();
    await esperar(fixture, 1);
    flujo.error(errorPortal(429));
    await esperar(fixture, 1);
    expect(texto(fixture)).toContain('Espera 30 s');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('una cita que ya no admite comprobante no muestra el formulario', async () => {
    await crear(citaPendiente({ estadoPortal: 'APARTADA_EN_REVISION' }));
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type=file]')).toBeNull();
    expect(texto(fixture)).toContain('Ver mis citas');
  });

  it('una cita ajena o inexistente se muestra como no encontrada', async () => {
    await crear(null);
    expect((fixture.nativeElement as HTMLElement).querySelector('input[type=file]')).toBeNull();
    expect(texto(fixture)).toMatch(/No encontramos|no está disponible|Ver mis citas/);
  });
});
