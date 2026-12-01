// Los tres juegos. Reciben el contenedor y utilidades de main.js (ctx).
import * as E from './estado.js';
import { barajar, ordenOpciones, paresEmparejar, poolRapido } from './banco.js';
import { h, icono, fmtTiempo } from './ui.js';

const sinRepetir = (pool) => {
  let cola = barajar(pool);
  return () => (cola.length ? cola.pop() : (cola = barajar(pool), cola.pop()));
};

// ---------- Relámpago: 60 s, multiplicador por racha ----------
export function juegoRelampago(cont, ctx) {
  const DURACION = 60000;
  const siguienteP = sinRepetir(poolRapido());
  let puntos = 0, aciertos = 0, intentos = 0, racha = 0, mejorRacha = 0, bloqueado = false;
  const fin0 = Date.now() + DURACION;

  const num = h('span.crono.num', '60');
  const barra = h('div.progreso.tiempo', { 'aria-hidden': 'true' }, h('span'));
  const marcador = h('p.marcador.num', { 'aria-live': 'polite' });
  const zona = h('div.zona-juego');
  cont.append(ctx.cabecera(ctx.salir, num, h('span.meta', 'Relámpago')), barra, h('h1.visual-oculto', 'Relámpago'), marcador, zona);

  const mult = () => (racha >= 6 ? 3 : racha >= 3 ? 2 : 1);
  const pintarMarcador = () => marcador.replaceChildren(h('span', `${puntos} ${puntos === 1 ? 'punto' : 'puntos'}`), h('span.mult', `x${mult()}`));

  function nueva() {
    bloqueado = false;
    const p = siguienteP();
    const orden = ordenOpciones(p);
    const t = ctx.tarjetaPregunta({
      p, orden, meta: p.materia,
      alElegir: (orig, ops) => {
        if (bloqueado) return;
        bloqueado = true;
        intentos++;
        const ok = orig === p.correcta;
        E.responder(p, ok, { repaso: false, xp: false });
        for (const b of ops.children) {
          b.disabled = true;
          const o = Number(b.dataset.orig);
          if (o === p.correcta) ctx.marcar(b, 'correcta', 'Correcta');
          else if (o === orig) ctx.marcar(b, 'incorrecta', 'Tu respuesta');
        }
        if (ok) { racha++; aciertos++; puntos += mult(); mejorRacha = Math.max(mejorRacha, racha); }
        else { racha = 0; t.classList.add('tiembla'); }
        pintarMarcador();
        setTimeout(() => { if (Date.now() < fin0) nueva(); }, ok ? 350 : 900);
      },
    });
    t.classList.add('entra');
    zona.replaceChildren(t);
  }

  pintarMarcador();
  nueva();
  ctx.reloj(() => {
    const resta = fin0 - Date.now();
    num.textContent = String(Math.max(0, Math.ceil(resta / 1000)));
    barra.firstChild.style.transform = `scaleX(${Math.max(0, resta / DURACION)})`;
    num.classList.toggle('critico', resta <= 10000);
    if (resta <= 0) {
      ctx.fin('Tiempo', [['Puntos', String(puntos), 'Con multiplicador'], ['Aciertos', `${aciertos}/${intentos}`, `Mejor racha ${mejorRacha}`]],
        puntos, puntos * 2);
    }
  }, 100);
}

// ---------- Emparejar: término ↔ pregunta, 3 rondas de 4 ----------
export function juegoEmparejar(cont, ctx) {
  const POR_RONDA = 4;
  const pares = paresEmparejar(3 * POR_RONDA);
  const RONDAS = Math.max(1, Math.floor(pares.length / POR_RONDA)); // 3 con el banco actual
  const inicio = Date.now();
  let ronda = 0, errores = 0, hechos = 0, selT = null, selD = null;

  const num = h('span.crono.num', '00:00');
  const estadoR = h('p.marcador.num', { 'aria-live': 'polite' });
  const zona = h('div.zona-juego');
  cont.append(ctx.cabecera(ctx.salir, num, h('span.meta', 'Emparejar')), h('h1.visual-oculto', 'Emparejar'), estadoR, zona);

  function pintarRonda() {
    const lote = pares.slice(ronda * POR_RONDA, ronda * POR_RONDA + POR_RONDA);
    hechos = 0; selT = null; selD = null;
    estadoR.replaceChildren(h('span', `Ronda ${ronda + 1} de ${RONDAS}`), h('span', `${errores} errores`));
    const terminos = h('div.terminos', barajar(lote).map((x) => h('button.ficha.termino', { type: 'button', 'data-par': x.id, 'aria-pressed': 'false', onclick: (ev) => elegir('t', ev.currentTarget) }, x.termino)));
    const defs = h('div.definiciones', barajar(lote).map((x) => h('button.ficha.definicion', { type: 'button', 'data-par': x.id, 'aria-pressed': 'false', onclick: (ev) => elegir('d', ev.currentTarget) }, x.definicion)));
    zona.replaceChildren(h('p.meta', 'Toca un término y luego la pregunta que responde.'), terminos, defs);
    zona.classList.remove('entra'); void zona.offsetWidth; zona.classList.add('entra');
  }

  function elegir(lado, b) {
    if (b.classList.contains('hecha')) return;
    if (lado === 't') { selT?.setAttribute('aria-pressed', 'false'); selT = b; }
    else { selD?.setAttribute('aria-pressed', 'false'); selD = b; }
    b.setAttribute('aria-pressed', 'true');
    if (!selT || !selD) return;
    const [a, c] = [selT, selD];
    selT = selD = null;
    if (a.dataset.par === c.dataset.par) {
      for (const x of [a, c]) { x.classList.add('hecha'); x.disabled = true; x.setAttribute('aria-pressed', 'false'); x.prepend(icono('check', 16)); }
      if (++hechos === POR_RONDA) {
        ronda++;
        if (ronda === RONDAS) return terminar();
        setTimeout(pintarRonda, 400);
      }
    } else {
      errores++;
      estadoR.lastChild.textContent = `${errores} errores`;
      for (const x of [a, c]) {
        x.classList.remove('tiembla'); void x.offsetWidth; x.classList.add('tiembla');
        setTimeout(() => x.setAttribute('aria-pressed', 'false'), 250);
      }
    }
  }

  function terminar() {
    const seg = Math.round((Date.now() - inicio) / 1000);
    const puntos = Math.max(0, 120 - seg - errores * 5);
    ctx.fin('Todo emparejado', [['Tiempo', fmtTiempo(seg * 1000), `${RONDAS * POR_RONDA} pares`], ['Errores', String(errores), `Puntos ${puntos}`]],
      puntos, Math.max(10, Math.round(puntos / 2)));
  }

  pintarRonda();
  ctx.reloj(() => { num.textContent = fmtTiempo(Date.now() - inicio); }, 500);
}

// ---------- Racha de vidas: 3 vidas, sube la dificultad ----------
export function juegoVidas(cont, ctx) {
  let vidas = 3, aciertos = 0, bloqueado = false;
  const usadas = new Set();
  const pool = poolRapido();
  const corazones = h('span.vidas', { 'aria-label': '3 vidas', role: 'img' });
  const marcador = h('p.marcador.num', { 'aria-live': 'polite' });
  const zona = h('div.zona-juego');
  cont.append(ctx.cabecera(ctx.salir, corazones, h('span.meta', 'Racha de vidas')), h('h1.visual-oculto', 'Racha de vidas'), marcador, zona);

  const nivel = () => Math.min(3, 1 + Math.floor(aciertos / 3));
  function pintar() {
    corazones.replaceChildren(...[0, 1, 2].map((k) => { const c = icono('corazon', 20); if (k < vidas) c.classList.add('llena'); return c; }));
    corazones.setAttribute('aria-label', `${vidas} ${vidas === 1 ? 'vida' : 'vidas'}`);
    marcador.replaceChildren(h('span', `${aciertos} aciertos`), h('span', `Nivel ${nivel()}`));
  }

  function nueva() {
    bloqueado = false;
    let candidatas = pool.filter((p) => p.dificultad === nivel() && !usadas.has(p.id));
    if (!candidatas.length) candidatas = pool.filter((p) => !usadas.has(p.id));
    if (!candidatas.length) return terminar('Banco completado');
    const p = candidatas[Math.floor(Math.random() * candidatas.length)];
    usadas.add(p.id);
    const t = ctx.tarjetaPregunta({
      p, orden: ordenOpciones(p), meta: `${p.materia} · nivel ${p.dificultad}`,
      alElegir: (orig, ops) => {
        if (bloqueado) return;
        bloqueado = true;
        const ok = orig === p.correcta;
        E.responder(p, ok, { repaso: !ok, xp: false });
        for (const b of ops.children) {
          b.disabled = true;
          const o = Number(b.dataset.orig);
          if (o === p.correcta) ctx.marcar(b, 'correcta', 'Correcta');
          else if (o === orig) ctx.marcar(b, 'incorrecta', 'Tu respuesta');
        }
        if (ok) aciertos++;
        else { vidas--; t.classList.add('tiembla'); corazones.classList.remove('pierde'); void corazones.offsetWidth; corazones.classList.add('pierde'); }
        pintar();
        setTimeout(() => (vidas > 0 ? nueva() : terminar('Sin vidas')), ok ? 450 : 1100);
      },
    });
    t.classList.add('entra');
    zona.replaceChildren(t);
  }

  function terminar(titulo) {
    ctx.fin(titulo, [['Aciertos', String(aciertos), `Nivel alcanzado ${nivel()}`], ['Vidas', String(vidas), 'Restantes']], aciertos, aciertos * 5);
  }

  pintar();
  nueva();
}
