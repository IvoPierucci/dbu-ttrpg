"""The combat simulator's server: Foundry's own client, from the copy installed on this computer, with this checkout's system in it.

    python tools/simulator/server.py [port]        (8791 unless given)

Nothing of Foundry's is copied or changed, no world is opened and none is written to: the page keeps everything in memory (socket.js), and the only
file written is a fight's log, in logs/. Answers this computer alone (127.0.0.1). See README.md.
"""
import http.server
import json
import mimetypes
import os
import re
import sys
import urllib.parse
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
PLACES = [r"C:\Program Files\Foundry Virtual Tabletop\resources\app",
          "/Applications/Foundry Virtual Tabletop.app/Contents/Resources/app", "/opt/foundryvtt/resources/app"]
APP = next((place for place in [os.environ.get("FOUNDRY_APP"), *PLACES] if place and os.path.isfile(os.path.join(place, "package.json"))), None)
GM = "gmgmgmgmgmgmgmgm"

for kind, ends in {"text/javascript": (".mjs", ".js"), "text/plain": (".dbu", ".txt"), "text/html": (".hbs", ".html")}.items():
    for end in ends:
        mimetypes.add_type(kind, end)

# What Foundry serves out of its node_modules rather than its public folder.
LIBRARIES = {
    "jquery.min.js": "jquery/dist/jquery.min.js", "handlebars.min.js": "handlebars/dist/handlebars.min.js",
    "handlebars-intl.min.js": "handlebars-intl/dist/handlebars-intl.min.js", "pixi.min.js": "pixi.js/dist/pixi.min.js",
    "particle-emitter.min.js": "@pixi/particle-emitter/dist/particle-emitter.min.js",
    "pixi-graphics-smooth.js": "@pixi/graphics-smooth/dist/pixi-graphics-smooth.js", "basis.min.js": "@pixi/basis/dist/basis.min.js",
    "showdown.js": "showdown/dist/showdown.js", "spark-md5.min.js": "spark-md5/spark-md5.min.js",
}

# Every document type a world has: without them the client does not build its data models.
BASE_TYPES = ["ActiveEffect", "Adventure", "ChatMessage", "Combat", "Combatant", "CombatantGroup", "FogExploration", "JournalEntry", "Level", "Playlist",
              "RegionBehavior", "RollTable", "Scene", "Setting", "TableResult", "User", "Card", "Token", "ActorDelta", "JournalEntryCategory",
              "PlaylistSound", "Region", "AmbientSound", "Tile", "Drawing", "Note", "AmbientLight", "Wall"]


def read_json(path):
    with open(path, encoding="utf-8-sig") as file:
        return json.load(file)


def identity(name):
    """A 16-letter id, the same for the same name each time."""
    return f"{zlib.crc32(name.encode()):08x}{zlib.crc32(name[::-1].encode()):08x}"


def characters(stats):
    """Those in characters/, as Settings' Export wrote them, and two blank ones (Red, Blue)."""
    found = [{"name": name, "type": "character", "system": {}, "items": []} for name in ("Red", "Blue")]
    folder = os.path.join(HERE, "characters")
    for name in sorted(os.listdir(folder)):
        if not name.endswith(".json"):
            continue
        try:
            data = read_json(os.path.join(folder, name))
        except ValueError:
            data = None
        if isinstance(data, dict) and data.get("name") and data.get("type") and isinstance(data.get("system"), dict):
            found.append(data)
        else:
            print(f"characters/{name} holds no character: left out.")
    for data in found:
        data.update(_id=identity(data["name"]), folder=None, ownership={"default": 0, GM: 3})
        data["_stats"] = {**data.get("_stats", {}), **stats}
        # The pictures are in the world they came from: a plain one in their place.
        data["img"] = "icons/svg/mystery-man.svg"
        data.setdefault("prototypeToken", {}).setdefault("texture", {})["src"] = "icons/svg/mystery-man.svg"
        data.setdefault("effects", [])
    return found


def world():
    release = {"time": 1, **read_json(os.path.join(APP, "package.json"))["release"]}
    system = read_json(os.path.join(REPO, "system.json"))
    core = f"{release['generation']}.{release['build']}"
    stats = {"coreVersion": core, "systemId": system["id"], "systemVersion": system["version"]}
    types = system["documentTypes"]
    model = {name: {"base": {}} for name in BASE_TYPES}
    model.update(Folder={}, Cards={"deck": {}, "hand": {}, "pile": {}}, Macro={"chat": {}, "script": {}},
                 JournalEntryPage={"text": {}, "image": {}, "pdf": {}, "video": {}},
                 Actor={"base": {}, **{name: {} for name in types["Actor"]}}, Item={"base": {}, **{name: {} for name in types["Item"]}})
    # No map drawn, and what the system does once a world - as an old one is opened - done already.
    settings = {"core.noCanvas": True, "dbu-ttrpg.charactersLinked": True, "dbu-ttrpg.raceTraitsReset": True,
                "dbu-ttrpg.contentRefreshedFor": system["version"]}
    empty = ("folders", "items", "scenes", "combats", "journal", "macros", "playlists", "tables", "cards", "messages")
    return {
        "userId": GM, "release": release, "demoMode": False, "paused": False, "isAdmin": False, "idleLogout": 0,
        "world": {"id": "sim", "title": "Simulator", "system": system["id"], "coreVersion": core, "systemVersion": system["version"], "version": "1.0.0",
                  "compatibility": {"minimum": str(release["generation"])}, "path": "worlds/sim", "esmodules": [], "scripts": [], "styles": [],
                  "languages": [], "packs": [], "availability": 0},
        "system": {**system, "packs": [], "path": f"systems/{system['id']}", "availability": 0, "locked": False, "exclusive": False, "owned": False,
                   "tags": [], "hasStorage": False},
        "modules": [], "packs": [], "model": model, "addresses": {"local": "", "remote": ""}, "files": {"storages": ["data"], "s3": None},
        "options": {"language": "en.core", "port": 30000, "routePrefix": None, "updateChannel": "stable", "debug": False},
        "activeUsers": [GM], "coreUpdate": {}, "systemUpdate": {}, "packageWarnings": {},
        "users": [{"_id": GM, "name": "Table", "role": 4, "character": None, "color": "#cc2829", "pronouns": "", "hotbar": {}, "permissions": {},
                   "flags": {}, "_stats": stats}],
        "actors": characters(stats),
        "settings": [{"_id": f"s{at:015d}", "key": key, "value": json.dumps(value), "user": None, "_stats": stats}
                     for at, (key, value) in enumerate(settings.items())],
        **{name: [] for name in empty},
    }


def within(folder, path):
    """The file of that folder, or None where the path leaves it."""
    full = os.path.realpath(os.path.join(folder, path))
    return full if full.startswith(os.path.realpath(folder) + os.sep) else None


def file_of(url):
    path = urllib.parse.unquote(url.split("?")[0]).lstrip("/")
    if path == "game":
        return os.path.join(HERE, "page.html")
    if path.startswith("sim/"):
        return within(HERE, path[len("sim/"):])
    if path.startswith("systems/dbu-ttrpg/"):
        return within(REPO, path[len("systems/dbu-ttrpg/"):])
    if path.startswith("templates/"):
        return within(APP, path)
    library = LIBRARIES.get(path[len("scripts/"):]) if path.startswith("scripts/") else None
    found = within(os.path.join(APP, "public"), path)
    if library and not (found and os.path.isfile(found)):
        return within(os.path.join(APP, "node_modules"), library)
    return found


class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def send(self, status, body=b"", kind="text/plain"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        # Foundry's client reads which page it is from the address.
        if self.path.split("?")[0] == "/":
            self.send_response(302)
            self.send_header("Location", "/game" + self.path[1:])
            self.send_header("Content-Length", "0")
            return self.end_headers()
        if self.path.split("?")[0] == "/sim/world.json":
            return self.send(200, json.dumps(world()).encode(), "application/json")
        path = file_of(self.path)
        if not path or not os.path.isfile(path):
            return self.send(404)
        with open(path, "rb") as file:
            self.send(200, file.read(), mimetypes.guess_type(path)[0] or "application/octet-stream")

    do_HEAD = do_GET

    def do_POST(self):
        """A fight's log, into logs/ and nowhere else."""
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        name = re.fullmatch(r"/log/([\w-]+)", self.path)
        # From this page alone, not from another site open in the same browser.
        if not name or (self.headers.get("Origin") != f"http://{self.headers.get('Host')}"):
            return self.send(404)
        with open(os.path.join(HERE, "logs", f"{name[1]}.txt"), "wb") as file:
            file.write(body)
        self.send(200)

    def log_message(self, *said):
        pass


class Server(http.server.ThreadingHTTPServer):
    # Several pages at once ask for hundreds of files each.
    request_queue_size = 256
    daemon_threads = True


if __name__ == "__main__":
    if not APP:
        sys.exit("Foundry VTT not found. Set FOUNDRY_APP to its resources/app folder.")
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
    print(f"http://localhost:{port}/game?fight=example", flush=True)
    Server(("127.0.0.1", port), Handler).serve_forever()
