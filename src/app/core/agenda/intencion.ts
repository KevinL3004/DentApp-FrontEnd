/**
 * Identidad de una «intención» del usuario (guardar, eliminar…) para la idempotencia (H-02).
 * El `opId` y el `id` de una entidad nueva viven en la pantalla o diálogo: se generan al primer uso,
 * se REUTILIZAN en los reintentos con el mismo contenido (p. ej. tras un timeout, donde el servidor
 * pudo haber aplicado el comando) y se RENUEVAN cuando el contenido cambia o tras un éxito.
 */
export class Intencion {
  private huella: string | null = null;
  private actual = { opId: '', id: '' };

  /** `huella` describe el contenido del comando (acción + datos); si cambia, hay una intención nueva. */
  para(huella: string): { opId: string; id: string } {
    if (huella !== this.huella) {
      this.huella = huella;
      this.actual = { opId: crypto.randomUUID(), id: crypto.randomUUID() };
    }
    return this.actual;
  }

  /** El comando se aplicó: la próxima acción es otra intención. */
  concluir(): void {
    this.huella = null;
  }
}
