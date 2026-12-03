# A01-SAFE — Estado Efectivo del `git worktree` y Protección del Árbol Principal

> **Compatibilidad de marca (2026-12-03):** BioCorral es el nombre editorial del producto; Iwagé sigue siendo el ecosistema matriz. Se conservan literales técnicos heredados (`IWAGRANJA_*`, `app_gallinero`, `el_gallinero*`, bases, caché, rutas y dominios como `gallinero.iwage.co` y `biocorral.iwage.co`). Este cambio documental no implica que DNS o servicios externos hayan migrado.

> [!NOTE]
> **Documento actualizado (sustituye la propuesta inicial de `A01-SAFE`):** La propuesta preliminar que ubicaba el worktree en `/tmp/iwagranja-audit-a01-wt` con un symlink hacia el `node_modules` principal quedó **OBSOLETA / SUPERADA** en `A01-SAFE-02`. Su versión original se conserva intacta en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/originals/a01-safe-worktree.orig.md`.

- **Repositorio principal (intacto):** `/home/ubuntu/negocio/data/app_gallinero` (`main`, 8 cambios locales de formato preservados sin descartar).
- **Worktree efectivamente creado:** `/home/ubuntu/iwagranja-audit-lab-a01/worktree`
- **Modo / SHA fijado:** `detached HEAD` @ `d6cbd80239da00f14147ac57be30f2d07e1677a3`
- **Estado del worktree:** limpio (`git status --short` vacío), sin `.env`, `.env.local`, `.env.staging` ni `node_modules` dentro del directorio.

---

## 1. Evidencia y Respaldo Externo de los 8 Cambios Locales

Respaldo íntegro conservado fuera del repositorio en `/home/ubuntu/iwagranja-audit-lab-a01/evidence/diffs/` (y copia inicial en `/home/ubuntu/.gemini/antigravity/brain/18181e58-b435-4ee9-88da-7d2d6578f708/scratch/a01_safe_diffs/`):
- `full_working_tree.patch` — diff completo de los 8 archivos (`git diff`).
- `non_whitespace.patch` — diff ignorando espacios (`git diff --ignore-all-space`).
- `git_status_porcelain.txt` — instantánea exacta de `git status --porcelain`.
- `git_diff_stat.txt` — resumen (`8 files changed, 552 insertions(+), 568 deletions(-)`).

Verificación matemática (`HEAD` vs Working Tree ignorando espacios): **8 de 8 archivos son 100 % cambios de formato** (`SOLO_FORMATO`, 0 cambios de comportamiento) realizados entre `02:16:16Z` y `02:16:24Z`. Permanecen preservados intactos en el árbol principal.

---

## 2. Laboratorio Efectivamente Creado en `A01-SAFE-02` (Sin Symlink)

1. **`git worktree` independiente:**
   - Ruta: `/home/ubuntu/iwagranja-audit-lab-a01/worktree`
   - Commit fijado: `d6cbd80239da00f14147ac57be30f2d07e1677a3`
   - Montaje dentro del contenedor ejecutor (`vitest-runner`): `./worktree:/workspace:ro` (solo lectura).
2. **Entorno de dependencias independiente (`deps/node_modules`, SIN symlink):**
   - **No** existe symlink al `node_modules` principal.
   - Copiados `package.json` y `package-lock.json` a `/home/ubuntu/iwagranja-audit-lab-a01/deps/` e instalados `620` paquetes mediante `node:22-alpine` (`npm ci --ignore-scripts --no-audit --fund=false`), ocupando `835M`.
   - Montaje dentro de `vitest-runner`: `./deps/node_modules:/node_modules:ro` con `PATH="/node_modules/.bin:..."`, manteniendo `/workspace` (`worktree`) 100 % limpio sin carpetas extra ni archivos de entorno.
3. **Configuración e inyección de guards externos:**
   - Archivo de entorno efímero: `/home/ubuntu/iwagranja-audit-lab-a01/config/.env.audit` (`chmod 0600`).
   - Lanzadores y guards fuera del commit auditado: `/home/ubuntu/iwagranja-audit-lab-a01/launchers/` (`run-audit.sh`, `audit-preload.mjs`, `audit-guard.mjs`).

---

## 3. Desmontaje Al Finalizar la Auditoría

```bash
docker compose -f /home/ubuntu/iwagranja-audit-lab-a01/docker-compose.audit.yml down -v
git -C /home/ubuntu/negocio/data/app_gallinero worktree remove --force /home/ubuntu/iwagranja-audit-lab-a01/worktree
```
*(Conservando `/home/ubuntu/iwagranja-audit-lab-a01/evidence/` hasta el cierre final de la auditoría).*
