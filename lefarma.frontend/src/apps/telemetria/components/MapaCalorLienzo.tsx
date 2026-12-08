import { useEffect, useRef } from 'react';
import { colorCalor } from '../utils';

export interface PuntoCalor {
  x: number;
  y: number;
  valor: number;
}

interface Props {
  ancho: number;
  alto: number;
  puntos: PuntoCalor[];
  maximo: number;
  tamanoCelda?: number;
  radio?: number;
  mezclar: boolean;
  titulo: string;
}

export function MapaCalorLienzo({
  ancho,
  alto,
  puntos,
  maximo,
  tamanoCelda,
  radio = 26,
  mezclar,
  titulo,
}: Props) {
  const lienzoRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const lienzo = lienzoRef.current;
    if (!lienzo || !ancho || !alto) return;

    const densidad = Math.min(2, window.devicePixelRatio || 1);
    lienzo.width = Math.round(ancho * densidad);
    lienzo.height = Math.round(alto * densidad);

    const contexto = lienzo.getContext('2d');
    if (!contexto) return;
    contexto.scale(densidad, densidad);
    contexto.clearRect(0, 0, ancho, alto);

    const tope = Math.max(1, maximo);

    if (tamanoCelda) {
      for (const punto of puntos) {
        if (!punto.valor) continue;
        contexto.fillStyle = colorCalor(punto.valor, tope);
        contexto.fillRect(punto.x, punto.y, tamanoCelda, tamanoCelda);
      }
      return;
    }

    const muestra = document.createElement('canvas');
    muestra.width = 128;
    muestra.height = 128;
    const pincel = muestra.getContext('2d');
    if (!pincel) return;

    const degradado = pincel.createRadialGradient(64, 64, 0, 64, 64, 64);
    degradado.addColorStop(0, 'rgba(235, 108, 54, 0.85)');
    degradado.addColorStop(0.45, 'rgba(235, 108, 54, 0.4)');
    degradado.addColorStop(1, 'rgba(235, 108, 54, 0)');
    pincel.fillStyle = degradado;
    pincel.fillRect(0, 0, 128, 128);

    for (const punto of puntos) {
      const intensidad = Math.min(1, punto.valor / tope);
      const tamano = radio * (0.65 + 0.9 * intensidad);
      contexto.globalAlpha = 0.3 + 0.7 * intensidad;
      contexto.drawImage(muestra, punto.x - tamano, punto.y - tamano, tamano * 2, tamano * 2);
    }
    contexto.globalAlpha = 1;
  }, [ancho, alto, puntos, maximo, tamanoCelda, radio]);

  return (
    <canvas
      ref={lienzoRef}
      role="img"
      aria-label={titulo}
      className="pointer-events-none absolute inset-0 block h-full w-full"
      style={{ mixBlendMode: mezclar ? 'multiply' : 'normal' }}
    />
  );
}
