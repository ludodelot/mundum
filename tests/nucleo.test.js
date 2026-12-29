const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../nucleo.js');

test('separa propiedades y cuerpo', () => {
  const r = N.separar('---\ntitle: "Hola: mundo"\ntags: [a, b]\nlista:\n  - uno\n  - dos\n---\n# T\n');
  assert.deepEqual(r.props, [['title', ['Hola: mundo']], ['tags', ['a', 'b']], ['lista', ['uno', 'dos']]]);
  assert.equal(r.cuerpo, '# T\n');
});
test('una línea divisoria no es un bloque de propiedades', () => {
  assert.equal(N.separar('Hola\n\n---\n\nAdiós').cuerpo, 'Hola\n\n---\n\nAdiós');
});
test('marca solo la tarea pedida e ignora las del código', () => {
  const t = '---\na: 1\n---\n```\n- [ ] código\n```\n- [ ] uno\n  - [x] dos\n> 1. [ ] tres\n';
  assert.equal(N.marcarTarea(t, 0), t.replace('- [ ] uno', '- [x] uno'));
  assert.equal(N.marcarTarea(t, 1), t.replace('- [x] dos', '- [ ] dos'));
  assert.equal(N.marcarTarea(t, 2), t.replace('1. [ ] tres', '1. [x] tres'));
});
test('marcar y desmarcar devuelve el mismo archivo', () => {
  const t = '* [ ] a\n\n\n+ [x] b   \n\ttexto';
  assert.equal(N.marcarTarea(N.marcarTarea(t, 0), 0), t);
});
test('conserva los saltos de línea de Windows y de Unix', () => {
  for (const t of ['a\r\nb\r\n', 'a\nb\n', '', '\uFEFF# a\r\n']) assert.equal(N.cerrarTexto(N.abrirTexto(t)), t);
});
test('saca las notas al pie, pero no las que están en código', () => {
  const r = N.notas('Hola[^1]\n\n[^1]: nota\n~~~\n[^2]: código\n~~~');
  assert.deepEqual(r.lista, [{ clave: '1', texto: 'nota' }]);
  assert.match(r.texto, /\[\^2\]: código/);
});
test('nombres y anclas con acentos', () => {
  assert.equal(N.nombreBase('notas/Pan de Aceite.md'), 'pan de aceite');
  assert.equal(N.ancla('¿Qué hacemos primero?'), 'qué-hacemos-primero');
});
