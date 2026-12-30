"""Reuse the phone catalogue in a disposable TV web app."""
from pathlib import Path
root = Path(__file__).resolve().parents[1]
phone = root / "remote-ui"
tv = root / "apps/dark-cinema"
html = (phone / "index.html").read_text("utf8")
js = (phone / "app.js").read_text("utf8")
css = (phone / "style.css").read_text("utf8")
section = html[html.index('<section id="tabCinema"'):html.index('<section id="tabUsb"')]
section = section.replace('<button id="cinOpenTv">Каталог на ТВ ↗</button>', '<small>DARK CINEMA　 /　 03</small>')
(tv / "index.html").write_text('<!doctype html><html lang="uk"><meta charset="utf-8"><link rel="stylesheet" href="catalog.css"><link rel="stylesheet" href="tv.css"><body>'+section+'<script src="catalog.js"></script><script src="tv.js"></script></body></html>',"utf8")
(tv / "catalog.js").write_text("const el=id=>document.getElementById(id);\n"+js[js.index("const cinema ="):js.index("// Bottom Tabs")],"utf8")
(tv / "catalog.css").write_text(css[css.index("#tabCinema {"):],"utf8")
