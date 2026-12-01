import * as E from './estado.js';
import { B, cargarBanco, examen, materia, materiasDe, preguntasDe, totalPreguntas, barajar, ordenOpciones,
  elegirParaEntrenar, repasosDeHoy, armarSimulacro, puntuar } from './banco.js';
import { h, icono, aviso, hoja, flotarXP, MSJ, pct, fmtTiempo, plural } from './ui.js';
import { juegoRelampago, juegoEmparejar, juegoVidas } from './juegos.js';

const vista = document.getElementById('vista');
const LETRAS = ['A', 'B', 'C', 'D'];
let sesion = null; // sesión de Entrenar en curso
let reloj = null; // intervalo activo (simulacro o juego)

// ---------- Arranque ----------
aplicarAjustes();
E.alCambiar((ev) => {
  if (ev.tipo === 'logro') aviso(`Logro: ${ev.logro.nombre}`);
  if (ev.tipo === 'ajustes') aplicarAjustes();
});

cargarBanco()
  .then(() => {
    E.usarMaterias(B.materias);
    window.__banco = B; // útil para pruebas automáticas; no contiene datos personales
    addEventListener('hashchange', rutear);
    rutear();
  })
  .catch(() => {
    vista.replaceChildren(h('section.pantalla',
      h('h1.titulo', 'No se pudo cargar el banco'),
      h('p', 'Revisa la conexión la primera vez que abras la app; después funciona sin internet.'),
      h('button.btn.primario', { type: 'button', onclick: () => location.reload() }, 'Reintentar')));
  });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

function aplicarAjustes() {
  const { tema, texto } = E.estado().ajustes;
  const raiz = document.documentElement;
  if (tema === 'sistema') raiz.removeAttribute('data-theme');
  else raiz.setAttribute('data-theme', tema);
  raiz.dataset.texto = texto;
  const oscuro = tema === 'oscuro' || (tema === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#111111' : '#ffffff');
}

// ---------- Router ----------
const RUTAS = {
  '': pantallaInicio,
  entrenar: pantallaEntrenar,
  simulacro: pantallaSimulacros,
  juegos: pantallaJuegos,
  progreso: pantallaProgreso,
  sesion: () => (sesion ? pantallaPregunta() : ir('')),
  examen: () => (E.estado().simEnCurso ? pantallaExamen() : ir('simulacro')),
  resultado: pantallaResultado,
  juego: pantallaJuego,
};

export function ir(ruta) {
  const destino = `#/${ruta}`;
  if (location.hash === destino) rutear();
  else location.hash = destino;
}

function rutear() {
  clearInterval(reloj);
  const [base, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const fn = RUTAS[base] || pantallaInicio;
  const enfoque = ['sesion', 'examen', 'juego'].includes(base);
  document.body.classList.toggle('enfoque', enfoque);
  marcarNav(enfoque ? null : base || 'inicio');
  fn(arg);
}

function montar(...nodos) {
  const s = h('section.pantalla', nodos);
  vista.replaceChildren(s);
  scrollTo(0, 0);
  const t = s.querySelector('h1');
  if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
  return s;
}

function marcarNav(actual) {
  for (const a of document.querySelectorAll('.nav a')) {
    if (a.dataset.ruta === actual) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// ---------- Inicio ----------
function saludo() {
  const hora = new Date().getHours();
  const parte = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const rep = E.pendientesHoy().length;
  const racha = E.rachaActual();
  const vistas = E.totales().vistas;
  let linea;
  if (!vistas) linea = 'Vamos paso a paso hacia Fisioterapia.';
  else if (rep) linea = `Hoy tienes ${plural(rep, 'repaso pendiente', 'repasos pendientes')}.`;
  else if (racha && E.estado().racha.ultimo !== E.hoy()) linea = `Tu racha va por ${plural(racha, 'día', 'días')}. Practica hoy para no perderla.`;
  else if (racha) linea = `Racha de ${plural(racha, 'día', 'días')}. Hoy no tienes repasos.`;
  else linea = 'Hoy no tienes repasos. Buen momento para un simulacro.';
  return { titulo: `${parte}, Carlitos.`, linea };
}

function preparacion(ex) {
  const r = E.precision(preguntasDe(ex));
  return r.vistas >= 10 ? r.pct : null;
}

function pantallaInicio() {
  const { titulo, linea } = saludo();
  const t = E.totales();
  const rep = E.pendientesHoy().length;
  const fecha = new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long' });
  montar(
    h('header.saludo',
      h('h1.saludo-h1', titulo),
      h('p.saludo-linea', linea),
      h('p.meta', fecha)),
    t.vistas ? null : h('div.panel.bienvenida',
      h('h2.bienvenida-tit', 'Empieza aquí'),
      h('p', 'Vas a preparar tres exámenes distintos. Haz primero un diagnóstico corto: 10 preguntas mezcladas de los tres. Así la app sabe dónde estás.'),
      h('ul.pasos',
        h('li', icono('entrenar', 18), h('span', h('strong', 'Entrenar:'), ' practicas por materia y ves la explicación cuando fallas.')),
        h('li', icono('simulacro', 18), h('span', h('strong', 'Simulacro:'), ' el examen completo de cada universidad, con su tiempo real.')),
        h('li', icono('juegos', 18), h('span', h('strong', 'Juegos:'), ' práctica rápida que suma XP y mantiene tu racha.'))),
      h('button.btn.primario.ancho', { type: 'button', onclick: diagnostico }, 'Hacer el diagnóstico')),
    !t.vistas ? null : h('div.kpis', { role: 'list' },
      kpi('Racha', plural(E.rachaActual(), 'día', 'días'), `Mejor: ${E.estado().racha.mejor}`),
      kpi('XP', E.estado().xp.toLocaleString('es-EC'), `+${E.xpHoy()} hoy`),
      kpi('Repasos hoy', String(rep), rep ? 'Vuelven las que fallaste' : 'Al día'),
      kpi('Aciertos', t.vistas ? pct(t.aciertos / t.vistas) : '—', `${t.aciertos} de ${t.vistas}`)),
    rep ? h('button.btn.primario.ancho', { type: 'button', onclick: () => iniciarSesion(repasosDeHoy(), 'Repaso de hoy') },
      icono('repetir'), `Repasar ${plural(rep, 'pregunta', 'preguntas')}`) : null,
    h('h2.seccion', 'Tus tres exámenes'),
    h('div.carriles', B.examenes.map(carril)),
  );
}

/** Diagnóstico inicial: preguntas fáciles y medias repartidas entre los tres exámenes. */
function diagnostico() {
  const porExamen = B.examenes.map((ex) => barajar(preguntasDe(ex).filter((p) => p.dificultad <= 2)));
  const elegidas = [];
  for (let k = 0; elegidas.length < 10; k++) {
    const lista = porExamen[k % porExamen.length];
    const p = lista.pop();
    if (p && !elegidas.includes(p)) elegidas.push(p);
  }
  iniciarSesion(elegidas, 'Diagnóstico');
}

function kpi(etiqueta, valor, nota) {
  return h('div.kpi', { role: 'listitem' }, h('span.kpi-etq', etiqueta), h('span.kpi-val.num', valor), h('span.kpi-nota', nota));
}

function carril(ex) {
  const p = preparacion(ex);
  const ultimo = E.estado().simulacros.find((s) => s.examen === ex.id);
  return h('article.carril', { 'data-examen': ex.id },
    h('div.carril-cab',
      h('h3.carril-nombre', ex.id, h('span.carril-uni', ` · ${ex.universidad}`)),
      h('p.meta', `${totalPreguntas(ex)} preguntas · ${ex.minutos} min · ${ex.ciudad}`)),
    p == null
      ? h('div.carril-cifra', h('span.carril-vacio', 'Aún sin datos'), h('span.meta', 'Tu preparación aparece tras 10 respuestas de este examen.'))
      : h('div.carril-cifra', h('span.kpi-val.num', pct(p)), h('span.meta', 'Preparación (aciertos en sus materias)')),
    h('div.barra', { 'aria-hidden': 'true' }, h('span', { style: { transform: `scaleX(${p || 0})` } })),
    h('p.meta', ultimo ? `Último simulacro: ${ultimo.puntaje}${ex.id === 'UNACH' ? ' %' : ` / ${ultimo.escala}`}` : 'Sin simulacro aún',
      ex.confirmado ? '' : ' · Reparto por área estimado'),
    h('div.carril-acciones',
      h('a.btn.secundario', { href: `#/entrenar/${ex.id}` }, 'Entrenar'),
      h('a.btn.primario', { href: `#/simulacro/${ex.id}` }, 'Simulacro')),
  );
}

// ---------- Entrenar ----------
function pantallaEntrenar(exId) {
  const ex = examen(exId) || examen(E.estado().ajustes.examen) || B.examenes[0];
  const rep = repasosDeHoy();
  montar(
    h('h1.titulo', 'Entrenar'),
    h('p.sub', 'Elige examen y materia. Si fallas, ves la explicación y la pregunta vuelve más tarde.'),
    selectorExamen(ex.id, (id) => { E.ajustar('examen', id); ir(`entrenar/${id}`); }),
    h('button.btn.primario.ancho', { type: 'button', onclick: () => iniciarSesion(elegirParaEntrenar(preguntasDe(ex), 10), `Mezcla ${ex.id}`) },
      icono('rayo'), `Mezcla rápida · 10 preguntas`),
    rep.length ? h('button.btn.secundario.ancho', { type: 'button', onclick: () => iniciarSesion(rep, 'Repaso de hoy') },
      icono('repetir'), `Repasos de hoy (${rep.length})`) : null,
    h('h2.seccion', 'O elige una materia'),
    h('ul.lista-materias', materiasDe(ex).map((m) => {
      const r = E.precision(m.preguntas);
      return h('li', h('button.fila', { type: 'button', onclick: () => elegirTema(m) },
        h('span.fila-txt', h('span.fila-titulo', m.nombre),
          h('span.meta', r.vistas ? `${pct(r.pct)} de aciertos · ${r.vistas} respuestas` : `Sin empezar · ${m.preguntas.length} preguntas`),
          r.vistas ? h('span.barra.fina', { 'aria-hidden': 'true' }, h('span', { style: { transform: `scaleX(${r.pct})` } })) : null),
        icono('derecha', 18)));
    })),
  );
}

function selectorExamen(actual, alElegir) {
  return h('div.segmentos', { role: 'tablist', 'aria-label': 'Examen' }, B.examenes.map((x) =>
    h('button.segmento', { type: 'button', role: 'tab', 'aria-selected': String(x.id === actual), onclick: () => alElegir(x.id) }, x.id)));
}

async function elegirTema(m) {
  const lista = h('div.temas', [
    h('button.fila.compacta', { type: 'button', 'data-valor': '*' }, h('span.fila-titulo', 'Todos los temas'), h('span.meta', `${m.preguntas.length}`)),
    ...m.temas.map((t) => h('button.fila.compacta', { type: 'button', 'data-valor': t },
      h('span.fila-titulo', t), h('span.meta', `${m.preguntas.filter((p) => p.tema === t).length}`))),
  ]);
  const elegido = new Promise((res) => lista.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-valor]');
    if (b) { res(b.dataset.valor); document.querySelector('.capa [data-accion="cancelar"]')?.click(); }
  }));
  const r = await Promise.race([elegido, hoja(m.nombre, lista, [{ texto: 'Cancelar', valor: 'cancelar' }])]);
  if (!r || r === 'cancelar') return;
  const pool = r === '*' ? m.preguntas : m.preguntas.filter((p) => p.tema === r);
  iniciarSesion(elegirParaEntrenar(pool, 10), r === '*' ? m.nombre : `${m.nombre} · ${r}`);
}

export function iniciarSesion(preguntas, titulo) {
  if (!preguntas.length) return aviso('No hay preguntas para esta selección.', { icono: 'aviso' });
  sesion = { titulo, cola: preguntas.map((p) => ({ p, orden: ordenOpciones(p) })), i: 0, aciertos: 0, respondidas: 0,
    fallos: [], xp: 0, seguidas: 0, vueltas: new Map() };
  ir('sesion');
}

function cabeceraEnfoque(salir, centro, derecha) {
  return h('header.cab-enfoque',
    h('button.btn.texto', { type: 'button', onclick: salir }, icono('volver', 18), 'Salir'),
    h('div.cab-centro', centro),
    h('div.cab-der', derecha || ''));
}

/** Tarjeta de pregunta con opciones. modo 'feedback' (corrige al tocar) o 'seleccion' (simulacro). */
function tarjetaPregunta({ p, orden, meta, seleccion = null, alElegir }) {
  const opciones = h('div.opciones', { role: 'group', 'aria-label': 'Opciones' }, orden.map((orig, k) =>
    h('button.opcion', { type: 'button', 'data-orig': orig, 'aria-pressed': String(seleccion === orig), onclick: () => alElegir(orig, opciones) },
      h('span.opcion-letra', LETRAS[k]), h('span.opcion-txt', p.opciones[orig]), h('span.opcion-estado'))));
  return h('div.pregunta',
    h('p.meta', meta),
    h('div.enunciado', h('p', p.enunciado)),
    opciones);
}

function pantallaPregunta() {
  const s = sesion;
  const item = s.cola[s.i];
  const { p, orden } = item;
  const restante = s.cola.length;
  const feedback = h('div.feedback', { 'aria-live': 'polite' });
  const continuar = h('button.btn.primario.ancho', { type: 'button', disabled: true, onclick: siguiente }, 'Responde para continuar');
  const progreso = h('div.progreso', { 'aria-hidden': 'true' }, h('span', { style: { transform: `scaleX(${s.i / restante})` } }));
  let respondido = false;

  const tarjeta = tarjetaPregunta({
    p, orden, meta: `${p.materia} · ${p.tema}`,
    alElegir: (orig, cont) => {
      if (respondido) return;
      respondido = true;
      const ok = orig === p.correcta;
      s.respondidas++;
      for (const b of cont.children) {
        b.disabled = true;
        const o = Number(b.dataset.orig);
        if (o === p.correcta) marcar(b, 'correcta', 'Correcta');
        else if (o === orig) marcar(b, 'incorrecta', 'Tu respuesta');
      }
      const ganado = E.responder(p, ok);
      if (ok) {
        s.aciertos++; s.seguidas++; s.xp += ganado;
        flotarXP(cont.querySelector('.correcta'), ganado);
        feedback.replaceChildren(h('p.msj.ok', icono('check', 18), MSJ.acierto(s.seguidas)));
      } else {
        s.seguidas = 0;
        if (!s.fallos.includes(p)) s.fallos.push(p);
        const v = s.vueltas.get(p.id) || 0;
        if (v < 2) { // vuelve 3 preguntas más tarde
          s.vueltas.set(p.id, v + 1);
          s.cola.splice(Math.min(s.i + 4, s.cola.length), 0, { p, orden: ordenOpciones(p) });
        }
        tarjeta.classList.add('tiembla');
        feedback.replaceChildren(
          h('p.msj.mal', icono('x', 18), `${MSJ.fallo()} La respuesta era ${LETRAS[orden.indexOf(p.correcta)]}.`),
          h('div.explica', h('h2.explica-tit', 'Explicación'), h('p', p.explicacion)),
          h('div.error-comun', h('h2.explica-tit', icono('aviso', 16), 'Error común'), h('p', p.errorComun)),
          v < 2 ? h('p.meta', 'Esta pregunta volverá dentro de tres preguntas y mañana en tus repasos.') : null);
      }
      continuar.disabled = false;
      continuar.textContent = s.i + 1 >= s.cola.length ? 'Ver resumen' : 'Continuar';
      continuar.focus({ preventScroll: true });
      if (!ok) feedback.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    },
  });

  montar(
    cabeceraEnfoque(() => salirSesion(), h('span.num', `${Math.min(s.i + 1, restante)} de ${restante}`), h('span.meta.num', `${s.xp} XP`)),
    progreso,
    h('h1.visual-oculto', s.titulo),
    tarjeta,
    feedback,
    h('div.pie-fijo', continuar),
  );

  function siguiente() {
    s.i++;
    if (s.i >= s.cola.length) resumenSesion();
    else pantallaPregunta();
  }
}

function marcar(boton, clase, texto) {
  boton.classList.add(clase);
  boton.querySelector('.opcion-estado').replaceChildren(icono(clase === 'correcta' ? 'check' : 'x', 18), h('span', texto));
}

async function salirSesion() {
  if (sesion && sesion.respondidas && sesion.i < sesion.cola.length - 1) {
    const r = await hoja('¿Salir de la sesión?', 'Lo que ya respondiste queda guardado.', [
      { texto: 'Seguir', valor: 'seguir', tipo: 'primario' }, { texto: 'Salir', valor: 'salir' }]);
    if (r !== 'salir') return;
  }
  sesion = null;
  ir('entrenar');
}

function resumenSesion() {
  const s = sesion;
  const titulo = s.titulo;
  const fallos = s.fallos;
  sesion = null;
  document.body.classList.remove('enfoque');
  const rep = E.pendientesHoy().length;
  montar(
    h('h1.titulo', 'Sesión cerrada'),
    h('p.sub', `${titulo}: ${plural(s.aciertos, 'acierto', 'aciertos')} en ${plural(s.respondidas, 'respuesta', 'respuestas')}.`),
    h('div.kpis.tres',
      kpi('Aciertos', `${s.aciertos}/${s.respondidas}`, pct(s.respondidas ? s.aciertos / s.respondidas : null)),
      kpi('XP ganado', `+${s.xp}`, `Total ${E.estado().xp}`),
      kpi('Racha', plural(E.rachaActual(), 'día', 'días'), 'Sigue mañana')),
    fallos.length ? h('div.panel',
      h('h2.seccion', 'Para repasar'),
      h('ul.lista-simple', fallos.map((p) => h('li', h('span.fila-titulo', p.tema), h('span.meta', p.enunciado.slice(0, 90) + (p.enunciado.length > 90 ? '…' : ''))))),
      h('p.meta', `Vuelven en tus repasos de mañana${rep ? ` (hoy quedan ${rep})` : ''}.`)) :
      h('p.msj.ok', icono('check', 18), 'Sin fallos. Buen trabajo.'),
    h('div.acciones',
      h('a.btn.primario', { href: '#/entrenar' }, 'Otra sesión'),
      h('a.btn.secundario', { href: '#/' }, 'Inicio')),
  );
}

// ---------- Simulacro ----------
function pantallaSimulacros(exId) {
  const enCurso = E.estado().simEnCurso;
  const ex = exId && examen(exId);
  montar(
    h('h1.titulo', 'Simulacro'),
    h('p.sub', 'Examen completo con la estructura real, cronómetro y sin ver las respuestas hasta el final.'),
    enCurso ? h('div.panel.aviso-panel',
      h('h2.seccion', `Tienes un simulacro ${enCurso.examen} sin terminar`),
      h('p.meta', `${Object.keys(enCurso.respuestas).length} de ${enCurso.ids.length} respondidas.`),
      h('div.acciones',
        h('a.btn.primario', { href: '#/examen' }, 'Continuar'),
        h('button.btn.secundario', { type: 'button', onclick: () => { E.guardarSimEnCurso(null); rutear(); } }, 'Descartar'))) : null,
    h('div.simulacros', B.examenes.map((x) => h('article.sim-tarjeta', { 'data-examen': x.id, class: x.id === ex?.id ? 'sim-tarjeta destacada' : 'sim-tarjeta' },
      h('h2.sim-nombre', `${x.id} · ${x.universidad}`),
      h('p.meta', x.nombre),
      h('ul.secciones', x.secciones.map((s) => h('li', h('span', s.nombre), h('span.num', String(s.preguntas))))),
      h('p.sim-datos.num', `${totalPreguntas(x)} preguntas · ${x.minutos} min`),
      x.confirmado ? null : h('p.meta', x.supuesto),
      h('button.btn.primario', { type: 'button', 'data-empezar': x.id, onclick: () => empezarSimulacro(x) }, `Empezar ${x.id}`)))),
  );
}

async function empezarSimulacro(ex) {
  if (E.estado().simEnCurso) {
    const r = await hoja('Ya hay un simulacro abierto', 'Si empiezas otro, el anterior se descarta.', [
      { texto: 'Cancelar', valor: 'no', tipo: 'primario' }, { texto: 'Empezar otro', valor: 'si' }]);
    if (r !== 'si') return;
  }
  E.guardarSimEnCurso(armarSimulacro(ex));
  ir('examen');
}

function pantallaExamen() {
  clearInterval(reloj); // cada pregunta reinicia el único cronómetro activo
  const sim = E.estado().simEnCurso;
  const ex = examen(sim.examen);
  const n = sim.ids.length;
  const i = sim.actual;
  const p = B.porId.get(sim.ids[i]);
  const seccion = sim.secciones.find((s) => i >= s.desde && i < s.hasta);
  const crono = h('span.crono.num', { role: 'timer', 'aria-label': 'Tiempo restante' });
  const avisoT = h('span.visual-oculto', { 'aria-live': 'polite' });
  const marcada = sim.marcadas.includes(i);
  const btnMarcar = h('button.btn.texto', { type: 'button', 'aria-pressed': String(marcada), onclick: alternarMarca },
    icono('bandera', 18), marcada ? 'Marcada' : 'Marcar');
  const respondidas = () => Object.keys(sim.respuestas).length;

  const tick = () => {
    const resta = sim.limiteMs - (Date.now() - sim.inicio);
    crono.textContent = fmtTiempo(resta);
    crono.classList.toggle('poco', resta <= sim.limiteMs * 0.2);
    crono.classList.toggle('critico', resta <= 5 * 60 * 1000);
    const min = Math.ceil(resta / 60000);
    if (min === 10 || min === 5) avisoT.textContent = `Quedan ${min} minutos`;
    if (resta <= 0) { clearInterval(reloj); terminarSimulacro(); }
  };

  const tarjeta = tarjetaPregunta({
    p, orden: sim.orden[i], seleccion: sim.respuestas[i] ?? null,
    meta: `${seccion.nombre} · pregunta ${i + 1} de ${n}`,
    alElegir: (orig, cont) => {
      sim.respuestas[i] = orig;
      for (const b of cont.children) b.setAttribute('aria-pressed', String(Number(b.dataset.orig) === orig));
      E.guardarSimEnCurso(sim);
      progreso.firstChild.style.transform = `scaleX(${respondidas() / n})`;
    },
  });
  const progreso = h('div.progreso', { 'aria-hidden': 'true' }, h('span', { style: { transform: `scaleX(${respondidas() / n})` } }));

  montar(
    cabeceraEnfoque(() => { E.guardarSimEnCurso(sim); ir('simulacro'); }, crono, btnMarcar),
    progreso, avisoT,
    h('h1.visual-oculto', `Simulacro ${ex.id}`),
    tarjeta,
    h('div.pie-fijo.nav-examen',
      h('button.btn.secundario', { type: 'button', disabled: i === 0, onclick: () => mover(i - 1) }, 'Anterior'),
      h('button.btn.secundario.icono-solo', { type: 'button', 'aria-label': 'Mapa de preguntas', onclick: mapa }, icono('mapa')),
      i < n - 1
        ? h('button.btn.primario', { type: 'button', onclick: () => mover(i + 1) }, 'Siguiente')
        : h('button.btn.primario', { type: 'button', onclick: confirmarFin }, 'Terminar')),
  );
  tick();
  reloj = setInterval(tick, 1000);

  function mover(k) { sim.actual = k; E.guardarSimEnCurso(sim); pantallaExamen(); }
  function alternarMarca() {
    const k = sim.marcadas.indexOf(i);
    k >= 0 ? sim.marcadas.splice(k, 1) : sim.marcadas.push(i);
    E.guardarSimEnCurso(sim);
    const ahora = sim.marcadas.includes(i);
    btnMarcar.setAttribute('aria-pressed', String(ahora));
    btnMarcar.lastChild.textContent = ahora ? 'Marcada' : 'Marcar';
  }
  async function mapa() {
    const rejilla = h('div.mapa', sim.ids.map((_, k) => h('button.celda.num', {
      type: 'button', 'data-k': k,
      class: ['celda', sim.respuestas[k] != null ? 'hecha' : '', sim.marcadas.includes(k) ? 'marcada' : '', k === i ? 'actual' : ''].join(' '),
      'aria-label': `Pregunta ${k + 1}${sim.respuestas[k] != null ? ', respondida' : ', en blanco'}${sim.marcadas.includes(k) ? ', marcada' : ''}`,
    }, String(k + 1))));
    const elegida = new Promise((res) => rejilla.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-k]');
      if (b) { res(Number(b.dataset.k)); document.querySelector('.capa [data-accion="cerrar"]')?.click(); }
    }));
    const r = await Promise.race([elegida, hoja(`${respondidas()} de ${n} respondidas`, rejilla, [
      { texto: 'Terminar simulacro', valor: 'terminar' }, { texto: 'Cerrar', valor: 'cerrar', tipo: 'primario' }])]);
    if (typeof r === 'number') mover(r);
    else if (r === 'terminar') confirmarFin();
  }
  async function confirmarFin() {
    const blanco = n - respondidas();
    const marc = sim.marcadas.length;
    const r = await hoja('¿Terminar ahora?',
      blanco || marc ? `Quedan ${plural(blanco, 'pregunta en blanco', 'preguntas en blanco')} y ${plural(marc, 'marcada', 'marcadas')}. Las que están en blanco cuentan como error.` : 'Respondiste todas. Puedes revisar antes de entregar.',
      [{ texto: 'Seguir revisando', valor: 'no', tipo: 'primario' }, { texto: 'Terminar', valor: 'si' }]);
    if (r === 'si') terminarSimulacro();
  }
}

function terminarSimulacro() {
  clearInterval(reloj);
  const sim = E.estado().simEnCurso;
  if (!sim) return;
  const r = puntuar(sim);
  // Cada respuesta cuenta para la estadística (sin XP por pregunta); las respondidas mal entran a repaso.
  // Las que quedaron en blanco solo aparecen en «Repasar mis fallos».
  const respondidas = Object.keys(sim.respuestas).length;
  sim.ids.forEach((id, k) => { if (sim.respuestas[k] != null) E.responder(B.porId.get(id), sim.respuestas[k] === B.porId.get(id).correcta, { xp: false }); });
  const xp = respondidas ? r.aciertos * 5 + 50 : 0;
  E.sumarXP(xp);
  E.registrarSimulacro({
    examen: sim.examen, fecha: E.hoy(), aciertos: r.aciertos, total: r.total, puntaje: r.puntaje, escala: r.escala, respondidas,
    porSeccion: r.porSeccion, fallos: r.fallos.map((p) => p.id), debiles: r.debiles, xp,
    minutos: Math.round((Date.now() - sim.inicio) / 60000),
  });
  ir('resultado/0');
}

function pantallaResultado(k = '0') {
  const r = E.estado().simulacros[Number(k)];
  if (!r) return ir('simulacro');
  const ex = examen(r.examen);
  const unidad = ex.id === 'UNACH' ? ' %' : ` / ${r.escala}`;
  const ritmoObj = (ex.minutos * 60) / r.total;
  montar(
    h('h1.titulo', `Resultado ${ex.id}`),
    h('p.sub', `${ex.universidad} · ${r.fecha}`),
    h('div.panel.resultado',
      h('span.kpi-etq', 'Puntaje'),
      h('span.cifra-grande.num', `${r.puntaje}${unidad}`),
      h('span.meta', `${r.aciertos} de ${r.total} aciertos${ex.confirmado ? '' : ' · reparto por área estimado'} · +${r.xp} XP`)),
    h('h2.seccion', 'Por materia'),
    h('ul.barras', r.porSeccion.map((s) => h('li',
      h('div.barra-cab', h('span', s.nombre), h('span.num', `${s.aciertos}/${s.total}`)),
      h('div.barra', { 'aria-hidden': 'true' }, h('span', { style: { transform: `scaleX(${s.aciertos / s.total})` } }))))),
    h('h2.seccion', 'Puntos débiles'),
    r.debiles.length ? h('ul.lista-simple', r.debiles.map((t) => h('li',
      h('span.fila-titulo', t.tema), h('span.meta', `${t.materia} · ${t.ok} de ${t.total} bien`)))) : h('p', 'Ningún tema con fallos.'),
    h('p.meta', `Tiempo usado: ${r.minutos} min de ${ex.minutos}. Ritmo objetivo: ${Math.floor(ritmoObj / 60)} min ${Math.round(ritmoObj % 60)} s por pregunta.`),
    h('div.pie-fijo',
      r.fallos.length
        ? h('button.btn.primario.ancho', { type: 'button', onclick: () => iniciarSesion(r.fallos.map((id) => B.porId.get(id)).filter(Boolean), `Fallos del simulacro ${ex.id}`) }, `Repasar mis fallos (${r.fallos.length})`)
        : h('a.btn.primario.ancho', { href: '#/simulacro' }, 'Volver')),
  );
}

// ---------- Juegos ----------
const JUEGOS = [
  { id: 'relampago', nombre: 'Relámpago', icono: 'rayo', desc: '60 segundos. Encadena aciertos para multiplicar tus puntos.', fn: juegoRelampago },
  { id: 'emparejar', nombre: 'Emparejar', icono: 'pares', desc: 'Une cada término de ciencias con su pregunta. Tres rondas contra el reloj.', fn: juegoEmparejar },
  { id: 'vidas', nombre: 'Racha de vidas', icono: 'corazon', desc: 'Tres vidas. Cada tres aciertos sube la dificultad.', fn: juegoVidas },
];

function pantallaJuegos() {
  const rec = E.estado().juegos;
  montar(
    h('h1.titulo', 'Juegos'),
    h('p.sub', 'Práctica rápida con preguntas del banco. Suman XP.'),
    h('div.juegos', JUEGOS.map((j) => h('a.juego-tarjeta', { href: `#/juego/${j.id}`, 'data-juego': j.id },
      icono(j.icono, 24),
      h('span.juego-txt', h('span.fila-titulo', j.nombre), h('span.meta', j.desc)),
      h('span.juego-rec.num', rec[j.id] ? `Récord ${rec[j.id]}` : 'Sin récord')))),
  );
}

function pantallaJuego(id) {
  const j = JUEGOS.find((x) => x.id === id);
  if (!j) return ir('juegos');
  const cont = montar();
  j.fn(cont, {
    salir: () => ir('juegos'),
    cabecera: cabeceraEnfoque,
    tarjetaPregunta,
    marcar,
    reloj: (fn, ms) => { clearInterval(reloj); reloj = setInterval(fn, ms); return reloj; },
    pararReloj: () => clearInterval(reloj),
    fin: (titulo, datos, puntos, xp) => {
      clearInterval(reloj);
      document.body.classList.remove('enfoque');
      E.sumarXP(xp);
      const record = E.registrarJuego(j.id, puntos);
      montar(
        h('h1.titulo', titulo),
        h('p.sub', record && puntos ? 'Nuevo récord.' : `Récord: ${E.estado().juegos[j.id]}`),
        h('div.kpis.tres', datos.map(([a, b, c]) => kpi(a, b, c)), kpi('XP', `+${xp}`, `Total ${E.estado().xp}`)),
        h('div.acciones',
          h('button.btn.primario', { type: 'button', onclick: () => ir(`juego/${id}`) }, 'Jugar otra vez'),
          h('a.btn.secundario', { href: '#/juegos' }, 'Volver a juegos')));
    },
  });
}

// ---------- Progreso ----------
function pantallaProgreso() {
  const e = E.estado();
  const conDatos = B.materias.map((m) => ({ m, r: E.precision(m.preguntas) }));
  montar(
    h('h1.titulo', 'Progreso'),
    h('div.kpis',
      kpi('XP total', e.xp.toLocaleString('es-EC'), `+${E.xpHoy()} hoy`),
      kpi('Racha', plural(E.rachaActual(), 'día', 'días'), `Mejor: ${e.racha.mejor}`),
      kpi('Simulacros', String(e.simulacros.length), e.simulacros[0] ? `Último: ${e.simulacros[0].examen}` : 'Ninguno aún'),
      kpi('Logros', `${Object.keys(e.logros).length}/${E.LOGROS.length}`, 'Desbloqueados')),
    h('h2.seccion', 'Aciertos por materia'),
    h('ul.barras', conDatos.map(({ m, r }) => h('li',
      h('div.barra-cab', h('span', m.nombre), h('span.num', r.vistas ? `${pct(r.pct)} · ${r.vistas}` : '—')),
      h('div.barra', { 'aria-hidden': 'true' }, h('span', { style: { transform: `scaleX(${r.pct || 0})` } }))))),
    h('h2.seccion', 'Logros'),
    h('ul.logros', E.LOGROS.map((l) => h('li', { class: e.logros[l.id] ? 'logro ganado' : 'logro' },
      icono(e.logros[l.id] ? 'trofeo' : 'candado', 20),
      h('span.fila-txt', h('span.fila-titulo', l.nombre), h('span.meta', e.logros[l.id] ? `${l.detalle} Conseguido el ${e.logros[l.id]}.` : l.detalle))))),
    e.simulacros.length ? h('h2.seccion', 'Simulacros') : null,
    e.simulacros.length ? h('ul.lista-simple', e.simulacros.slice(0, 6).map((s, k) => h('li', h('a.fila.compacta', { href: `#/resultado/${k}` },
      h('span.fila-titulo', `${s.examen} · ${s.fecha}`), h('span.num', `${s.puntaje}${s.examen === 'UNACH' ? ' %' : ` / ${s.escala}`}`))))) : null,
    h('h2.seccion', 'Ajustes'),
    h('div.ajustes',
      ajuste('Tema', 'tema', [['sistema', 'Sistema'], ['claro', 'Claro'], ['oscuro', 'Oscuro']]),
      ajuste('Tamaño del texto', 'texto', [['normal', 'Normal'], ['grande', 'Grande']]),
      h('button.btn.peligro', { type: 'button', onclick: borrar }, 'Borrar mi progreso'),
      h('p.meta', 'Tu progreso se guarda solo en este teléfono. No hay cuentas ni servidor.')),
  );
}

function ajuste(etiqueta, clave, opciones) {
  const actual = E.estado().ajustes[clave];
  return h('div.ajuste', h('span.ajuste-etq', { id: `aj-${clave}` }, etiqueta),
    h('div.segmentos', { role: 'radiogroup', 'aria-labelledby': `aj-${clave}` }, opciones.map(([v, t]) =>
      h('button.segmento', { type: 'button', role: 'radio', 'aria-checked': String(v === actual), onclick: () => { E.ajustar(clave, v); pantallaProgreso(); } }, t))));
}

async function borrar() {
  const r = await hoja('¿Borrar todo tu progreso?', 'Se eliminan XP, racha, logros, repasos y simulacros de este teléfono. No se puede deshacer.', [
    { texto: 'Cancelar', valor: 'no', tipo: 'primario' }, { texto: 'Borrar', valor: 'si', tipo: 'peligro' }]);
  if (r === 'si') { E.borrarTodo(); pantallaProgreso(); aviso('Progreso borrado.', { icono: 'check' }); }
}
