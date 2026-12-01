"""Prueba de extremo a extremo de la app (Playwright, viewport 390x844).

Uso (con la app servida en http://localhost:8765):
    python -m http.server 8765            # en la raíz del proyecto, en otra terminal
    python herramientas/probar_app.py     # requiere: pip install playwright && playwright install chromium

Comprueba: Entrenar con un fallo y su explicación, Simulacro con resultado por materia,
los tres juegos de principio a fin, consola sin errores, manifest + service worker + modo sin conexión.
Guarda capturas en capturas/.
"""
import json
import pathlib
import sys
import urllib.request

from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
RAIZ = pathlib.Path(__file__).resolve().parent.parent
CAPTURAS = RAIZ / 'capturas'
CAPTURAS.mkdir(exist_ok=True)
errores = []
resultados = []


def ok(nombre):
    resultados.append(nombre)
    print(f'  OK  {nombre}')


def correcta_de(pg):
    """Texto de la opción correcta de la pregunta visible, leído del banco cargado."""
    return pg.evaluate("""() => {
        const enun = document.querySelector('.enunciado p').textContent;
        const p = window.__banco.preguntas.find(q => q.enunciado === enun);
        return { correcta: p.opciones[p.correcta], explicacion: p.explicacion, errorComun: p.errorComun };
    }""")


def limpio(pg):
    """Espera a que no haya hojas ni avisos en pantalla antes de una captura."""
    expect(pg.locator('.capa')).to_have_count(0)
    expect(pg.locator('.toast')).to_have_count(0, timeout=8000)


def opcion(pg, texto, buena=True):
    botones = pg.locator('.opciones .opcion')
    for i in range(botones.count()):
        b = botones.nth(i)
        if (b.locator('.opcion-txt').inner_text() == texto) == buena:
            return b
    raise AssertionError('opción no encontrada')


with sync_playwright() as p:
    nav = p.chromium.launch()
    ctx = nav.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, locale='es-EC')
    pg = ctx.new_page()
    pg.clock.install()
    pg.on('console', lambda m: errores.append(f'{m.type}: {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errores.append(f'pageerror: {e}'))

    pg.goto(URL)
    pg.wait_for_load_state('networkidle')
    expect(pg.locator('h1')).to_contain_text('Carlitos')
    pg.screenshot(path=str(CAPTURAS / '0-primer-uso.png'))
    pg.get_by_role('button', name='Hacer el diagnóstico').click()
    expect(pg.locator('.enunciado')).to_be_visible()
    ok('Inicio carga con el saludo y el diagnóstico de primer uso arranca')

    # ---------- Entrenar con un fallo ----------
    pg.goto(URL + '#/entrenar/UTA')
    pg.get_by_role('button', name='Biología').click()
    pg.get_by_role('button', name='Todos los temas').click()
    expect(pg.locator('.enunciado')).to_be_visible()
    d = correcta_de(pg)
    opcion(pg, d['correcta'], buena=False).click()
    expect(pg.locator('.explica')).to_contain_text(d['explicacion'][:40])
    expect(pg.locator('.error-comun')).to_contain_text(d['errorComun'][:30])
    expect(pg.locator('.opcion.correcta')).to_have_count(1)
    expect(pg.locator('.opcion.incorrecta')).to_have_count(1)
    limpio(pg)
    pg.wait_for_timeout(400)
    pg.screenshot(path=str(CAPTURAS / '2-entrenar-fallo.png'), full_page=True)
    ok('Entrenar: al fallar aparece la explicación y el error común del banco')
    continuar = pg.locator('.pie-fijo .btn')
    total_vistas = 1
    while True:
        continuar.click()
        if pg.locator('h1', has_text='Sesión cerrada').count():
            break
        total_vistas += 1
        opcion(pg, correcta_de(pg)['correcta']).click()
        expect(continuar).to_be_enabled()
    expect(pg.locator('h1')).to_have_text('Sesión cerrada')
    assert total_vistas == 11, f'la pregunta fallada debía volver en la sesión (vistas {total_vistas})'
    expect(pg.locator('.lista-simple li')).to_have_count(1)
    ok('Entrenar: la fallada vuelve en la sesión y la sesión termina con resumen')

    # ---------- Simulacro ----------
    pg.goto(URL + '#/simulacro')
    pg.locator('[data-empezar="UTA"]').click()
    expect(pg.locator('.crono')).to_have_text('1:30:00')
    for k in range(12):
        d = correcta_de(pg)
        opcion(pg, d['correcta'], buena=k % 3 != 2).click()  # 8 bien, 4 mal
        pg.get_by_role('button', name='Siguiente').click()
    pg.get_by_role('button', name='Mapa de preguntas').click()
    expect(pg.locator('.mapa .celda.hecha')).to_have_count(12)
    pg.get_by_role('button', name='Terminar simulacro').click()
    pg.locator('.capa [data-accion="si"]').click()
    expect(pg.locator('h1')).to_have_text('Resultado UTA')
    expect(pg.locator('.barras li')).to_have_count(4)
    expect(pg.locator('.cifra-grande')).to_contain_text('/ 1000')
    expect(pg.get_by_role('button', name='Repasar mis fallos')).to_be_visible()
    limpio(pg)
    pg.screenshot(path=str(CAPTURAS / '3-simulacro-resultado.png'))
    ok('Simulacro UTA termina y muestra puntaje sobre 1000 y resultado por materia')
    pg.get_by_role('button', name='Repasar mis fallos').click()
    expect(pg.locator('.enunciado')).to_be_visible()
    ok('«Repasar mis fallos» abre Entrenar con los fallos')
    # UNACH: se termina a mano sin responder.
    pg.goto(URL + '#/simulacro')
    pg.locator('[data-empezar="UNACH"]').click()
    expect(pg.locator('.crono')).to_have_text('1:30:00')
    expect(pg.locator('.pregunta .meta')).to_contain_text('de 80')
    pg.get_by_role('button', name='Mapa de preguntas').click()
    pg.get_by_role('button', name='Terminar simulacro').click()
    pg.locator('.capa [data-accion="si"]').click()
    expect(pg.locator('h1')).to_have_text('Resultado UNACH')
    expect(pg.locator('.barras li')).to_have_count(4)
    expect(pg.locator('.cifra-grande')).to_contain_text('%')
    # UEB: se navega entre preguntas y se deja agotar el tiempo (el cronómetro no debe duplicarse).
    pg.goto(URL + '#/simulacro')
    pg.locator('[data-empezar="UEB"]').click()
    expect(pg.locator('.crono')).to_have_text('2:00:00')
    expect(pg.locator('.pregunta .meta')).to_contain_text('de 100')
    for _ in range(4):
        pg.get_by_role('button', name='Siguiente').click()
    pg.get_by_role('button', name='Anterior').click()
    pg.clock.fast_forward('01:31:00')
    expect(pg.locator('h1')).to_have_text('Simulacro UEB')
    pg.clock.fast_forward('00:30:00')
    expect(pg.locator('h1')).to_have_text('Resultado UEB')
    expect(pg.locator('.barras li')).to_have_count(4)
    expect(pg.locator('.cifra-grande')).to_contain_text('/ 100')
    assert len(pg.evaluate("JSON.parse(localStorage.getItem('carlitos-acceso:v1')).simulacros")) == 3
    ok('Simulacros UNACH (80, 90 min) y UEB (100, 120 min); el de UEB termina solo al agotarse el tiempo')

    # ---------- Juegos ----------
    limpio(pg)
    pg.goto(URL + '#/juego/relampago')
    expect(pg.locator('.enunciado')).to_be_visible()
    opcion(pg, correcta_de(pg)['correcta']).click()
    pg.wait_for_timeout(500)
    pg.screenshot(path=str(CAPTURAS / '4-juego-relampago.png'))
    pg.clock.fast_forward(61000)
    expect(pg.locator('h1')).to_have_text('Tiempo')
    ok('Relámpago arranca y termina a los 60 s')

    pg.goto(URL + '#/juego/emparejar')
    for _ in range(3):
        expect(pg.locator('.ficha.termino:not(.hecha)')).to_have_count(4)
        for par in pg.locator('.ficha.termino').evaluate_all('els => els.map(e => e.dataset.par)'):
            pg.locator(f'.ficha.termino[data-par="{par}"]').click()
            pg.locator(f'.ficha.definicion[data-par="{par}"]').click()
        pg.wait_for_timeout(500)
    expect(pg.locator('h1')).to_have_text('Todo emparejado')
    ok('Emparejar arranca y termina tras 3 rondas')

    pg.goto(URL + '#/juego/vidas')
    for _ in range(3):
        expect(pg.locator('.opciones .opcion:not([disabled])').first).to_be_visible()
        opcion(pg, correcta_de(pg)['correcta'], buena=False).click()
        pg.wait_for_timeout(1300)
    expect(pg.locator('h1')).to_have_text('Sin vidas')
    pg.get_by_role('button', name='Jugar otra vez').click()
    expect(pg.locator('body')).to_have_class('enfoque')
    expect(pg.locator('.nav')).to_be_hidden()
    ok('Racha de vidas arranca y termina al perder 3 vidas; «Jugar otra vez» vuelve a pantalla completa')

    # ---------- Inicio con progreso, tema oscuro ----------
    pg.goto(URL + '#/')
    limpio(pg)
    expect(pg.locator('.kpi-val').first).not_to_have_text('0 días')
    pg.screenshot(path=str(CAPTURAS / '1-inicio.png'))
    ok('Inicio refleja XP, racha y repasos')
    pg.goto(URL + '#/progreso')
    pg.get_by_role('radio', name='Oscuro').click()
    assert pg.evaluate("document.documentElement.dataset.theme") == 'oscuro'
    pg.screenshot(path=str(CAPTURAS / '5-progreso-oscuro.png'), full_page=True)
    ok('Tema oscuro se aplica y se guarda')
    guardado = pg.evaluate("JSON.parse(localStorage.getItem('carlitos-acceso:v1'))")
    assert guardado['xp'] > 0 and guardado['simulacros'], 'el progreso no está en localStorage'
    ok('Progreso guardado en localStorage')

    # ---------- PWA: manifest, service worker y sin conexión ----------
    man = json.loads(urllib.request.urlopen(URL + 'manifest.webmanifest').read())
    assert man['display'] == 'standalone' and man['start_url'] and man['name']
    tamanos = {i['sizes'] for i in man['icons']}
    assert {'192x192', '512x512'} <= tamanos
    for i in man['icons']:
        assert urllib.request.urlopen(URL + i['src']).status == 200
    ok('Manifest instalable: name, start_url, display standalone, iconos 192 y 512')
    pg.evaluate('navigator.serviceWorker.ready')
    pg.reload()
    pg.wait_for_load_state('networkidle')
    assert pg.evaluate('!!navigator.serviceWorker.controller'), 'el service worker no controla la página'
    ok('Service worker activo y controlando la página')
    ctx.set_offline(True)
    pg.reload()
    expect(pg.locator('h1')).to_be_visible()
    pg.goto(URL + '#/entrenar')
    expect(pg.locator('.lista-materias li').first).to_be_visible()
    ctx.set_offline(False)
    ok('Funciona sin conexión')

    nav.close()

if errores:
    print('\nErrores de consola:\n  ' + '\n  '.join(errores))
    sys.exit(1)
print(f'\n{len(resultados)} comprobaciones correctas, consola sin errores.')
