/**
 * Disuasión contra curiosos en el sitio desplegado: sin clic derecho, sin atajos
 * para inspeccionar y, si se abren las herramientas de desarrollador (acopladas o
 * flotando en otra ventana), se va a Google.
 *
 * OJO: esto NO es seguridad real. Quien sepa puede saltárselo (desactivar JavaScript,
 * abrir las herramientas antes de entrar, usar otra app). Lo que protege los datos de
 * verdad son las reglas de Firestore y el cifrado del amigo secreto.
 *
 * Solo se activa con environment.blockDevTools (true en environment.prod.ts).
 */

const EXIT_URL = 'https://www.google.com';
/** Diferencia de píxeles entre la ventana y el contenido que indica un panel abierto */
const PANEL_THRESHOLD = 160;
const CHECK_EVERY_MS = 1000;

export function enableDevToolsGuard(): void {
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('keydown', blockInspectShortcuts, true);

  // Solo en computadora: en el teléfono las barras del navegador darían falsos positivos
  const checkPanelSize = matchMedia('(pointer: fine)').matches;
  const check = () => {
    if ((checkPanelSize && panelLooksDocked()) || debuggerPaused()) {
      location.replace(EXIT_URL);
    }
  };
  check();
  setInterval(check, CHECK_EVERY_MS);
}

/**
 * Detecta las herramientas abiertas aunque estén flotando en otra ventana:
 * con ellas abiertas, el navegador se detiene en "debugger" y esa pausa se nota en el tiempo.
 * Con ellas cerradas, "debugger" no hace nada y tarda menos de un milisegundo.
 */
function debuggerPaused(): boolean {
  const start = performance.now();
  // Con Function, el minificador no puede quitar el "debugger"
  PAUSE();
  return performance.now() - start > DEBUGGER_PAUSE_MS;
}

const PAUSE = new Function('debugger') as () => void;
/** Una pausa más larga que esto solo pasa si alguien se detuvo en el "debugger" */
const DEBUGGER_PAUSE_MS = 100;

function blockInspectShortcuts(e: KeyboardEvent): void {
  const key = e.key.toUpperCase();
  const ctrlOrCmd = e.ctrlKey || e.metaKey;
  const blocked =
    key === 'F12' ||
    // Ctrl+Shift+I / J / C (Windows) y Cmd+Option+I / J / C (Mac)
    (ctrlOrCmd && (e.shiftKey || e.altKey) && ['I', 'J', 'C'].includes(key)) ||
    // Ver código fuente
    (ctrlOrCmd && key === 'U');
  if (blocked) {
    e.preventDefault();
    e.stopPropagation();
  }
}

/** Panel acoplado: le quita espacio al contenido de la ventana */
function panelLooksDocked(): boolean {
  const widthGap = window.outerWidth - window.innerWidth;
  const heightGap = window.outerHeight - window.innerHeight;
  return widthGap > PANEL_THRESHOLD || heightGap > PANEL_THRESHOLD;
}
