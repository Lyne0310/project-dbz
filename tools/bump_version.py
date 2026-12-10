"""Ajoute ?v=VERSION à tous les imports locaux (.js, .css) pour que les téléphones
récupèrent bien la dernière version (GitHub Pages met les fichiers en cache 10 min).
Usage : python3 tools/bump_version.py 312"""
import re, sys, pathlib
v = sys.argv[1]
root = pathlib.Path(__file__).resolve().parent.parent
pat = re.compile(r"""((?:from|import)\s*\(?\s*['"])(\.{1,2}/[^'"?]+\.js)(?:\?v=[\w.-]+)?(['"])""")
for f in list((root / 'js').rglob('*.js')):
    s = f.read_text(); n = pat.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}", s)
    if n != s: f.write_text(n)
idx = root / 'index.html'
s = idx.read_text()
s = re.sub(r'(href="css/app\.css)(\?v=[\w.-]+)?"', rf'\1?v={v}"', s)
s = re.sub(r'(src="js/main\.js)(\?v=[\w.-]+)?"', rf'\1?v={v}"', s)
idx.write_text(s)
print('version', v)
