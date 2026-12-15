import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CircleHelp, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';

function urlApi(): string {
  const base = import.meta.env.VITE_API_URL || '/api';
  return new URL(base, window.location.origin).href.replace(/\/$/, '');
}

function promptInstalacion(url: string): string {
  return `Instala el MCP sql-lefarma de Grupo Lefarma en este equipo:
1. Desde el clon del repo Lefarma (P:\\Trabajo\\01-lefarma-project) ejecuta:
   dotnet publish lefarma.mcp/SqlLefarma.Mcp -c Release -o "$env:LOCALAPPDATA\\Programs\\sql-lefarma"
   Si sql-lefarma.exe ya existe y está en uso, renombra el viejo antes de publicar en lugar de cerrar otros clientes.
2. Regístralo en este cliente como servidor MCP stdio llamado sql-lefarma con el comando
   %LOCALAPPDATA%\\Programs\\sql-lefarma\\sql-lefarma.exe, sin argumentos y sin poner la API key en el archivo de configuración.
   En Claude Code: claude mcp add sql-lefarma --scope user -- "%LOCALAPPDATA%\\Programs\\sql-lefarma\\sql-lefarma.exe"
3. La API es ${url}. Si la variable de usuario SQL_LEFARMA_API_URL no tiene ese valor, pídeme que la cree yo con
   setx SQL_LEFARMA_API_URL "${url}"
4. Si la variable de usuario SQL_LEFARMA_API_KEY no existe, pídeme que la cree yo con
   setx SQL_LEFARMA_API_KEY "lfk_..." (la API key sale de Lefarma → Perfil → Configuración → Mis API keys). No me pidas la llave en el chat.
5. Reinicia o reconecta el MCP y comprueba con sql_list_environments que responde mi usuario y las conexiones.
6. Lee las instrucciones del servidor: solo lectura; toda modificación va a la bandeja con sql_queue_add; sql_queue_get muestra estado, resultado, versiones y mensajes; sql_queue_update crea una versión nueva (v+1) para iterar.`;
}

export function AyudaMcpDialog() {
  const campo = useRef<HTMLTextAreaElement>(null);
  const [copiado, setCopiado] = useState(false);
  const [url] = useState(urlApi);
  const prompt = promptInstalacion(url);

  const copiar = async () => {
    let ok = false;
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(prompt);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok && campo.current) {
      campo.current.focus();
      campo.current.select();
      ok = document.execCommand('copy');
    }
    if (ok) {
      setCopiado(true);
      toast.success('Prompt copiado.');
    } else {
      toast.error('No se pudo copiar; selecciónalo y cópialo manualmente.');
    }
  };

  return (
    <Dialog onOpenChange={() => setCopiado(false)}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <CircleHelp className="mr-1 h-4 w-4" /> Ayuda
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Conecta tu agente con el MCP sql-lefarma</DialogTitle>
          <DialogDescription>
            El agente (Claude Code, OpenCode, Cursor…) lee las bases con tu perfil y deja los cambios en tu bandeja para
            que una persona los ejecute.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">1. Crea tu API key</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Abre{' '}
              <Link to="/perfil/configuracion" className="font-medium text-primary underline underline-offset-2">
                Perfil → Configuración
              </Link>{' '}
              y, en «Mis API keys», crea una con el nombre del equipo o del agente y su vigencia (puede no expirar).
            </li>
            <li>Cópiala en ese momento: solo se muestra una vez.</li>
            <li>
              Actúa con tus permisos: <code>sql.ver</code> para leer y <code>sql.gestionar</code> para la bandeja y el
              conocimiento. Si se pierde o se filtra, revócala ahí y crea otra.
            </li>
          </ol>
        </section>

        <section className="space-y-2 text-sm">
          <h3 className="font-semibold">2. Guárdala en tu equipo</h3>
          <p className="text-muted-foreground">
            En una terminal tuya, no en el chat del agente, y luego reabre el agente:
          </p>
          <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs">
            {`setx SQL_LEFARMA_API_KEY "lfk_..."\nsetx SQL_LEFARMA_API_URL "${url}"`}
          </pre>
        </section>

        <section className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold">3. Pide al agente que lo instale</h3>
            <Button type="button" size="sm" onClick={() => void copiar()}>
              {copiado ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}
              {copiado ? 'Copiado' : 'Copiar prompt'}
            </Button>
          </div>
          <Textarea
            ref={campo}
            readOnly
            value={prompt}
            rows={14}
            className="resize-none font-mono text-xs"
            onFocus={(e) => e.currentTarget.select()}
          />
        </section>
      </DialogContent>
    </Dialog>
  );
}
