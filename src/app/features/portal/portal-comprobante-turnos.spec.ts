import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { PortalService } from '../../core/portal/portal.service';
import { PortalSesionService } from '../../core/portal/portal-sesion.service';
import { escribir, esperar, sesionFalsa } from '../../../testing/portal';
import { PortalComprobante } from './portal-comprobante';

const FUTURO = new Date(Date.now() + 5 * 86_400_000).toISOString();
const cita = { id: 'c1', inicio: FUTURO, fin: FUTURO, doctor: { id: 'd', nombre: 'Dra. Ana' }, estado: 'SOLICITADA', estadoPortal: 'APARTADA_PAGO_PENDIENTE', cobroPendiente: { id: 'p', tipo: 'RESERVA', monto: '100.00', estado: 'PENDIENTE' } };

describe('PortalComprobante · dos fotos seguidas', () => {
  let fixture: ComponentFixture<PortalComprobante>;
  const servicio = { citas: vi.fn(), configuracion: vi.fn(), subirComprobante: vi.fn() };

  beforeEach(async () => {
    servicio.citas.mockResolvedValue([{ ...cita, fin: new Date(Date.now() + 5 * 86_400_000 + 3_600_000).toISOString() }]);
    servicio.configuracion.mockResolvedValue({ montoReserva: '100.00', esNuevo: false, montoAnticipo: '200.00' });
    servicio.subirComprobante.mockReturnValue(new Subject());
    TestBed.configureTestingModule({
      imports: [PortalComprobante],
      providers: [provideRouter([]), { provide: PortalSesionService, useValue: sesionFalsa() }, { provide: PortalService, useValue: servicio }, { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', 'c1']]) } } }],
    });
    fixture = TestBed.createComponent(PortalComprobante);
    fixture.detectChanges();
    await esperar(fixture);
  });

  // PNG válido; el último byte distingue una foto de otra.
  const PNG = (n: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, n]);
  const esperado = (n: number) => `data:image/png;base64,${btoa(String.fromCharCode(...PNG(n)))}`;
  const elegir = async (nombre: string, n: number) => {
    const entrada = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(entrada, 'files', { value: [new File([PNG(n)], nombre, { type: 'image/png' })], configurable: true });
    entrada.dispatchEvent(new Event('change'));
  };
  /** La primera lectura de la firma (la de la foto A) queda retenida hasta que se libere; las demás corren normal. */
  const retenerPrimeraLectura = () => {
    const original = FileReader.prototype.readAsArrayBuffer;
    let liberar!: () => void;
    let primera = true;
    vi.spyOn(FileReader.prototype, 'readAsArrayBuffer').mockImplementation(function (this: FileReader, blob: Blob) {
      if (primera) {
        primera = false;
        liberar = () => original.call(this, blob);
      } else original.call(this, blob);
    });
    return () => liberar();
  };
  afterEach(() => vi.restoreAllMocks());
  const imagen = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLImageElement>('img.vista')?.getAttribute('src');

  it('si la validación de la primera foto termina después, gana la segunda: vista previa y archivo enviado coinciden', async () => {
    const terminarPrimera = retenerPrimeraLectura();
    await elegir('A.png', 1);
    await elegir('B.png', 2);
    await esperar(fixture);
    terminarPrimera();
    await vi.waitFor(() => expect(imagen()).toBe(esperado(2)));

    escribir(fixture, 2, 'B-123');
    [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('button')].find((b) => /Enviar/.test(b.textContent ?? ''))!.click();
    await esperar(fixture, 1);
    expect(servicio.subirComprobante).toHaveBeenCalledTimes(1);
    expect((servicio.subirComprobante.mock.calls[0][2] as File).name).toBe('B.png');
  });

  it('si la segunda foto es inválida, una primera tardía no la reemplaza', async () => {
    const terminarPrimera = retenerPrimeraLectura();
    await elegir('A.png', 1);
    const entrada = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(entrada, 'files', { value: [new File([new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9])], 'B.png', { type: 'image/png' })], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await esperar(fixture);
    terminarPrimera();
    await esperar(fixture);
    expect(imagen()).toBeUndefined();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Solo se aceptan fotos JPG o PNG.');
  });
});
