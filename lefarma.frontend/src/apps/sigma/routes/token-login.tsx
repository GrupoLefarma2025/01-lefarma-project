import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuthStore } from '@/shared/auth/authStore';
import { decryptLoginToken } from '@/apps/sigma/lib/loginToken';

function resolveTarget(page: string | null, params: URLSearchParams, pathname: string): string {
  const restantes = new URLSearchParams(params);
  restantes.delete('tkn_login');
  restantes.delete('page');
  const query = restantes.toString();
  const suffix = query ? `?${query}` : '';

  if (!page) {
    const segments = pathname.split('/').filter(Boolean);
    const lastSegment = segments[segments.length - 1]?.toLowerCase();

    if (!lastSegment || lastSegment === 'login' || lastSegment === 'sigma') {
      return `/SIGMA/home${suffix}`;
    }

    return `${pathname}${suffix}`;
  }

  const clean = page.trim().replace(/^\/+/, '').replace(/^(SIGMA|sigma)\//, '');

  if (
    !clean ||
    clean.includes(':') ||
    clean.includes('\\') ||
    clean.split('/').includes('..')
  ) {
    return `/SIGMA/home${suffix}`;
  }

  return `/SIGMA/${clean}${suffix}`;
}

export default function TokenLogin() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const token = params.get('tkn_login');

    if (!token) {
      navigate('/SIGMA', { replace: true });
      return;
    }

    (async () => {
      try {
        const credentials = decryptLoginToken(token);
        if (!credentials) {
          throw new Error('Token de acceso inválido');
        }

        await useAuthStore.getState().loginStepOne(credentials.username);

        const domains = useAuthStore.getState().availableDomains;
        const domain = domains.find(
          (candidate) => candidate.toLowerCase() === credentials.domain.toLowerCase()
        );
        if (!domain) {
          throw new Error('Dominio del token no disponible para el usuario');
        }

        await useAuthStore.getState().loginStepTwo(credentials.password, domain, {
          requireContextSelection: false,
        });

        navigate(resolveTarget(params.get('page'), params, location.pathname), { replace: true });
      } catch (err) {
        const detail = (err as { message?: unknown } | null)?.message;
        const message =
          typeof detail === 'string' && detail
            ? detail
            : 'El enlace de acceso es inválido o expiró. Inicia sesión normalmente.';
        setError(message);
        setTimeout(() => navigate('/SIGMA', { replace: true }), 2500);
      }
    })();
  }, [params, location.pathname, navigate]);

  return (
    <div className="flex h-screen w-full flex-col items-center justify-center gap-3">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      <p className="text-sm text-muted-foreground">
        {error || 'Iniciando sesión...'}
      </p>
    </div>
  );
}
