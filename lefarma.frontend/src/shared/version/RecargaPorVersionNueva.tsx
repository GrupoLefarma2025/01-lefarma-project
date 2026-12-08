import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { recargarSiHayVersionNueva } from './deteccionVersion';

export function RecargaPorVersionNueva() {
  const { pathname } = useLocation();

  useEffect(() => {
    recargarSiHayVersionNueva();
  }, [pathname]);

  return null;
}
