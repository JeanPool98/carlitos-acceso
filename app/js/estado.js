// Progreso del dispositivo: solo localStorage, nada sale del teléfono.
const CLAVE = 'carlitos-acceso:v1';
const INTERVALOS = { 1: 1, 2: 3, 3: 7 }; // caja de repaso -> días hasta volver

const vacio = () => ({
  xp: 0,
  xpDia: { fecha: '', xp: 0 },
  racha: { dias: 0, ultimo: '', mejor: 0 },
  stats: {}, // id -> { v: vistas, a: aciertos, f: fallos }
  srs: {}, // id -> { caja, vence }
  logros: {}, // id -> fecha
  simulacros: [], // { examen, fecha, aciertos, total, puntaje, escala }
  juegos: { relampago: 0, emparejar: 0, vidas: 0 },
  ajustes: { tema: 'sistema', texto: 'normal' },
  simEnCurso: null,
});

let e = cargar();
const oyentes = new Set();

function cargar() {
  try {
    const raw = localStorage.getItem(CLAVE);
    if (!raw) return vacio();
    const base = vacio();
    const d = JSON.parse(raw);
    return { ...base, ...d, juegos: { ...base.juegos, ...d.juegos }, ajustes: { ...base.ajustes, ...d.ajustes } };
  } catch {
    return vacio();
  }
}

export function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(e));
  } catch {
    /* almacenamiento lleno o bloqueado: la app sigue en memoria */
  }
}

export const estado = () => e;
export const alCambiar = (fn) => oyentes.add(fn);
const avisar = (evento) => oyentes.forEach((fn) => fn(evento));

export function hoy(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function sumarDias(fecha, n) {
  const [y, m, d] = fecha.split('-').map(Number);
  return hoy(new Date(y, m - 1, d + n));
}

function registrarDia() {
  const h = hoy();
  const r = e.racha;
  if (r.ultimo === h) return;
  r.dias = r.ultimo === sumarDias(h, -1) ? r.dias + 1 : 1;
  r.ultimo = h;
  r.mejor = Math.max(r.mejor, r.dias);
}

/** Racha vigente: se pierde si ayer no hubo práctica. */
export function rachaActual() {
  const h = hoy();
  const r = e.racha;
  return r.ultimo === h || r.ultimo === sumarDias(h, -1) ? r.dias : 0;
}

export function sumarXP(n) {
  if (n <= 0) return;
  e.xp += n;
  const h = hoy();
  if (e.xpDia.fecha !== h) e.xpDia = { fecha: h, xp: 0 };
  e.xpDia.xp += n;
  avisar({ tipo: 'xp', n });
}
export const xpHoy = () => (e.xpDia.fecha === hoy() ? e.xpDia.xp : 0);

/**
 * Registra una respuesta. `repaso` = true cuando viene de Entrenar (mueve la caja de repaso).
 * Devuelve el XP ganado.
 */
export function responder(p, acierto, { repaso = true, xp = true } = {}) {
  registrarDia();
  const s = (e.stats[p.id] ||= { v: 0, a: 0, f: 0 });
  s.v++;
  acierto ? s.a++ : s.f++;
  if (repaso) {
    const r = e.srs[p.id];
    if (!acierto) e.srs[p.id] = { caja: 1, vence: sumarDias(hoy(), 1) };
    else if (r && r.vence <= hoy()) {
      const caja = r.caja + 1;
      if (caja > 3) delete e.srs[p.id];
      else e.srs[p.id] = { caja, vence: sumarDias(hoy(), INTERVALOS[caja]) };
    }
  }
  const ganado = acierto && xp ? 10 * p.dificultad : 0;
  sumarXP(ganado);
  revisarLogros();
  guardar();
  return ganado;
}

export const pendientesHoy = () => Object.keys(e.srs).filter((id) => e.srs[id].vence <= hoy());

export function totales() {
  let v = 0, a = 0;
  for (const s of Object.values(e.stats)) { v += s.v; a += s.a; }
  return { vistas: v, aciertos: a };
}

/** Aciertos/vistas de un conjunto de preguntas. */
export function precision(preguntas) {
  let v = 0, a = 0;
  for (const p of preguntas) {
    const s = e.stats[p.id];
    if (s) { v += s.v; a += s.a; }
  }
  return { vistas: v, aciertos: a, pct: v ? a / v : null };
}

export function registrarSimulacro(r) {
  registrarDia();
  e.simulacros.unshift(r);
  e.simulacros = e.simulacros.slice(0, 20);
  e.simEnCurso = null;
  revisarLogros();
  guardar();
}

export function registrarJuego(juego, puntos) {
  registrarDia();
  const nuevoRecord = puntos > (e.juegos[juego] || 0);
  if (nuevoRecord) e.juegos[juego] = puntos;
  revisarLogros({ juego, puntos });
  guardar();
  return nuevoRecord;
}

export function guardarSimEnCurso(sim) {
  e.simEnCurso = sim;
  guardar();
}

export function ajustar(clave, valor) {
  e.ajustes[clave] = valor;
  guardar();
  avisar({ tipo: 'ajustes' });
}

export function borrarTodo() {
  const ajustes = e.ajustes;
  e = vacio();
  e.ajustes = ajustes;
  guardar();
  avisar({ tipo: 'reinicio' });
}

// ---------- Logros ----------
let materiasRef = [];
export const usarMaterias = (m) => (materiasRef = m);

export const LOGROS = [
  { id: 'primer-acierto', nombre: 'Primer acierto', detalle: 'Responde bien tu primera pregunta.', ok: () => totales().aciertos >= 1 },
  { id: 'cien', nombre: '100 aciertos', detalle: 'Suma 100 respuestas correctas.', ok: () => totales().aciertos >= 100 },
  { id: 'quinientos-xp', nombre: '500 XP', detalle: 'Acumula 500 puntos de experiencia.', ok: () => e.xp >= 500 },
  { id: 'racha-3', nombre: 'Tres días seguidos', detalle: 'Practica tres días sin cortar.', ok: () => e.racha.mejor >= 3 },
  { id: 'racha-7', nombre: 'Semana completa', detalle: 'Practica siete días seguidos.', ok: () => e.racha.mejor >= 7 },
  { id: 'simulacro', nombre: 'Primer simulacro', detalle: 'Termina un simulacro respondiendo preguntas.', ok: () => e.simulacros.some((s) => s.respondidas > 0) },
  { id: 'tres-examenes', nombre: 'Los tres exámenes', detalle: 'Haz un simulacro de UTA, UEB y UNACH.', ok: () => new Set(e.simulacros.filter((s) => s.respondidas > 0).map((s) => s.examen)).size >= 3 },
  { id: 'dominio', nombre: 'Materia dominada', detalle: 'Llega al 80 % en una materia con 20 respuestas o más.', ok: () => materiasRef.some((m) => { const r = precision(m.preguntas); return r.vistas >= 20 && r.pct >= 0.8; }) },
  { id: 'relampago-15', nombre: 'Rayo', detalle: 'Haz 15 puntos o más en Relámpago.', ok: () => e.juegos.relampago >= 15 },
  { id: 'vidas-10', nombre: 'Sangre fría', detalle: 'Llega a 10 aciertos en Racha de vidas.', ok: () => e.juegos.vidas >= 10 },
];

function revisarLogros() {
  for (const l of LOGROS) {
    if (!e.logros[l.id] && l.ok()) {
      e.logros[l.id] = hoy();
      avisar({ tipo: 'logro', logro: l });
    }
  }
}
