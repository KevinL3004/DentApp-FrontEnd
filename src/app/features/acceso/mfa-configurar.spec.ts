import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { MfaConfigurar } from './mfa-configurar';

describe('MfaConfigurar', () => {
  const auth = { configurarMfa: vi.fn(), activarMfa: vi.fn(), reiniciarLogin: vi.fn(), volverAlLogin: vi.fn() };
  let navigate: ReturnType<typeof vi.spyOn>;

  async function crear() {
    auth.configurarMfa.mockResolvedValue({ secretoBase32: 'JBSWY3DPEHPK3PXP', qrDataUrl: 'data:image/png;base64,AAAA', otpauthUri: 'otpauth://x' });
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = TestBed.createComponent(MfaConfigurar);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    return f;
  }
  afterEach(() => {
    document.querySelectorAll('dentapp-mfa-configurar').forEach((n) => n.remove());
    Object.values(auth).forEach((m) => m.mockReset());
  });
  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;
  async function activar(f: Awaited<ReturnType<typeof crear>>) {
    const codigo = Array.from(el(f).querySelectorAll<HTMLInputElement>('input')).find((i) => i.type !== 'checkbox')!;
    codigo.value = '123456';
    codigo.dispatchEvent(new Event('input'));
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    await f.whenStable();
    f.detectChanges();
  }

  it('la casilla «Confiar en este dispositivo» viene marcada y activa con recordarDispositivo = true', async () => {
    auth.activarMfa.mockResolvedValue(undefined);
    const f = await crear();
    const caja = el(f).querySelector<HTMLInputElement>('input[type=checkbox]')!;
    expect(caja.checked).toBe(true);
    expect(el(f).textContent).toContain('Puedes quitarlo en Mis sesiones');
    await activar(f);
    expect(auth.activarMfa).toHaveBeenCalledWith('123456', true);
    expect(navigate).toHaveBeenCalledWith(['/mfa/codigos-recuperacion']);
  });

  it('al desmarcar la casilla en la pantalla se envía recordarDispositivo = false', async () => {
    auth.activarMfa.mockResolvedValue(undefined);
    const f = await crear();
    el(f).querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    f.detectChanges();
    await activar(f);
    expect(auth.activarMfa).toHaveBeenCalledWith('123456', false);
  });
});
