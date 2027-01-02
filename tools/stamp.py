"""Run this before each commit that changes a script or style.css:

    python tools/stamp.py

It gives every file in js/ and style.css a short code made from its content, and
writes those codes into index.html (js/board.js?v=1a2b3c4d). A changed file gets a
new address, so a browser can't use an old copy of it. Only index.html is changed.
"""

import base64
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def text_of(path):
    return path.read_bytes().replace(b"\r\n", b"\n")  # the same code on Windows and GitHub


def stamped(name):
    return f"{name}?v={hashlib.sha256(text_of(ROOT / name)).hexdigest()[:8]}"


def replace_once(before, old, after, new, page):
    pattern = f"({before}){old}({after})"
    page, count = re.subn(pattern, lambda match: match[1] + new + match[2], page, flags=re.S)
    if count != 1:
        raise SystemExit(f"index.html: expected one match for {pattern}, found {count}. Nothing was changed.")
    return page


page = text_of(ROOT / "index.html").decode("utf-8")
names = sorted(f"js/{path.name}" for path in (ROOT / "js").glob("*.js"))
imports = {f"./{name}": f"./{stamped(name)}" for name in names if name != "js/theme-start.js"}
import_map = "\n" + json.dumps({"imports": imports}, indent=2) + "\n"
# The page's security policy allows this one inline block by its exact content.
allowed = base64.b64encode(hashlib.sha256(import_map.encode()).digest()).decode()

page = replace_once('<script type="importmap">', ".*?", "</script>", import_map, page)
page = replace_once("script-src 'self'", "[^;]*", ";", f" 'sha256-{allowed}'", page)
page = replace_once('href="', r'style\.css[^"]*', '"', stamped("style.css"), page)
page = replace_once('src="', r'js/theme-start\.js[^"]*', '"', stamped("js/theme-start.js"), page)
page = replace_once('src="', r'js/app\.js[^"]*', '"', stamped("js/app.js"), page)
(ROOT / "index.html").write_bytes(page.encode("utf-8"))
print(f"index.html now names the current version of {len(names) + 1} files.")
