import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PortalSolicitarBorrado } from '../portal/portal-borrado';

/**
 * Página pública `/legal/eliminar-cuenta` (URL que pide Google Play para el borrado de cuenta): explica cómo eliminar la
 * cuenta del portal y ofrece la solicitud pública (`POST /portal/solicitar-borrado`, 202 uniforme, con su manejo de 429).
 */
@Component({
  selector: 'dentapp-eliminar-cuenta-legal',
  imports: [RouterLink, PortalSolicitarBorrado],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display: block; max-inline-size: 760px; margin-inline: auto; line-height: 1.6; font-size: 1.0625rem; }
    h2 { font-size: 1.375rem; line-height: 1.75rem; font-weight: 500; margin: var(--dentapp-space-6) 0 var(--dentapp-space-2); }
    p, ul { margin: 0 0 var(--dentapp-space-4); }
    li { margin-block-end: var(--dentapp-space-2); }
    a { color: var(--dentapp-primary); }
    a:focus-visible { outline: 3px solid var(--dentapp-primary); outline-offset: 2px; }
    .otro { margin-block-start: var(--dentapp-space-8); padding-block-start: var(--dentapp-space-4); border-block-start: 1px solid var(--dentapp-divider); }
  `,
  template: `
    <h1 class="titulo" tabindex="-1">Eliminar mi cuenta</h1>
    <p>Esta página explica cómo eliminar tu cuenta del portal del paciente de DentApp (web y aplicación móvil).</p>
    <h2>Si puedes entrar</h2>
    <ul>
      <li>En la aplicación móvil o en el portal web: entra a <strong>Cuenta</strong> y elige <strong>Eliminar mi cuenta</strong>.</li>
    </ul>
    <h2>Si no puedes entrar</h2>
    <p>Pide que eliminen tu cuenta con el formulario de abajo. La clínica verificará tu identidad antes de borrarla y se comunicará contigo.</p>
    <h2>Qué se elimina y qué se conserva</h2>
    <ul>
      <li>Se elimina tu acceso al portal: tu cuenta, tus sesiones, tus avisos y tus solicitudes en el portal.</li>
      <li>La clínica conserva tu expediente clínico, los comprobantes y los registros que debe guardar según la ley y su política. Eliminar la cuenta del portal no borra tu historia clínica.</li>
    </ul>
    <dentapp-portal-solicitar-borrado [incrustado]="true" />
    <p class="otro">
      Ver también:
      <a routerLink="/legal/privacidad" target="_blank" rel="noopener noreferrer">Aviso de privacidad<span class="sr-only"> (se abre en una pestaña nueva)</span></a> ·
      <a routerLink="/legal/terminos" target="_blank" rel="noopener noreferrer">Términos de uso<span class="sr-only"> (se abre en una pestaña nueva)</span></a>
    </p>
  `,
})
export class EliminarCuentaLegal {}
