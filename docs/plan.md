# Plan de la app (fase 2)

**Qué es:** una PWA móvil y sin conexión para que Carlitos prepare **tres exámenes distintos** de admisión a Fisioterapia: UTA (Biología, Química, Inglés A2 y Formación Integral; 50 preguntas en 90 min), UEB (Matemática, Ciencias Naturales, Lengua y Ciencias Sociales; 100 preguntas en 120 min) y UNACH (razonamiento numérico y lógico, aptitud verbal y atención; 80 preguntas en 90 min). Los datos salen de `datos/preguntas.json` (banco) y `datos/examenes.json` (estructura de cada examen). El progreso se guarda solo en `localStorage`.

## Modos

1. **Entrenar.** Se elige universidad, materia y tema, o «mis débiles». Las preguntas van una a una con feedback inmediato. Al fallar se muestra la `explicacion` y el `errorComun` del banco. Cada fallo entra en una cola de **repaso espaciado simple** (vuelve tras 3 preguntas, luego al día siguiente, luego a los 3 días), y acertarla en el repaso la saca de la cola. Las opciones se barajan.
2. **Simulacro.** Hay uno por universidad, con su estructura real: mismo número de preguntas por sección, cronómetro con el tiempo oficial y sin feedback hasta el final. Se puede marcar una pregunta y volver a ella. Al terminar muestra el puntaje en la escala de esa universidad (UTA sobre 1000, UEB sobre 100, UNACH en porcentaje), el resultado por materia con sus puntos débiles (los temas con menos aciertos), el ritmo por pregunta y un botón **«Repasar mis fallos»** que abre Entrenar con esas preguntas.
3. **Juegos** (usan el banco):
   - **Relámpago 60 s:** responder todas las que se pueda en 60 segundos; las rachas multiplican la puntuación.
   - **Emparejar:** unir términos de anatomía y ciencias con su definición, contra reloj.
   - **Racha de vidas:** preguntas cada vez más difíciles, con 3 vidas.

**Motivación transversal:** XP por acierto (más por dificultad), racha diaria (días seguidos con práctica), logros (primer simulacro, 7 días de racha, 100 aciertos, una materia dominada) y mensajes cortos de tono adulto.

## Pantallas y flujo

```
Inicio ─┬─ Entrenar ─→ elegir universidad/materia/tema ─→ pregunta ⇄ feedback ─→ resumen de la sesión
        ├─ Simulacro ─→ elegir UTA/UEB/UNACH ─→ instrucciones ─→ examen cronometrado ─→ resultados ─→ «Repasar mis fallos»
        ├─ Juegos ─→ Relámpago | Emparejar | Racha ─→ puntaje y XP
        └─ Progreso ─→ XP, racha, logros, aciertos por materia, repasos pendientes
```

- **Inicio:** saludo, racha y XP, repasos pendientes hoy, accesos a los 3 modos y una tarjeta por universidad con su examen.
- **Ajustes** (dentro de Progreso): tema claro/oscuro/sistema, tamaño de texto y borrar progreso (con confirmación).

## Técnica

HTML, CSS y JS sin framework, con service worker (caché del shell y de los JSON), `manifest.webmanifest` e iconos. Se publica gratis en GitHub Pages con un workflow. Sin cuentas, sin servidor y sin analítica.
