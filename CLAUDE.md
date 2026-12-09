# CLAUDE.md

This repo keeps all agent instructions and constraints in `AGENTS.md` (single source of truth).

Read `AGENTS.md` before doing any work. Everything there applies, including the mandatory **"Planning a New Feature or Module"** constraints (planning structure under `lefarma.docs/<modulo>/`, ADR/task/diagram naming, citation rules, database planning rules, and diagram conventions).

**codegraph:** después de cada cambio en el código (y tras `git pull`, `merge` o `rebase`) ejecuta `codegraph sync .` desde la raíz del repo, antes de volver a consultarlo o de dar la tarea por terminada. Detalle en la sección «Índice de código: codegraph» de `AGENTS.md`.
