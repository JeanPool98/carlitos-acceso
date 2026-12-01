# Carlitos Acceso

App móvil (PWA) para preparar los exámenes de admisión a Fisioterapia de la **UTA** (Ambato), la **UEB** (Guaranda) y la **UNACH** (Riobamba). Cada universidad tiene un examen distinto, así que la app entrena y simula los tres por separado.

- **Entrenar:** práctica por examen, materia y tema. Al fallar se muestran la explicación y el error común, y la pregunta vuelve tres preguntas después y en los repasos de los días siguientes (1, 3 y 7 días).
- **Simulacro:** uno por universidad, con la estructura real, cronómetro y resultado por materia, puntos débiles y «Repasar mis fallos».
- **Juegos:** Relámpago (60 s), Emparejar y Racha de vidas. Dan XP y cuentan para la racha diaria y los logros.
- Funciona sin conexión, tiene tema claro y oscuro y guarda el progreso **solo en el teléfono** (`localStorage`): sin cuentas, sin servidor y sin analítica.

Datos: `datos/preguntas.json` (286 preguntas originales en 12 materias) y `datos/examenes.json` (estructura de cada examen). Las fuentes están en `docs/examen.md` y el diseño en `docs/plan.md`.

## Abrir en local

```bash
python -m http.server 8765
# y abrir http://localhost:8765
```

## Pruebas

```bash
node herramientas/validar.js                  # valida el banco
pip install playwright && playwright install chromium
python herramientas/probar_app.py             # con el servidor local en marcha; deja capturas en capturas/
```

## Obtener el enlace (GitHub Pages, gratis)

Con una cuenta gratuita, GitHub Pages solo publica desde repositorios **públicos**: el código y el banco de preguntas quedarán visibles (no contienen datos personales; el progreso de Carlitos nunca sale de su teléfono).

1. Crea en GitHub un repositorio público vacío (por ejemplo, `carlitos-acceso`) y, en **Settings → Pages → Build and deployment**, elige **Source: GitHub Actions**.
2. Sube el proyecto: `git remote add origin https://github.com/<tu-usuario>/carlitos-acceso.git` y `git push -u origin main`. El push lanza el workflow «Publicar en GitHub Pages» (pestaña **Actions**). Si lo subiste antes de hacer el paso 1, ese primer intento falla: ejecútalo otra vez con «Run workflow».
3. Cuando el workflow termine en verde, el enlace es `https://<tu-usuario>.github.io/carlitos-acceso/`. Ábrelo en el móvil y elige «Añadir a pantalla de inicio» para instalar la app.

Cada `git push` a `main` vuelve a validar el banco y publica la nueva versión. Si cambias archivos de la app, sube también el número de `VERSION` en `sw.js` para que los teléfonos descarguen la actualización.
