# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merged with project-specific instructions for Lefarma.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write integration tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write an integration test that reproduces it, then make it pass" (no unit tests: see section 6)
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

## 5. Cero comentarios en el código propio

**El código se explica con nombres, no con comentarios.** No escribas comentarios
en el código: ni de línea, ni de bloque, ni documentación `///` en C#. Aplica a
código nuevo, refactorizaciones y limpiezas (la regla se cumplió a todo el
proyecto en el commit `28229ce8`).

- Nada de comentarios explicativos, `TODO`, `FIXME`, separadores del tipo
  `// ----------` ni doc-comments. Si algo necesita explicación, va en
  `lefarma.docs/` o en el mensaje del commit, no dentro del archivo.
- Al quitar el único contenido de un bloque (`catch`, `if`), no lo rellenes con
  un comentario: elimina el bloque si sobra, o deja el `catch {}` vacío (el
  proyecto ya permite `allowEmptyCatch`).

Excepciones: solo comentarios funcionales para una herramienta.

- Directivas que el compilador o los linters necesitan: `// @ts-expect-error`,
  `// @ts-ignore`, `// @ts-nocheck`, `// eslint-disable-next-line`,
  `/* eslint-disable */`, `// @vite-ignore`, `// prettier-ignore`,
  `/* __PURE__ */`, `/// <reference ...>`.
- Cabeceras de los scripts de `lefarma.database/`, que documentan migraciones ya
  aplicadas.

## 6. Verificación de tests: se miden, no se dan por buenos

**Decisión del 02-dic-2026: no se escriben tests unitarios nuevos** (ni Vitest de
componentes o funciones, ni xUnit con base en memoria o mocks). Solo se agregan
**tests de integración** (`lefarma.backend/tests/Lefarma.IntegrationTests`, contra la
API y la base reales) y **tests adversariales**: un agente distinto, en contexto
nuevo y sin ver la conversación que escribió el código, intenta romperlo; cada fallo
aceptado se convierte en un test de integración que falla sin el arreglo. Motivo: la
IA que escribe el código y sus unitarios comparte los mismos puntos ciegos.
El mismo día se **eliminaron todos los tests unitarios** (Vitest del frontend y el
proyecto `Lefarma.Tests`) junto con Vitest, Testing Library, jsdom y fast-check.

Los tests de integración y adversariales **no se borran** para «testear con IA». La medición de
Stryker (23-nov-2026) sobre `lefarma.frontend/src/apps/viaticos/services/calculoViaje.ts`
con los tests de viáticos dio 857 mutantes, 362 muertos y 315 vivos: **42 % global
y 53 % sobre el código cubierto**. Cobertura alta no es protección real.

Reglas al escribir o tocar tests:

- **Mutación puntual antes de dar por buena una prueba**: invertir una comparación,
  cambiar `&&` por `||`, quitar un `?.`, mover un decimal o un literal de dinero.
  Si el test sigue verde, no prueba nada; reescribe el caso.
- **Revisión adversarial**: al revisar código con tests, dos pasadas independientes
  (una en contexto nuevo, sin la conversación que lo escribió) y un juez que acepta
  o rechaza cada fallo; por cada fallo aceptado se exige un test que falle sin el
  arreglo.
- **Invariantes, no solo ejemplos**: el total es la suma de sus partes, nunca
  negativo, el orden se conserva.
- **Nada de tests espejo**: los fixtures salen de datos reales; repetir la
  implementación en el test no detecta errores.
- **No «arregles» un test cambiando la expectativa** para que pase. Si el
  comportamiento cambió de verdad, se actualiza el test y se explica en el commit.
- Si al cerrar una tarea falla un test ajeno al cambio, se dice en el resultado; no
  se ignora ni se borra.

---

# Lefarma Project — Agent Reference

Only facts that change how you work. If a line is obvious from file names, it doesn't belong here.

## Repo Layout

```
01-lefarma-project/
├── lefarma.backend/          # .NET 10 Web API (single project: Lefarma.API)
│   ├── src/Lefarma.API/      # API, Features/, Infrastructure/, Shared/
│   └── tests/                # Lefarma.IntegrationTests (único proyecto de tests)
├── lefarma.frontend/         # React 19 + Vite + TypeScript SPA
├── lefarma.database/         # Manual SQL Server migration scripts (no EF migrations)
├── lefarma.mcp/              # MCP sql-lefarma (C#, stdio): habla solo con api/sql-agente
└── lefarma.docs/             # Project docs, specs, plans, reports
```

## Developer Commands

### Frontend (`lefarma.frontend/`)
```bash
npm run dev          # Vite dev server, port 5173
npm run build        # tsc + vite build
npm run lint         # eslint . --ext ts,tsx --max-warnings 0
npm run format       # prettier write src/**/*.{ts,tsx,json,css,md}
```

### Backend (`lefarma.backend/`)
```bash
cd src/Lefarma.API
dotnet build         # build the API
dotnet test ../../tests/Lefarma.IntegrationTests/   # integration tests
```

### Run both (PowerShell)
```powershell
./init.ps1           # launches backend + frontend concurrently
```
> ⚠️ `init.ps1` prints port 5134 for the backend, but the real backend URL is `http://localhost:5174` (Vite proxy and env files agree on this). Use 5174 as the source of truth.

## Índice de código: codegraph (obligatorio)

codegraph es el único indexador de código del repo (índice en `.codegraph/`, MCP `codegraph_explore`). No instales ni uses otros (graphify, tgrep, codebase-memory-mcp se retiraron el 09-dic-2026).

- **Después de cada cambio** (crear, editar, borrar o mover archivos, y tras `git pull`, `merge` o `rebase`), ejecuta desde la raíz del repo, antes de volver a consultar el código o de dar la tarea por terminada:
  ```bash
  codegraph sync .
  ```
- Si `sync` responde «could not acquire the file lock» y el PID que menciona es el de `.codegraph/daemon.pid`, es el vigilante de codegraph sincronizando por su cuenta: reintenta en unos segundos. No uses `codegraph unlock` ni borres el `.lock` mientras ese proceso exista.
- Si `codegraph status .` avisa que el índice viene de un motor anterior (por ejemplo, después de `codegraph upgrade`), reconstrúyelo completo con `codegraph index .`.
- Consulta el código con `codegraph_explore` (o `codegraph explore "<símbolos o pregunta>"` en la terminal) antes de usar grep o leer archivos a mano.

## MCP sql-lefarma (SQL Server)

Para leer bases de Grupo Lefarma y proponer cambios usa el MCP `sql-lefarma` (código en `lefarma.mcp/SqlLefarma.Mcp/`). Instalación, variables, registro en cada cliente y un prompt para copiar y pegar: [`lefarma.mcp/SqlLefarma.Mcp/README.md`](lefarma.mcp/SqlLefarma.Mcp/README.md).

- Habla solo con `api/sql-agente` usando la API key personal (`SQL_LEFARMA_API_KEY`, se crea en Perfil → Configuración). Actúa con los permisos de su dueño: `sql.ver` para leer y `sql.gestionar` para la bandeja y el conocimiento.
- **Solo lectura.** `sql_query` acepta un SELECT o WITH y corre con la credencial de solo lectura. Si el SQL modifica algo, el MCP devuelve error sin tocar la base. No intentes rodearlo por otra vía.
- **Toda modificación va al buzón** con `sql_queue_add`: empieza con `USE <base>;`, es idempotente (NOT EXISTS), trae el SELECT de ensayo y rollback. Una persona la ejecuta en Configuración → SQL.
- Antes de tocar la base viva busca con `sql_search_knowledge` y, si ya tienes un SQL, con `sql_search_queries` (`sql`) para reutilizar uno parecido. Lo que descubras de una tabla, rutina o proceso guárdalo con `sql_record_knowledge` (un hallazgo suelto, con tipo `nota`) y enlázalo con `sql_link_knowledge`; ese conocimiento es general. La bandeja, las consultas aprendidas y el historial son del perfil de la llave.
- Artricenter_Produccion y Artricenter_ProduccionDev están en compatibility_level 100: sin `CREATE OR ALTER` ni `STRING_AGG`; usa `TRY_CAST`.

## Architecture & Conventions

### Backend
- Single ASP.NET Core project: `Lefarma.API`. Clean-ish structure under `Features/`, `Infrastructure/`, `Domain/`, `Shared/`.
- Controllers live in `Features/` by domain.
- DbContext: `Infrastructure/Data/ApplicationDbContext.cs`.
- EF Core is used for querying/mapping, but **schema changes are managed by manual SQL scripts in `lefarma.database/`**, not EF migrations.
- Authorization: role-based policies (`RequireAdministrator`, `RequireManager`, `RequireFinance`) plus permission-based `[HasPermission("x")]`. Permissions are auto-registered from `Permissions` constants.
- JWT uses a symmetric key and `ClockSkew = TimeSpan.Zero` — tokens are intolerant of clock drift.
- Serilog writes JSON logs to `logs/wide-events-*.json`; read them with a JSON viewer, not a text tail.
- Development-only `DevToken` middleware (`appsettings.Development.json`) bypasses auth when the `DevToken` header is present. Never enable in production.
- Database seeder is registered in DI but **commented out** in `Program.cs`. Uncomment only if you intend to seed.
- Static uploads are served under `/api/media/archivos` (and legacy `/media/archivos`). Base path: `wwwroot/media/archivos` by default.

### Frontend
- React 19 + Vite 7 + TypeScript 5.9. Path alias `@/` maps to `src/`.
- `tsconfig.json` uses `strict: true` and `noUnusedLocals: false` / `noUnusedParameters: false`.
- Routing: React Router 7, defined in `src/routes/AppRoutes.tsx`.
- State: Zustand + Jotai (mixed usage). Forms: React Hook Form + Zod.
- Tables: TanStack Table. Charts: Recharts. Rich text: TinyMCE.
- UI components: shadcn/ui built on Radix primitives in `src/components/ui/`.
- Vite dev proxy: `/api` → `http://localhost:5174`. The backend must run separately.
- API base URL is set in `.env` / `.env.development` as `http://localhost:5174/api`.
- `BASE_URL_PATH` controls the Vite base path (default `/`).

### Database
- **Do NOT run `dotnet ef migrations`**. Manual SQL scripts in `lefarma.database/` are the source of truth.
- Scripts are numbered (`000_`, `001_`, `002_`, ..., `024_`, `06_`, `06B_`). There are gaps and inconsistent prefixes; apply in chronological order, not alphabetical.
- Three connection strings: `DefaultConnection` (Lefarma main), `AsokamConnection` (legacy Asokam), `AsistenciasConnection` (attendance system on `192.168.1.5`).

## Planning a New Feature or Module (mandatory)

Planning artifacts live in `lefarma.docs/<modulo>/` with a fixed structure. Follow it exactly — do not invent new folders or naming schemes.

### Structure

```
lefarma.docs/<modulo>/
├── decisiones/     # ADRs: NNNNN_descripcion.md (5-digit, e.g. 00001_esquema-datos-educacion-medica.md)
├── tareas/         # Task files: same number as the ADR they implement (tareas/00001_* implements decisiones/00001_*)
├── diagramas/      # Diagrams: <adr-number>_<tipo>_<nombre>.html (e.g. 000001_er_esquema_completo.html)
└── referencias/    # ONLY pdf/ (originals) and pdf-to-md/ (markdown conversions). No other source folders.
```

- Diagram numbers reference the ADR (`000001` → ADR `00001`), NOT a per-diagram sequence. One module has `000001_er_*`, `000001_arquitectura_*`, `000001_proceso_*`.
- Files in `decisiones/` are our own planning, never cite them as sources. Valid sources: only `referencias/pdf/` and `referencias/pdf-to-md/`.

### ADR format (decisiones/)

- Frontmatter: `fecha_creacion`, `fecha_modificacion`, `resumen`.
- Body (Nygard-based, ordered): `Status`, índice, Decisión (short), fases with the deep "why" (not just "what"), validación against legacy systems, Consequences, anexo listing fuentes.
- `Status` values: `Proposed` | `Accepted` | `Deprecated` | `Superseded`. Put it as the first `##` section after frontmatter, before Índice.
- `Consequences` section: positive, negative, and neutral outcomes that follow from the decision. May trigger follow-up ADRs (note them here).
- Superseding: when a decision is replaced, do NOT rewrite the original ADR. Mark its `Status` as `Superseded by ADR-NNNNN` and create a new ADR referencing it.
- Citations: source filename + literal quoted text. Never "guía #N" or "renglón N".

### Database planning rules

- Schema changes: a new numbered manual SQL script under `lefarma.database/<modulo>/`. Never EF migrations. Do NOT apply scripts to any database unless the user explicitly asks.
- Columns: `id_*` (not `codigo_*`), `fecha DATE` (not `anio`).
- Audit columns (`activo`, `fecha_creacion_modificacion`, `id_usuario_creacion/modificacion`) ONLY on master/aggregate tables. Child rows are physically deleted (hard DELETE) — no soft-delete flags on children.
- Catalogs: create our own catalog tables with physical FK. Asokam is a read-only legacy reference — never assume a catalog exists there (verified missing: tipo_gerencia, municipio, quirófanos).

### Diagrams

- ONE consolidated ER per module (`*_er_esquema_completo.html`): all tables with full columns, types, PK/FK, computed formulas, CHECK/UNIQUE constraints. Not one file per table.
- Use the `diagram-design` skill with the project custom skin (accent `#eb6c36`): 4px grid, orthogonal connectors (r=8), label masks with 6–10px gaps, max 2 accent uses, mono font only for technical content, no JetBrains Mono.
- Validate diagrams by DOM inspection (element counts, no empty text nodes, all tables/columns present) — never by screenshot.

## Documentation & Diagram Pipeline (Educación Médica)

Proven workflow for planning and documenting modules. Living artifacts in `lefarma.docs/educacion-medica/`:

- `reglas-negocio.md` — master business doc: AS-IS §4 (32 steps), TO-BE rules §5, data model §6 (includes ER Mermaid §6.4 + state machine §6.5), glossary §9.
- `decisiones/00001_esquema-datos-educacion-medica.md` — technical ADR: tables, endpoints, screens (§3.1), permissions (§3.2).
- `tareas/00001_*` — phase plan; keep it in sync with the ADR (screens/endpoints/permisos).
- `presentacion-proceso.md` — business presentation for process owners (no tech terms, no document references, business voice, confirm-list at the end).
- `explicacion-proceso.docx` — consolidated synthesis (pandoc, 8 embedded diagrams). Its MD source was deleted by the user; rebuild from the DOCX/memory if needed.
- `diagramas/` — inventory: 4 legacy HTML (er_esquema_completo, arquitectura_modulo, proceso_operativo, flujo_general) + 3 new HTML with project skin (flujo_as-is_proceso, arquitectura_to-be_modulo, timeline_desarrollo_fases) + 5 Mermaid pairs `000001_*_mermaid.{mmd,svg}` (flujo AS-IS, state machine, arquitectura, ER, timeline) + PNG renders used in exports.

### Diagrams — three methods

1. **Standalone HTML with project skin** → `diagram-design` skill. Skin tokens: paper `#f5f5f5`, ink `#2d3142`, muted `#4f5d75`, soft `#7a8399`, accent `#eb6c36`; fonts Geist / Geist Mono / Instrument Serif. Validate by DOM inspection (counts, no empty text nodes), never screenshot.
2. **Mermaid** → `pretty-mermaid` skill (`node scripts/render.mjs --format svg --theme github-light`). Supports ONLY flowchart/sequence/state/class/ER — **no pie**. Render one file at a time (batch loses files silently). First render after auto-installing `beautiful-mermaid` may fail (ESM loader warning) — just retry.
3. **Mermaid code blocks inside MD** (Obsidian renders them automatically).

Naming: `000001_<tipo>_<nombre>` (6 digits reference the ADR: `000001` → ADR `00001`).

### Exporting to DOCX / PDF

- **Pandoc portable** (no install): download the windows-x86_64 zip from https://github.com/jgm/pandoc/releases, extract to `%TEMP%\opencode\pandoc`, run `pandoc.exe` directly.
- **Images must be PNG** — pandoc on Windows can't embed SVG without `rsvg-convert` (not installed). Convert HTML/SVG → PNG by opening `file:///` in Chrome DevTools and taking a fullPage screenshot.
- **Image paths resolve against the CWD, not the input file**: run pandoc from the folder that contains the MD (or use `--resource-path`).
- **DOCX:** `pandoc file.md -o out.docx --standalone`. Verify by unzipping the docx and checking `word/media/` + `document.xml` (tables count, image count).
- **PDF:** `pandoc --standalone --embed-resources --css=style.css -o out.html file.md`, then headless browser: `msedge --headless --print-to-pdf=out.pdf --print-to-pdf-no-header --no-pdf-header-footer file:///.../out.html`. Give the build MD real CSS (tables, headings) or the PDF looks raw.
- **Pie charts for exports**: pretty-mermaid can't render pies → build a temp HTML that loads `mermaid.min.js` from CDN with the pie code, then screenshot each rendered `<svg>` by element uid in Chrome DevTools.

### Content rules (user preferences, hard)

- Every abbreviation spelled out on first use + a glossary section with ALL of them.
- Distinguish documented facts from interpretation (mark the latter explicitly).
- Technical docs: cite sources as filename + literal quote. **Presentation docs for process owners: NO document references (no FOR-/IDT-/ASK- codes), NO tech terms (no tables/endpoints/SQL), business voice, everything explicit — nothing left to assumption; list open decisions at the end.**
- Formal documents: no redundant header blocks (don't restate the title/subtitle in a "Para/Objetivo" block).
- Iterate in MD first; export DOCX/PDF only after the user approves the MD.

### Environment lessons

- OpenCode sub-agents (`task`/general) are flaky: they can return an empty result without creating files. Verify files on disk after EVERY delegation; prefer inline work for small/mechanical writes; when delegating, use self-contained prompts (no file reads) and small scopes.
- PowerShell gotcha: `-not $c -match "x"` does NOT test absence (operator precedence) — use `grep`/`Select-String`/`.Contains()`.

## Testing

- Unit tests were removed on 02-dic-2026 (Vitest and `Lefarma.Tests`); do not add new ones (section 6).
- Backend: `Lefarma.IntegrationTests` (xUnit, against the real API and database) is the only test project.
- Frontend: Playwright E2E/adversarial specs in `tests/` (`npm run test:e2e`). There is no Vitest.

## Important File Locations

- Backend entry point: `lefarma.backend/src/Lefarma.API/Program.cs`
- Frontend entry point: `lefarma.frontend/src/main.tsx`
- Frontend routes: `lefarma.frontend/src/routes/AppRoutes.tsx`
- Backend features/controllers: `lefarma.backend/src/Lefarma.API/Features/`
- EF configurations: `lefarma.backend/src/Lefarma.API/Infrastructure/Data/Configurations/`
- DbContext: `lefarma.backend/src/Lefarma.API/Infrastructure/Data/ApplicationDbContext.cs`
- Swagger: `http://localhost:5174/swagger/v1/swagger.json`

## Common Pitfalls

1. **Backend port mismatch:** `init.ps1` claims 5134, but Vite proxy, env files, and the real backend URL all use **5174**. Trust 5174.
2. **JWT is strict:** `ClockSkew = TimeSpan.Zero` means any clock drift causes immediate 401s.
3. **CORS:** `Program.cs` currently allows `AllowAnyOrigin()` in the `CorsPolicy` policy. If that changes, verify your dev URL is in the allowed origins list in `appsettings.json`.
4. **No EF migrations:** Schema changes must be added as new numbered SQL scripts in `lefarma.database/`. Running `dotnet ef migrations` will break schema consistency.
5. **Serilog logs are JSON:** `logs/wide-events-*.json` is not plain text.
6. **DevToken is hardcoded in development only:** Never commit production credentials or enable the dev token bypass outside local dev.
7. **SPA fallback:** `Program.cs` calls `MapFallbackToFile("/index.html")` and serves static files. API routes should not collide with frontend route names.

## Development Secrets (local only)

These are committed for convenience in local development. Never use them for production or commit new production secrets.

- DB password: `L4_CL4VE_S3cReta_Y_sUp3r__SEGUR4_123!`
- JWT secret: `tu-clave-secreta-super-segura-de-al-menos-32-caracteres-aqui`
- SMTP password: `Aut0r1z5c10n3s$$001`

## Versionado y publicación (regla del usuario, 05-oct-2026)

Cuando el usuario pida publicar cambios, el agente sube la versión ANTES de desplegar, según el destino:

- Develop / pruebas → `VERSION-STAGING` (formato `<base>-rc.N`).
- Productivo → `VERSION` (semver `X.Y.Z`).

Clasificación del cambio (la decide el agente y la declara antes de publicar):

- **Simple** (fix, ajuste o refactor sin funcionalidad nueva): productivo sube PATCH (`1.2.0 → 1.2.1`); staging mantiene la base y sube `rc.N+1`.
- **Mayor** (módulo o funcionalidad nueva, p. ej. viáticos): productivo sube MINOR (`1.2.0 → 1.3.0`); staging toma la base nueva con `-rc.1`.
- **Rompiente** (rompe API, contratos o esquema de BD): productivo sube MAJOR (`1.3.0 → 2.0.0`); staging toma la base nueva con `-rc.1`.

Mecánica:

- El bump se commitea SOLO (work-unit, mensaje en español) antes del deploy.
- Si el usuario indica una versión explícita, esa manda y no se clasifica.
- Sin petición de publicación no se toca `VERSION` ni `VERSION-STAGING`.
- Publicar en ambos ambientes: cada archivo sube según su propio destino y clasificación.
- No contradice la skill `lefarma-deploy` («no incrementar VERSION o VERSION-STAGING por cuenta propia»): el bump solo ocurre dentro de una petición explícita de publicar.

## Restrictions

- Los mensajes de commit se redactan SIEMPRE en español, sin importar que la instrucción se haya dado en inglés. Por ejemplo, en lugar de «feat: point updater at production SISCO server», escribe el mensaje en español.

