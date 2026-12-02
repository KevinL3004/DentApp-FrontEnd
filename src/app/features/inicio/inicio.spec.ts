import { Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { AppConfigService } from '../../core/config/app-config.service';
import { HealthService } from '../../core/health/health.service';
import { Inicio } from './inicio';

describe('Inicio', () => {
  let health$: Subject<void>;
  let checks: number;

  function create(configError = false) {
    health$ = new Subject<void>();
    checks = 0;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HealthService,
          useValue: {
            check: () => {
              checks++;
              return health$;
            },
          },
        },
        { provide: AppConfigService, useValue: { configError: () => configError } },
      ],
    });
    const fixture = TestBed.createComponent(Inicio);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture;
  }

  afterEach(() => document.querySelectorAll('dentapp-inicio').forEach((n) => n.remove()));

  const el = (f: { nativeElement: HTMLElement }) => f.nativeElement;

  it('muestra el encabezado de bienvenida', () => {
    const f = create();
    expect(el(f).querySelector('h1')?.textContent).toContain('Bienvenido a DentApp');
  });

  it('estado cargando: status, aria-busy y barra de progreso', () => {
    const f = create();
    const region = el(f).querySelector('[role="status"]');
    expect(region?.getAttribute('aria-busy')).toBe('true');
    expect(region?.textContent).toContain('Comprobando conexión con el servidor');
    expect(el(f).querySelector('mat-progress-bar')).not.toBeNull();
    expect(el(f).querySelector('[role="alert"]')).toBeNull();
  });

  it('estado ok: texto de conexión sin botón Reintentar', () => {
    const f = create();
    health$.next();
    health$.complete();
    f.detectChanges();
    const region = el(f).querySelector('[role="status"]');
    expect(region?.textContent).toContain('Conectado al servidor');
    expect(region?.getAttribute('aria-busy')).not.toBe('true');
    expect(el(f).querySelector('mat-progress-bar')).toBeNull();
    expect(el(f).querySelector('[role="alert"]')).toBeNull();
  });

  it('estado error: alert sin detalles técnicos y Reintentar repite la petición', () => {
    const f = create();
    health$.error(new Error('ECONNREFUSED http://localhost:3001'));
    f.detectChanges();
    const alert = el(f).querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('No se pudo conectar con el servidor');
    expect(alert?.textContent).not.toContain('ECONNREFUSED');
    expect(alert?.textContent).not.toContain('localhost');

    const retry = [...el(f).querySelectorAll('button')].find((b) => b.textContent?.includes('Reintentar'));
    expect(retry).toBeDefined();
    health$ = new Subject<void>();
    retry!.click();
    f.detectChanges();
    expect(checks).toBe(2);
    expect(el(f).querySelector('[role="status"]')?.getAttribute('aria-busy')).toBe('true');
    expect(el(f).querySelector('[role="alert"]')).toBeNull();
  });

  it('con error de configuración muestra alert y no llama al servicio', () => {
    const f = create(true);
    expect(checks).toBe(0);
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain('configuración');
  });

  const button = (f: { nativeElement: HTMLElement }) => el(f).querySelector('button') as HTMLButtonElement;

  it('usa un único nodo de botón estable entre loading, ok y error', () => {
    const f = create();
    const btn = button(f);
    expect(btn).not.toBeNull();
    health$.next();
    health$.complete();
    f.detectChanges();
    expect(button(f)).toBe(btn);
    expect(btn.textContent).toContain('Comprobar de nuevo');
    health$ = new Subject<void>();
    btn.click();
    f.detectChanges();
    health$.error(new Error('x'));
    f.detectChanges();
    expect(button(f)).toBe(btn);
    expect(btn.textContent).toContain('Reintentar');
  });

  it('durante la carga el botón usa aria-disabled (no disabled), conserva el foco e ignora clics', () => {
    const f = create();
    const btn = button(f);
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    expect(btn.hasAttribute('disabled')).toBe(false);
    btn.focus();
    btn.click();
    f.detectChanges();
    expect(checks).toBe(1);
    expect(document.activeElement).toBe(btn);
  });

  it('tras Reintentar el foco sigue en el botón (loading y error) y un segundo clic repite la petición', () => {
    const f = create();
    health$.error(new Error('x'));
    f.detectChanges();
    const btn = button(f);
    btn.focus();
    health$ = new Subject<void>();
    btn.click();
    f.detectChanges();
    expect(checks).toBe(2);
    expect(document.activeElement).toBe(btn);
    health$.error(new Error('x'));
    f.detectChanges();
    expect(document.activeElement).toBe(btn);
    health$ = new Subject<void>();
    btn.click();
    f.detectChanges();
    expect(checks).toBe(3);
  });

  it('tras Comprobar de nuevo el foco sigue en el botón (loading y ok) y un segundo clic repite la petición', () => {
    const f = create();
    health$.next();
    health$.complete();
    f.detectChanges();
    const btn = button(f);
    btn.focus();
    health$ = new Subject<void>();
    btn.click();
    f.detectChanges();
    expect(document.activeElement).toBe(btn);
    health$.next();
    health$.complete();
    f.detectChanges();
    expect(document.activeElement).toBe(btn);
    health$ = new Subject<void>();
    btn.click();
    f.detectChanges();
    expect(checks).toBe(3);
  });

  it('con error de configuración no hay botón', () => {
    const f = create(true);
    expect(el(f).querySelector('button')).toBeNull();
  });

  it('los botones quedan fuera de la región en vivo', () => {
    const f = create();
    health$.error(new Error('x'));
    f.detectChanges();
    expect(el(f).querySelector('[role="alert"] button')).toBeNull();
    expect(el(f).querySelector('button')).not.toBeNull();
  });
});
