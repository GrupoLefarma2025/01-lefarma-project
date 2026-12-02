import type { MensajeSalida } from './eventSourceCompartido.worker';

/**
 * Conexión SSE compartida entre pestañas. Sin HTTPS el navegador permite solo 6 conexiones a
 * un mismo servidor, y cada stream abierto ocupa una para siempre: con varias pestañas, cada
 * una con sus streams, las peticiones normales se quedan formadas y la app se congela. Aquí la
 * conexión real vive en un SharedWorker (una por clave para todo el navegador) y cada pestaña
 * recibe un objeto con la misma forma que EventSource. Si el navegador no tiene SharedWorker,
 * se usa EventSource directo como antes.
 */
export interface FuenteEventos {
  readonly readyState: number;
  onopen: ((evento: Event) => void) | null;
  onerror: ((evento: Event) => void) | null;
  addEventListener(tipo: string, escucha: (evento: MessageEvent) => void): void;
  close(): void;
}

const CERRADO = 2;
const LATIDO_MS = 20_000;

let puerto: MessagePort | null | undefined;
const proxies = new Map<string, EventSourceCompartido>();

/**
 * Id único entre pestañas: el worker indexa las suscripciones por él. `crypto.randomUUID` solo
 * existe con HTTPS; `getRandomValues` funciona también en HTTP.
 */
function nuevoId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Cierra todos los proxies con error: los servicios se reconectan por su cuenta. */
function cerrarProxiesConError(): void {
  for (const proxy of [...proxies.values()]) {
    proxy.recibir({ tipo: 'error', id: '', readyState: CERRADO });
  }
}

function latir(): void {
  puerto?.postMessage({ tipo: 'latido', ids: [...proxies.keys()] });
}

function obtenerPuerto(): MessagePort | null {
  if (puerto !== undefined) return puerto;
  if (typeof SharedWorker === 'undefined') return (puerto = null);

  try {
    const worker = new SharedWorker(new URL('./eventSourceCompartido.worker.ts', import.meta.url), {
      type: 'module',
      name: 'lefarma-sse',
    });
    puerto = worker.port;
    puerto.onmessage = (e: MessageEvent<MensajeSalida>) => proxies.get(e.data.id)?.recibir(e.data);
    puerto.start();
    // Si el script del worker no carga (p. ej. 404 tras un despliegue), se vuelve a EventSource
    // directo: los proxies reciben error, los servicios reconectan y ya no se usa el worker.
    worker.onerror = () => {
      puerto = null;
      cerrarProxiesConError();
    };
    // Al cerrar la pestaña se avisa al worker para que suelte la conexión si ya nadie la usa.
    window.addEventListener('pagehide', (e) => {
      if (e.persisted) return;
      for (const proxy of [...proxies.values()]) proxy.close();
    });
    // El latido mantiene vivas las suscripciones; al volver del bfcache o de estar congelada,
    // el worker contesta con error las que ya soltó y la pestaña se reconecta.
    setInterval(latir, LATIDO_MS);
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) latir();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') latir();
    });
  } catch {
    puerto = null;
  }
  return puerto;
}

class EventSourceCompartido implements FuenteEventos {
  readyState = 0;
  onopen: ((evento: Event) => void) | null = null;
  onerror: ((evento: Event) => void) | null = null;
  private readonly escuchas = new Map<string, Set<(evento: MessageEvent) => void>>();

  constructor(
    private readonly id: string,
    private readonly canal: MessagePort
  ) {}

  addEventListener(tipo: string, escucha: (evento: MessageEvent) => void): void {
    const lista = this.escuchas.get(tipo) ?? new Set();
    lista.add(escucha);
    this.escuchas.set(tipo, lista);
  }

  recibir(mensaje: MensajeSalida): void {
    if (this.readyState === CERRADO) return;

    if (mensaje.tipo === 'open') {
      this.readyState = 1;
      this.onopen?.(new Event('open'));
    } else if (mensaje.tipo === 'error') {
      this.readyState = mensaje.readyState;
      if (mensaje.readyState === CERRADO) proxies.delete(this.id);
      this.onerror?.(new Event('error'));
    } else {
      const evento = new MessageEvent(mensaje.evento, {
        data: mensaje.data,
        lastEventId: mensaje.lastEventId,
      });
      this.escuchas.get(mensaje.evento)?.forEach((escucha) => escucha(evento));
    }
  }

  close(): void {
    if (this.readyState === CERRADO) return;
    this.readyState = CERRADO;
    proxies.delete(this.id);
    this.canal.postMessage({ tipo: 'cerrar', id: this.id });
  }
}

/** Usuario del JWT, para que dos sesiones distintas nunca compartan stream. */
function sujetoDelToken(token: string): string {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    const sujeto =
      payload.sub ??
      payload.nameid ??
      payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'];
    if (sujeto) return String(sujeto);
  } catch {
    // Token sin formato JWT: se usa completo.
  }
  return token;
}

/**
 * Abre un stream SSE compartido. `ruta` identifica el stream (sin ticket), `token` el usuario y
 * `eventos` los nombres de evento que la pestaña escuchará.
 */
export function abrirEventSourceCompartido(
  url: string,
  ruta: string,
  token: string,
  eventos: readonly string[]
): FuenteEventos {
  const canal = obtenerPuerto();
  if (!canal) return new EventSource(url);

  const id = nuevoId();
  const proxy = new EventSourceCompartido(id, canal);
  proxies.set(id, proxy);
  canal.postMessage({
    tipo: 'abrir',
    id,
    clave: `${ruta}|${sujetoDelToken(token)}`,
    url,
    eventos: [...eventos],
  });
  return proxy;
}
