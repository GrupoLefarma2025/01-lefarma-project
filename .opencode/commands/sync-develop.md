---
description: Trae los cambios de upstream/develop a wip-rh, wip-cxp y wip-viaticos-educacion-medica
---

Sincroniza upstream/develop en las tres ramas wip de este repositorio, ejecutando los pasos sin pedir confirmación intermedia y reportando al final.

1. Verifica que el árbol de trabajo esté limpio con `git status --porcelain`. Si hay archivos pendientes (modificados, sin rastrear o en conflicto), detente y reporta cuáles son sin tocar nada.
2. Ejecuta `git fetch upstream develop` y anota la rama actual con `git rev-parse --abbrev-ref HEAD` para restaurarla al final.
3. Para cada rama, en este orden: `wip-rh`, `wip-cxp`, `wip-viaticos-educacion-medica`:
   - Verifica que la rama exista localmente con `git show-ref --verify --quiet refs/heads/<rama>`. Si no existe, márcala como "saltada (no existe localmente)" y continúa con la siguiente.
   - `git checkout <rama>`
   - Cuenta los commits nuevos con `git rev-list --count <rama>..upstream/develop`. Si es 0, márcala como "al día" y continúa con la siguiente.
   - Ejecuta `git merge upstream/develop --no-edit`.
   - Si el merge genera conflicto: captura los archivos con `git diff --name-only --diff-filter=U`, ejecuta `git merge --abort`, márcala como "conflicto" y continúa con la siguiente rama.
4. Regresa a la rama original del paso 2.
5. Reporta una tabla con: rama | resultado (al día / fast-forward / merge limpio / conflicto / saltada: no existe localmente) | commits traídos (resumen de títulos; para una rama saltada, escribe "—").
6. Si hubo conflictos: lista los archivos afectados y propone una resolución, pero no intentes resolverlos por tu cuenta.
7. No ejecutes push bajo ninguna circunstancia; el push lo aprueba el usuario.
