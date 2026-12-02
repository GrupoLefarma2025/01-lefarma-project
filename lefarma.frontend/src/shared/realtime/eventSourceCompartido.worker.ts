/**
 * SharedWorker que mantiene UNA conexión SSE real por clave (ruta + usuario) para todas las
 * pestañas del navegador. Sin HTTPS el navegador solo permite 6 conexiones a un mismo
 * servidor; si cada pestaña abriera las suyas, con tres pestañas ya no saldría ninguna
 * petición más. Cada pestaña se suscribe por su puerto y recibe los mismos eventos.
 */

type MensajeEntrada =
  | { tipo: 'abrir'; id: string; clave: string; url: string; eventos: string[] }
  | { tipo: 'cerrar'; id: string };

export type MensajeSalida =
  | { tipo: 'open'; id: string }
  | { tipo: 'error'; id: string; readyState: number }
  | { tipo: 'evento'; id: string; evento: string; data: string; lastEventId: string };

/** `Omit` que se reparte sobre cada variante de la unión. */
type SinId<T> = T extends unknown ? Omit<T, 'id'> : never;

interface Conexion {
  fuente: EventSource;
  /** El navegador ya reporta un error en esta fuente: la siguiente suscripción la reemplaza. */
  fallo: boolean;
  eventos: Set<string>;
  suscriptores: Map<string, MessagePort>;
}

const conexiones = new Map<string, Conexion>();
const claveDeSuscriptor = new Map<string, string>();

function enviar(conexion: Conexion, mensaje: SinId<MensajeSalida>): void {
  for (const [id, puerto] of conexion.suscriptores) {
    puerto.postMessage({ ...mensaje, id });
  }
}

function escucharEvento(conexion: Conexion, evento: string): void {
  conexion.fuente.addEventListener(evento, (e: MessageEvent) => {
    enviar(conexion, {
      tipo: 'evento',
      evento,
      data: typeof e.data === 'string' ? e.data : String(e.data),
      lastEventId: e.lastEventId,
    });
  });
}

function crearFuente(conexion: Conexion, clave: string, url: string): void {
  const fuente = new EventSource(url);
  conexion.fuente = fuente;
  conexion.fallo = false;

  fuente.onopen = () => {
    if (conexion.fuente !== fuente) return;
    conexion.fallo = false;
    enviar(conexion, { tipo: 'open' });
  };

  fuente.onerror = () => {
    if (conexion.fuente !== fuente) return;
    conexion.fallo = true;
    enviar(conexion, { tipo: 'error', readyState: fuente.readyState });
    if (fuente.readyState === EventSource.CLOSED) {
      for (const id of conexion.suscriptores.keys()) claveDeSuscriptor.delete(id);
      conexiones.delete(clave);
    }
  };

  for (const evento of conexion.eventos) escucharEvento(conexion, evento);
}

function abrir(puerto: MessagePort, mensaje: Extract<MensajeEntrada, { tipo: 'abrir' }>): void {
  let conexion = conexiones.get(mensaje.clave);

  if (!conexion) {
    conexion = {
      fuente: null as unknown as EventSource,
      fallo: false,
      eventos: new Set(mensaje.eventos),
      suscriptores: new Map(),
    };
    conexiones.set(mensaje.clave, conexion);
    crearFuente(conexion, mensaje.clave, mensaje.url);
  } else {
    for (const evento of mensaje.eventos) {
      if (conexion.eventos.has(evento)) continue;
      conexion.eventos.add(evento);
      escucharEvento(conexion, evento);
    }
    // Una fuente que ya falló se reemplaza con el ticket nuevo de quien se suscribe.
    if (conexion.fallo) {
      conexion.fuente.close();
      crearFuente(conexion, mensaje.clave, mensaje.url);
    }
  }

  conexion.suscriptores.set(mensaje.id, puerto);
  claveDeSuscriptor.set(mensaje.id, mensaje.clave);

  if (conexion.fuente.readyState === EventSource.OPEN) {
    puerto.postMessage({ tipo: 'open', id: mensaje.id } satisfies MensajeSalida);
  }
}

function cerrar(id: string): void {
  const clave = claveDeSuscriptor.get(id);
  claveDeSuscriptor.delete(id);
  if (!clave) return;

  const conexion = conexiones.get(clave);
  if (!conexion) return;

  conexion.suscriptores.delete(id);
  if (conexion.suscriptores.size === 0) {
    conexion.fuente.close();
    conexiones.delete(clave);
  }
}

const alcance = self as unknown as { onconnect: ((evento: MessageEvent) => void) | null };

alcance.onconnect = (evento: MessageEvent) => {
  const puerto = evento.ports[0];
  puerto.onmessage = (e: MessageEvent<MensajeEntrada>) => {
    if (e.data.tipo === 'abrir') abrir(puerto, e.data);
    else if (e.data.tipo === 'cerrar') cerrar(e.data.id);
  };
  puerto.start();
};
