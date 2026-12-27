import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EnlacesLegales } from './enlaces-legales';

describe('EnlacesLegales', () => {
  it('enlaza privacidad y términos en pestaña nueva con noopener noreferrer', () => {
    TestBed.configureTestingModule({ imports: [EnlacesLegales], providers: [provideRouter([])] });
    const f = TestBed.createComponent(EnlacesLegales);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('ul')!.getAttribute('aria-label')).toBe('Información legal');
    for (const ruta of ['/legal/privacidad', '/legal/terminos', '/legal/eliminar-cuenta']) {
      const a = el.querySelector<HTMLAnchorElement>(`a[href="${ruta}"]`)!;
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('noopener noreferrer');
    }
  });
});
