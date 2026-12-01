#!/usr/bin/env node
// Valida datos/preguntas.json contra el esquema y datos/examenes.json.
// Uso: node herramientas/validar.js   (sale con código 1 si hay errores)
'use strict';
const path = require('path');

const raiz = path.join(__dirname, '..');
const q = require(path.join(raiz, 'datos', 'preguntas.json'));
const cfg = require(path.join(raiz, 'datos', 'examenes.json'));

const errores = [];
const err = (id, msg) => errores.push(`${id}: ${msg}`);
const materias = new Map(cfg.materias.map((m) => [m.nombre, m]));
const FUENTES = ['original', 'prueba anterior'];
const MOJIBAKE = /�|Ã[\u0080-¿¡-ÿ]|Â[ -¿]/;
const LETRA = /\b(opci[oó]n|alternativa|literal|respuesta)\s+\(?[A-D]\)?(?![\w'])/;
const texto = (v) => typeof v === 'string' && v.trim().length > 0;

if (!Array.isArray(q)) {
  console.error('preguntas.json debe ser un array');
  process.exit(1);
}

const ids = new Set();
const conteo = {};
const posiciones = [0, 0, 0, 0];

for (const [i, p] of q.entries()) {
  const id = p && p.id ? p.id : `#${i}`;
  if (!texto(p.id)) err(id, 'falta id');
  else if (ids.has(p.id)) err(id, 'id duplicado');
  else ids.add(p.id);

  const m = materias.get(p.materia);
  if (!texto(p.materia)) err(id, 'falta materia');
  else if (!m) err(id, `materia desconocida "${p.materia}"`);
  else {
    if (!p.id.startsWith(m.prefijo + '-')) err(id, `el id no usa el prefijo ${m.prefijo}`);
    if (!m.temas.includes(p.tema)) err(id, `tema fuera de la lista: "${p.tema}"`);
  }

  if (![1, 2, 3].includes(p.dificultad)) err(id, 'dificultad debe ser 1, 2 o 3');
  if (!texto(p.enunciado)) err(id, 'falta enunciado');

  if (!Array.isArray(p.opciones) || p.opciones.length !== 4) err(id, 'debe tener exactamente 4 opciones');
  else {
    if (!p.opciones.every(texto)) err(id, 'hay opciones vacías');
    const norm = p.opciones.map((o) => String(o).trim());
    if (new Set(norm).size !== 4) err(id, 'opciones repetidas');
  }

  if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta > 3) err(id, 'correcta debe ser un índice 0-3 (una sola)');
  else posiciones[p.correcta]++;

  if (!texto(p.explicacion)) err(id, 'falta explicacion');
  else if (LETRA.test(p.explicacion)) err(id, 'la explicacion nombra una opción por su letra (la app baraja)');
  if (!texto(p.errorComun)) err(id, 'falta errorComun');
  if (!FUENTES.includes(p.fuente)) err(id, `fuente debe ser ${FUENTES.join(' | ')}`);

  if (MOJIBAKE.test(JSON.stringify(p))) err(id, 'texto con codificación rota (mojibake)');

  if (m) conteo[p.materia] = (conteo[p.materia] || 0) + 1;
}

console.log('Preguntas por materia:');
for (const m of cfg.materias) {
  const n = conteo[m.nombre] || 0;
  const ok = n >= m.minimo;
  console.log(`  ${ok ? 'OK ' : 'BAJO'} ${m.nombre.padEnd(26)} ${String(n).padStart(3)} (mínimo ${m.minimo})`);
  if (!ok) errores.push(`${m.nombre}: ${n} preguntas, mínimo ${m.minimo}`);
}
console.log(`Total: ${q.length} | posición de la correcta 0-3: ${posiciones.join(' / ')}`);

if (errores.length) {
  console.error(`\n${errores.length} error(es):`);
  for (const e of errores) console.error('  - ' + e);
  process.exit(1);
}
console.log('Validación correcta.');
