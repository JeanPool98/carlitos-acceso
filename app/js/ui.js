// Utilidades de interfaz: nodos, iconos, hojas inferiores, avisos y mensajes.

/** Crea un elemento: h('button.btn', { onclick }, 'Texto', hijo...) */
export function h(sel, attrs = {}, ...hijos) {
  if (typeof attrs !== 'object' || attrs === null || attrs instanceof Node || Array.isArray(attrs)) {
    hijos.unshift(attrs);
    attrs = {};
  }
  const [tag, ...clases] = sel.split('.');
  const el = document.createElement(tag || 'div');
  if (clases.length) el.className = clases.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of hijos.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const P = {
  inicio: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  entrenar: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  simulacro: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 2.5h5M12 2.5V6M18.5 6.5l1.5-1.5"/>',
  juegos: '<path d="M7 8h10a4 4 0 0 1 4 4v1.5a3.5 3.5 0 0 1-6.3 2.1L14 14.5h-4l-.7 1.1A3.5 3.5 0 0 1 3 13.5V12a4 4 0 0 1 4-4z"/><path d="M7.5 11v3M6 12.5h3"/><circle cx="15.5" cy="11.5" r=".8" fill="currentColor"/><circle cx="17.5" cy="13.5" r=".8" fill="currentColor"/>',
  progreso: '<path d="M4 20h16M7 16v-4M12 16V8M17 16V5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  bandera: '<path d="M6 21V4M6 4.5h10.5l-2 4 2 4H6"/>',
  aviso: '<path d="M12 4 21 19.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  volver: '<path d="M15 5l-7 7 7 7"/>',
  derecha: '<path d="M9 5l7 7-7 7"/>',
  rayo: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  pares: '<rect x="3.5" y="4.5" width="7" height="6" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="6" rx="1.5"/><path d="M10.5 7.5h3a2 2 0 0 1 2 2v4"/>',
  corazon: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  llama: '<path d="M12 21a6 6 0 0 0 6-6c0-3.5-2.5-5.5-3.5-8.5-1.5 2-2 3.5-2.5 5-1-1-1.5-2.5-1.5-4C7.5 9.5 6 12.2 6 15a6 6 0 0 0 6 6z"/>',
  trofeo: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20.5h7M9.5 17h5v3.5h-5z"/>',
  candado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  mapa: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>',
  repetir: '<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>',
};

export function icono(nombre, tam = 20) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', tam);
  s.setAttribute('height', tam);
  s.setAttribute('fill', 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', '1.6');
  s.setAttribute('stroke-linecap', 'round');
  s.setAttribute('stroke-linejoin', 'round');
  s.setAttribute('aria-hidden', 'true');
  s.classList.add('ico');
  s.innerHTML = P[nombre] || '';
  return s;
}

export const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Aviso flotante (logros, XP). */
export function aviso(texto, { icono: ic = 'trofeo' } = {}) {
  const zona = document.getElementById('avisos');
  const t = h('div.toast', { role: 'status' }, icono(ic, 18), h('span', texto));
  zona.append(t);
  setTimeout(() => {
    t.classList.add('sale');
    setTimeout(() => t.remove(), 200);
  }, 3500);
}

/** Hoja inferior con acciones. Devuelve una promesa con el valor del botón pulsado (o null). */
export function hoja(titulo, cuerpo, acciones) {
  return new Promise((resolver) => {
    const previo = document.activeElement;
    const cerrar = (v) => {
      capa.classList.add('sale');
      document.removeEventListener('keydown', teclas);
      setTimeout(() => capa.remove(), 180);
      previo?.focus?.();
      resolver(v);
    };
    const teclas = (ev) => { if (ev.key === 'Escape') cerrar(null); };
    const panel = h('div.hoja', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hoja-titulo' },
      h('h2.hoja-titulo', { id: 'hoja-titulo' }, titulo),
      cuerpo instanceof Node ? cuerpo : h('p.hoja-texto', cuerpo),
      h('div.hoja-acciones', acciones.map((a) =>
        h(`button.btn.${a.tipo || 'secundario'}`, { type: 'button', onclick: () => cerrar(a.valor), 'data-accion': a.valor }, a.texto))),
    );
    const capa = h('div.capa', { onclick: (ev) => { if (ev.target === capa) cerrar(null); } }, panel);
    document.body.append(capa);
    document.addEventListener('keydown', teclas);
    panel.querySelector('button')?.focus();
  });
}

/** Número flotante «+20 XP» junto a un elemento. */
export function flotarXP(junto, n) {
  if (!n) return;
  const f = h('span.xp-flota', { 'aria-hidden': 'true' }, `+${n} XP`);
  junto.append(f);
  setTimeout(() => f.remove(), 700);
}

const al = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const MSJ = {
  acierto: (seguidas) => (seguidas >= 3 ? `Correcta. ${seguidas} seguidas.` : al(['Correcta. Bien razonado.', 'Exacto.', 'Correcta. Vas con buen ritmo.', 'Eso ya lo dominas.'])),
  fallo: () => al(['No era esa. Mira por qué.', 'Casi. Revisa la explicación.', 'Error común. Queda para repaso.', 'Ahora ya sabes qué ajustar.']),
};

export const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)} %`);
export const fmtTiempo = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const z = (n) => String(n).padStart(2, '0');
  return hh ? `${hh}:${z(mm)}:${z(ss)}` : `${z(mm)}:${z(ss)}`;
};
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
