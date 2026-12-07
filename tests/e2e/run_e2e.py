"""Tests navigateur de bout en bout (Playwright).
La vraie couche de données est remplacée par tests/e2e/fake-api.js (en mémoire).
Usage : python3 tests/e2e/run_e2e.py  (depuis la racine du projet)"""
import http.server, threading, functools, os, re, sys
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SHOTS = os.path.join(ROOT, 'tests', 'e2e', 'screenshots')
os.makedirs(SHOTS, exist_ok=True)
FAKE = open(os.path.join(ROOT, 'tests', 'e2e', 'fake-api.js')).read()

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
handler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:8765/'

passed = []
def ok(msg):
    passed.append(msg)
    print('  ✓', msg)

def setup(ctx):
    ctx.route(re.compile(r'.*/js/data/api\.js$'), lambda r: r.fulfill(body=FAKE, content_type='text/javascript'))
    ctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.abort())

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, timezone_id='Europe/Paris', locale='fr-FR', has_touch=True)
    setup(ctx)
    page = ctx.new_page()
    errors = []
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))

    print('Connexion')
    page.goto(URL)
    expect(page.get_by_text('Connexion', exact=True)).to_be_visible()
    page.screenshot(path=f'{SHOTS}/01-connexion-mobile.png')
    page.fill('input[name=email]', 'lyne@test.fr')
    page.fill('input[name=password]', 'mauvais')
    page.click('.pw-toggle')
    assert page.get_attribute('input[name=password]', 'type') == 'text'
    page.click('.pw-toggle')
    assert page.get_attribute('input[name=password]', 'type') == 'password'
    ok('bouton œil : afficher / masquer le mot de passe')
    page.click('button[type=submit]')
    expect(page.get_by_text('Adresse e-mail ou mot de passe incorrect.')).to_be_visible()
    ok('mauvais mot de passe : message d’erreur clair')
    page.fill('input[name=password]', 'motdepasse1')
    page.click('button[type=submit]')
    expect(page.locator('h1.page-title')).to_have_text('Accueil')
    ok('connexion → tableau de bord')
    expect(page.get_by_text('Aucun objectif pour aujourd’hui')).to_be_visible()
    ok('état vide des objectifs')
    page.screenshot(path=f'{SHOTS}/02-accueil-vide-mobile.png', full_page=True)

    print('Objectifs du jour')
    def add_goal(title, freq=None, time=None):
        page.click('[data-add]')
        dlg = page.locator('dialog.modal')
        expect(dlg).to_be_visible()
        dlg.locator('input[name=title]').fill(title)
        if freq: dlg.locator(f'[data-k="{freq}"]').click()
        if time: dlg.locator('input[name=due_time]').fill(time)
        dlg.locator('button[type=submit]').click()
        expect(dlg).to_have_count(0)
        expect(page.locator('.goal-title', has_text=title)).to_be_visible()

    # validation : titre vide refusé
    page.click('[data-add]')
    page.locator('dialog.modal button[type=submit]').click()
    expect(page.locator('dialog.modal input[name=title].invalid')).to_be_visible()
    page.locator('dialog.modal [data-close]').click()
    expect(page.locator('dialog.modal')).to_have_count(0)
    ok('titre vide refusé')

    add_goal('Faire ma séance de musculation', time='07:00')
    add_goal('Atteindre mon objectif de protéines')
    add_goal('Prendre mes compléments', freq='days')
    add_goal('Préparer mes repas pour demain', freq='once')
    expect(page.locator('[data-progress-label]')).to_have_text('0/4 objectifs terminés — 0 %')
    ok('4 objectifs créés (quotidien, heure, certains jours, ponctuel)')
    expect(page.locator('.goal', has_text='Faire ma séance').locator('.overdue')).to_be_visible()
    ok('objectif horaire dépassé signalé « en retard »')

    def xp_text():
        return page.locator('[data-hero] .muted.small').inner_text()
    first = page.locator('[data-toggle]').first
    page.locator('.goal', has_text='Faire ma séance').locator('[data-toggle]').click()
    expect(page.locator('[data-progress-label]')).to_have_text('1/4 objectifs terminés — 25 %')
    expect(page.locator('[data-hero]')).to_contain_text('20 XP')
    ok('objectif coché : 1/4 — 25 %, +10 XP (+10 badge Premier pas)')
    page.locator('.goal', has_text='Faire ma séance').locator('[data-toggle]').click()
    expect(page.locator('[data-progress-label]')).to_have_text('0/4 objectifs terminés — 0 %')
    expect(page.locator('[data-hero]')).to_contain_text('10 XP')
    page.locator('.goal', has_text='Faire ma séance').locator('[data-toggle]').click()
    expect(page.locator('[data-hero]')).to_contain_text('20 XP')
    ok('cocher / décocher / recocher : jamais de double XP')

    for t in ['protéines', 'compléments', 'repas']:
        page.locator('.goal', has_text=t).locator('[data-toggle]').click()
        page.wait_for_timeout(350)
    expect(page.locator('[data-progress-label]')).to_have_text('4/4 objectifs terminés — 100 %')
    expect(page.locator('.toast', has_text='Bonus +25 XP')).to_be_visible()
    expect(page.locator('[data-hero]')).to_contain_text('95 XP')
    ok('journée complète : bonus +25 XP et badge Journée parfaite, total 95 XP')
    expect(page.locator('.mini-stat', has_text='journées 100 % réussies').locator('.ms-v')).to_have_text('1')
    ok('statistiques : 1 journée 100 % réussie')
    page.screenshot(path=f'{SHOTS}/03-accueil-objectifs-mobile.png', full_page=True)

    # modification
    page.locator('.goal', has_text='protéines').locator('[data-edit]').click()
    page.locator('dialog.modal input[name=title]').fill('Atteindre 120 g de protéines')
    page.locator('dialog.modal button[type=submit]').click()
    expect(page.locator('.goal-title', has_text='Atteindre 120 g de protéines')).to_be_visible()
    ok('objectif modifié')

    # suppression
    page.locator('.goal', has_text='compléments').locator('[data-del]').click()
    page.locator('dialog.modal button[type=submit]').click()
    expect(page.locator('.goal-title', has_text='compléments')).to_have_count(0)
    expect(page.locator('[data-progress-label]')).to_have_text('3/3 objectifs terminés — 100 %')
    ok('objectif supprimé (avec confirmation)')

    # ajout après journée complète → bonus annulé
    add_goal('Faire 10 000 pas')
    expect(page.locator('[data-progress-label]')).to_have_text('3/4 objectifs terminés — 75 %')
    page.locator('.goal', has_text='10 000 pas').locator('[data-toggle]').click()
    expect(page.locator('[data-progress-label]')).to_have_text('4/4 objectifs terminés — 100 %')
    ok('nouvel objectif : journée redevient incomplète puis complète')

    # réorganisation (sur les objectifs à faire)
    page.locator('.goal', has_text='10 000 pas').locator('[data-toggle]').click()
    page.locator('.goal', has_text='repas').locator('[data-toggle]').click()
    page.wait_for_timeout(300)
    page.click('[data-reorder]')
    todo = page.locator('.goal-list').first.locator('.goal-title')
    before = todo.all_inner_texts()
    page.locator('.goal-list').first.locator('[data-move][data-dir="1"]').first.click()
    page.wait_for_timeout(200)
    after = page.locator('.goal-list').first.locator('.goal-title').all_inner_texts()
    assert after == [before[1], before[0]] + before[2:], (before, after)
    page.click('[data-reorder]')
    ok('réorganisation des objectifs')

    # navigation dans les jours
    page.click('[data-day="-1"]')
    expect(page.locator('.day-label')).to_have_text('Hier')
    expect(page.get_by_text('Les validations a posteriori ne rapportent pas d’XP')).to_be_visible()
    page.click('[data-day="1"]'); page.click('[data-day="1"]')
    expect(page.locator('.day-label')).to_have_text('Demain')
    expect(page.locator('[data-toggle]').first).to_be_disabled()
    ok('historique (hier) et jours futurs (cases désactivées)')
    page.click('.day-label')
    expect(page.locator('.day-label')).to_have_text("Aujourd'hui")

    print('Eau')
    page.locator('[data-water] [data-ml="500"]').click()
    page.locator('[data-water] [data-ml="250"]').click()
    expect(page.locator('[data-water] .stat-value')).to_have_text('0,75 L')
    page.locator('[data-water] [data-rm]').first.click()
    expect(page.locator('[data-water] .stat-value')).to_have_text('0,25 L')
    page.locator('[data-water] [data-custom]').click()
    page.locator('dialog.modal input[name=ml]').fill('330')
    page.locator('dialog.modal button[type=submit]').click()
    expect(page.locator('[data-water] .stat-value')).to_have_text('0,58 L')
    ok('eau : raccourcis, suppression, quantité personnalisée')

    print('Persistance')
    page.reload()
    expect(page.locator('h1.page-title')).to_have_text('Accueil')
    expect(page.locator('.goal-title', has_text='Atteindre 120 g de protéines')).to_be_visible()
    expect(page.locator('[data-water] .stat-value')).to_have_text('0,58 L')
    ok('rechargement : session et données conservées')

    print('Onglets')
    for route, title in [('entrainement', 'Entraînement'), ('nutrition', 'Nutrition'), ('progression', 'Progression'), ('parametres', 'Paramètres'), ('accueil', 'Accueil')]:
        page.click(f'.nav [data-route="{route}"]')
        expect(page.locator('h1.page-title')).to_have_text(title)
        expect(page.locator(f'.nav [data-route="{route}"]')).to_have_attribute('aria-current', 'page')
    ok('5 onglets navigables, onglet actif identifiable')

    page.click('.nav [data-route="progression"]')
    expect(page.locator('.badge-tile:not(.locked)')).to_have_count(1)  # journée parfaite retirée : 2 objectifs décochés
    expect(page.locator('.xp-item.revoked').first).to_be_visible()
    ok('progression : badges obtenus et historique (récompenses annulées conservées)')
    page.screenshot(path=f'{SHOTS}/04-progression-mobile.png', full_page=True)

    print('Paramètres')
    page.click('.nav [data-route="parametres"]')
    page.fill('input[name=pseudo]', 'x')
    page.locator('input[name=pseudo]').blur()
    page.locator('input[name=pseudo]').dispatch_event('change')
    expect(page.locator('[data-save]')).to_contain_text('Pseudo')
    page.fill('input[name=pseudo]', 'pris')
    page.locator('input[name=pseudo]').dispatch_event('change')
    expect(page.locator('[data-save]')).to_contain_text('déjà utilisé')
    page.fill('input[name=pseudo]', 'lyne')
    page.locator('input[name=pseudo]').dispatch_event('change')
    expect(page.locator('[data-save]')).to_contain_text('Enregistré')
    page.fill('input[name=weight_kg]', '56')
    page.locator('input[name=weight_kg]').dispatch_event('change')
    expect(page.locator('[data-save]')).to_contain_text('Enregistré')
    page.fill('input[name=height_cm]', '400')
    page.locator('input[name=height_cm]').dispatch_event('change')
    expect(page.locator('[data-save]')).to_contain_text('entre 100 et 250')
    ok('profil : sauvegarde auto, validations et pseudo déjà pris')

    page.locator('[data-apply="dark-red"]').click()
    accent = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()")
    assert accent == '#ff2d3d', accent
    expect(page.locator('[data-theme-card="dark-red"] .badge-current')).to_be_visible()
    ok('thème Dark Red appliqué immédiatement à toute l’app')
    page.locator('[data-mode="light"]').click()
    assert page.evaluate("document.documentElement.dataset.scheme") == 'light'
    ok('mode clair')
    page.screenshot(path=f'{SHOTS}/05-parametres-dark-red-clair-mobile.png', full_page=True)
    page.locator('[data-apply="arctic-white"]').click()
    assert page.evaluate("document.documentElement.dataset.scheme") == 'light'
    page.wait_for_timeout(300)  # laisse la sauvegarde se terminer
    page.reload()
    expect(page.locator('h1.page-title')).to_have_text('Paramètres')
    assert page.evaluate("document.documentElement.dataset.theme") == 'arctic-white'
    ok('thème restauré après rechargement')
    page.click('.nav [data-route="accueil"]')
    page.screenshot(path=f'{SHOTS}/06-accueil-arctic-white-mobile.png', full_page=True)
    page.click('.nav [data-route="parametres"]')

    expect(page.locator('[data-share="share_records"]')).to_be_disabled()
    page.locator('[data-public]').check()
    expect(page.get_by_text('Rendre votre profil public ?')).to_be_visible()
    page.locator('dialog.modal [data-action="0"]').click()
    expect(page.locator('[data-public]')).not_to_be_checked()
    page.locator('[data-public]').check()
    page.locator('dialog.modal button[type=submit]').click()
    expect(page.locator('[data-public]')).to_be_checked()
    expect(page.locator('[data-share="share_records"]')).to_be_enabled()
    expect(page.locator('[data-share="share_photos"]')).not_to_be_checked()
    ok('profil public seulement après confirmation ; photos restent privées')

    page.locator('[data-delete]').click()
    page.locator('dialog.modal input[name=confirm]').fill('non')
    page.locator('dialog.modal button[type=submit]').click()
    expect(page.locator('dialog.modal input[name=confirm].invalid')).to_be_visible()
    page.locator('dialog.modal [data-close]').click()
    ok('suppression du compte protégée par saisie « SUPPRIMER »')

    page.locator('[data-apply="cyber-neon"]').click()

    print('Ordinateur')
    desk = browser.new_context(viewport={'width': 1440, 'height': 960}, timezone_id='Europe/Paris', locale='fr-FR')
    setup(desk)
    d = desk.new_page()
    d.on('pageerror', lambda e: errors.append(str(e)))
    d.goto(URL)
    # la session factice est stockée par onglet : reconnexion
    d.fill('input[name=email]', 'lyne@test.fr'); d.fill('input[name=password]', 'motdepasse1'); d.click('button[type=submit]')
    expect(d.locator('h1.page-title')).to_have_text('Accueil')
    nav_box = d.locator('.nav').bounding_box()
    assert nav_box['x'] == 0 and nav_box['height'] > 900 and nav_box['width'] < 300, nav_box
    ok('ordinateur : barre latérale à gauche')
    d.locator('[data-add]').click()
    d.locator('dialog.modal input[name=title]').fill('Faire mes étirements')
    d.locator('dialog.modal input[name=due_time]').fill('21:30')
    d.locator('dialog.modal button[type=submit]').click()
    d.locator('dialog.modal').wait_for(state='detached')
    d.locator('[data-add]').click()
    d.locator('dialog.modal input[name=title]').fill('Me coucher avant 23 h')
    d.locator('dialog.modal button[type=submit]').click()
    d.locator('dialog.modal').wait_for(state='detached')
    d.locator('[data-toggle]').first.click()
    d.wait_for_timeout(500)
    d.locator('[data-water] [data-ml="1000"]').click()
    d.wait_for_timeout(400)
    d.screenshot(path=f'{SHOTS}/07-accueil-ordinateur.png', full_page=True)
    d.click('.nav [data-route="parametres"]')
    d.locator('[data-apply="gold-elite"]').click()
    d.wait_for_timeout(300)
    d.screenshot(path=f'{SHOTS}/08-themes-ordinateur.png', full_page=True)
    d.click('.nav [data-route="accueil"]')
    d.wait_for_timeout(300)
    d.screenshot(path=f'{SHOTS}/09-accueil-gold-elite-ordinateur.png', full_page=True)
    for tid in ['ocean-blue', 'emerald-green', 'purple-night', 'sunset-orange', 'graphite', 'midnight-black']:
        d.evaluate(f"import('./js/theme/theme-manager.js').then(m => m.applyTheme('{tid}'))")
        d.wait_for_timeout(150)
        d.screenshot(path=f'{SHOTS}/10-theme-{tid}.png', clip={'x': 0, 'y': 0, 'width': 1440, 'height': 700})
    ok('captures de thèmes')

    print('Déconnexion')
    d.click('.nav [data-route="parametres"]')
    d.locator('[data-logout]').click()
    expect(d.get_by_text('Connexion', exact=True)).to_be_visible()
    ok('déconnexion')

    real_errors = [e for e in errors if 'fonts.g' not in e and 'ERR_FAILED' not in e]
    assert not real_errors, real_errors
    ok('aucune erreur JavaScript')
    browser.close()

srv.shutdown()
print(f'\nTOUS LES TESTS NAVIGATEUR SONT PASSÉS ({len(passed)} vérifications)')
