import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TemaService } from '../../core/tema/tema.service';
import { Apariencia } from './apariencia';

describe('Apariencia', () => {
  let fixture: ComponentFixture<Apariencia>;
  let tema: TemaService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [Apariencia] });
    tema = TestBed.inject(TemaService);
    fixture = TestBed.createComponent(Apariencia);
    fixture.detectChanges();
  });

  it('muestra las tres opciones con «Sistema» marcada por defecto', () => {
    const el: HTMLElement = fixture.nativeElement;
    const etiquetas = [...el.querySelectorAll('mat-radio-button label')].map((l) => l.textContent?.trim());
    expect(etiquetas).toEqual(['Igual que el dispositivo', 'Claro', 'Oscuro']);
    const marcado = el.querySelector<HTMLInputElement>('mat-radio-button input:checked');
    expect(marcado?.value).toBe('sistema');
    expect(el.querySelector('mat-radio-group')?.getAttribute('aria-labelledby')).toBe('tema-etiqueta');
  });

  it('cambia el tema al elegir una opción, sin botón de guardar', async () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelectorAll<HTMLInputElement>('mat-radio-button input')[2].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(tema.preferencia()).toBe('oscuro');
    expect(document.documentElement.getAttribute('data-tema')).toBe('oscuro');
    expect(el.querySelector('button')).toBeNull();
  });
});
