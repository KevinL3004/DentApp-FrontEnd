import { defineConfig } from 'vitest/config';

// Los componentes de Material en jsdom tardan más de 5 s (valor por defecto) cuando la suite completa corre en la
// Mac de desarrollo (Intel, 8 GB): las pruebas de agenda y expediente daban TestTimeoutError sin ser fallos reales.
export default defineConfig({ test: { testTimeout: 20_000 } });
