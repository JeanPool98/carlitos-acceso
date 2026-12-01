// Carga del banco de preguntas y de la estructura de cada examen.
import { estado, pendientesHoy, hoy } from './estado.js';

export const B = { preguntas: [], porId: new Map(), materias: [], examenes: [], porMateria: new Map() };

export async function cargarBanco() {
  const [preguntas, cfg] = await Promise.all([
    fetch('datos/preguntas.json').then((r) => { if (!r.ok) throw new Error('preguntas'); return r.json(); }),
    fetch('datos/examenes.json').then((r) => { if (!r.ok) throw new Error('examenes'); return r.json(); }),
  ]);
  B.preguntas = preguntas;
  B.porId = new Map(preguntas.map((p) => [p.id, p]));
  B.examenes = cfg.examenes;
  B.porMateria = new Map(cfg.materias.map((m) => [m.nombre, []]));
  for (const p of preguntas) B.porMateria.get(p.materia)?.push(p);
  B.materias = cfg.materias.map((m) => ({ ...m, preguntas: B.porMateria.get(m.nombre) }));
  return B;
}

export const examen = (id) => B.examenes.find((x) => x.id === id);
export const materia = (nombre) => B.materias.find((m) => m.nombre === nombre);
export const materiasDe = (ex) => [...new Set(ex.secciones.flatMap((s) => s.materias))].map(materia);
export const preguntasDe = (ex) => materiasDe(ex).flatMap((m) => m.preguntas);
export const totalPreguntas = (ex) => ex.secciones.reduce((n, s) => n + s.preguntas, 0);

export function barajar(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Orden de opciones a mostrar. Las opciones ordinales («La 1.ª») no se barajan. */
export function ordenOpciones(p) {
  const ordinal = p.opciones.every((o) => /^(La|El|Los|Las)\s+\d/.test(o));
  return ordinal ? [0, 1, 2, 3] : barajar([0, 1, 2, 3]);
}

/** Elige n preguntas para entrenar: primero repasos vencidos, luego no vistas, luego falladas, luego el resto. */
export function elegirParaEntrenar(pool, n = 10) {
  const e = estado();
  const vencidas = new Set(pendientesHoy());
  const rango = (p) => {
    const s = e.stats[p.id];
    if (vencidas.has(p.id)) return 0;
    if (!s) return 1;
    if (s.f > s.a) return 2;
    return 3;
  };
  const grupos = [[], [], [], []];
  for (const p of barajar(pool)) grupos[rango(p)].push(p);
  return grupos.flat().slice(0, n);
}

export const repasosDeHoy = () => pendientesHoy().map((id) => B.porId.get(id)).filter(Boolean);

/** Arma un simulacro con la estructura real del examen. */
export function armarSimulacro(ex) {
  const ids = [];
  const secciones = [];
  for (const s of ex.secciones) {
    const desde = ids.length;
    const mats = s.materias.map(materia);
    // Reparto proporcional entre materias (p. ej., Ciencias Naturales UEB = Biología + Química + Física).
    const base = Math.floor(s.preguntas / mats.length);
    let resto = s.preguntas - base * mats.length;
    for (const m of mats) {
      const k = base + (resto-- > 0 ? 1 : 0);
      ids.push(...barajar(m.preguntas).slice(0, k).map((p) => p.id));
    }
    secciones.push({ nombre: s.nombre, desde, hasta: ids.length });
  }
  return {
    examen: ex.id,
    ids,
    secciones,
    orden: ids.map((id) => ordenOpciones(B.porId.get(id))),
    respuestas: {}, // índice de pregunta -> índice de opción original
    marcadas: [],
    actual: 0,
    inicio: Date.now(),
    limiteMs: ex.minutos * 60 * 1000,
    fecha: hoy(),
  };
}

export function puntuar(sim) {
  const ex = examen(sim.examen);
  let aciertos = 0;
  const fallos = [];
  const porSeccion = sim.secciones.map((s) => {
    let ok = 0;
    for (let i = s.desde; i < s.hasta; i++) {
      const p = B.porId.get(sim.ids[i]);
      if (sim.respuestas[i] === p.correcta) ok++;
      else fallos.push(p);
    }
    aciertos += ok;
    return { nombre: s.nombre, aciertos: ok, total: s.hasta - s.desde };
  });
  const total = sim.ids.length;
  const puntaje = ex.escala === 1000 ? aciertos * (1000 / total) : Math.round((aciertos / total) * 100);
  const temas = new Map();
  for (let i = 0; i < total; i++) {
    const p = B.porId.get(sim.ids[i]);
    const t = temas.get(p.tema) || { tema: p.tema, materia: p.materia, ok: 0, total: 0 };
    t.total++;
    if (sim.respuestas[i] === p.correcta) t.ok++;
    temas.set(p.tema, t);
  }
  const debiles = [...temas.values()]
    .filter((t) => t.ok < t.total)
    .sort((a, b) => a.ok / a.total - b.ok / b.total || b.total - a.total)
    .slice(0, 3);
  return { aciertos, total, puntaje: Math.round(puntaje), escala: ex.escala, porSeccion, fallos, debiles };
}

/** Pares término-definición para Emparejar, tomados del banco (ciencias, respuestas cortas). */
export function paresEmparejar(n) {
  const candidatas = B.preguntas.filter(
    (p) => ['Biología', 'Química', 'Física'].includes(p.materia) && p.enunciado.length <= 120 && p.opciones[p.correcta].length <= 34,
  );
  const vistos = new Set();
  const pares = [];
  for (const p of barajar(candidatas)) {
    const termino = p.opciones[p.correcta];
    if (vistos.has(termino)) continue;
    vistos.add(termino);
    pares.push({ id: p.id, termino, definicion: p.enunciado });
    if (pares.length === n) break;
  }
  return pares;
}

/** Preguntas cortas para juegos rápidos. */
export const poolRapido = () => B.preguntas.filter((p) => p.enunciado.length <= 170 && p.opciones.every((o) => o.length <= 70));
