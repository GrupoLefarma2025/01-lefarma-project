import { useEffect, useMemo, useState } from 'react';
import type { SegmentoMapa } from '../components/rutaMapa.types';
import { costosRutaApi } from './costosRuta.api';

type Punto = [number, number];

interface TrazoResuelto {
  puntos: Punto[];
  estimado: boolean;
}

const OSRM = 'https://router.project-osrm.org/route/v1/driving';

const resueltos = new Map<string, TrazoResuelto>();
const enCurso = new Map<string, Promise<TrazoResuelto>>();

function claveDe([desde, hasta]: Punto[]): string {
  return [...desde, ...hasta].map((valor) => valor.toFixed(5)).join(',');
}

function faltaTrazo(segmento: SegmentoMapa): boolean {
  return segmento.tipo !== 'transporte' && segmento.puntos.length === 2;
}

async function desdeNavegador([desde, hasta]: Punto[]): Promise<Punto[] | null> {
  try {
    const respuesta = await fetch(
      `${OSRM}/${desde[1]},${desde[0]};${hasta[1]},${hasta[0]}?overview=full&geometries=geojson`,
      { signal: AbortSignal.timeout(12_000), referrerPolicy: 'no-referrer' },
    );
    if (!respuesta.ok) return null;
    const datos = (await respuesta.json()) as {
      routes?: { geometry?: { coordinates?: Punto[] } }[];
    };
    const coordenadas = datos.routes?.[0]?.geometry?.coordinates ?? [];
    return coordenadas.length > 1 ? coordenadas.map(([lng, lat]) => [lat, lng]) : null;
  } catch {
    return null;
  }
}

async function desdeServidor(puntos: Punto[]): Promise<Punto[] | null> {
  try {
    const { data } = await costosRutaApi.trazo(puntos.map(([lat, lng]) => ({ lat, lng })));
    const tramo = data.data?.tramos[0];
    return data.success && tramo && !tramo.estimado && tramo.puntos.length > 1 ? tramo.puntos : null;
  } catch {
    return null;
  }
}

async function resolver(puntos: Punto[]): Promise<TrazoResuelto> {
  const trazo = (await desdeServidor(puntos)) ?? (await desdeNavegador(puntos));
  return { puntos: trazo ?? puntos, estimado: trazo === null };
}

function pedirTrazo(puntos: Punto[]): Promise<TrazoResuelto> {
  const clave = claveDe(puntos);
  const previa = enCurso.get(clave);
  if (previa) return previa;
  const nueva = resolver(puntos).then((trazo) => {
    enCurso.delete(clave);
    if (!trazo.estimado) resueltos.set(clave, trazo);
    return trazo;
  });
  enCurso.set(clave, nueva);
  return nueva;
}

export function useTrazoCarretera(segmentos: SegmentoMapa[]): {
  segmentos: SegmentoMapa[];
  trazando: boolean;
  estimados: number;
} {
  const firma = useMemo(
    () => segmentos.filter(faltaTrazo).map((segmento) => claveDe(segmento.puntos)).join('|'),
    [segmentos],
  );
  const [trazos, setTrazos] = useState<Record<string, TrazoResuelto>>({});
  const [firmaLista, setFirmaLista] = useState('');

  useEffect(() => {
    if (firma === '') return;
    let vigente = true;
    void (async () => {
      for (const clave of new Set(firma.split('|'))) {
        const [latO, lngO, latD, lngD] = clave.split(',').map(Number);
        const trazo = resueltos.get(clave) ?? await pedirTrazo([[latO, lngO], [latD, lngD]]);
        if (!vigente) return;
        setTrazos((previo) => ({ ...previo, [clave]: trazo }));
      }
      setFirmaLista(firma);
    })();
    return () => {
      vigente = false;
    };
  }, [firma]);

  return useMemo(() => {
    const pares = segmentos.map((segmento) => ({
      segmento,
      trazo: faltaTrazo(segmento) ? trazos[claveDe(segmento.puntos)] : undefined,
    }));
    return {
      segmentos: pares.map(({ segmento, trazo }) => (trazo ? { ...segmento, puntos: trazo.puntos } : segmento)),
      trazando: firma !== '' && firmaLista !== firma,
      estimados: pares.filter(({ trazo }) => trazo?.estimado).length,
    };
  }, [segmentos, trazos, firma, firmaLista]);
}
