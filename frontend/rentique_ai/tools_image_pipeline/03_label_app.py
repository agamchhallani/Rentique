"""STEP 3 - Label your images in a simple web page that runs ONLY on your PC.

Starts a tiny local server (127.0.0.1, not reachable from the internet), opens your
browser, and lets you click images and assign a Rentique category.
  * Your labels are saved instantly to workspace\\labels.csv
  * manifest.csv is updated with label_status / confirmed_category
  * Exact duplicates share one label automatically
  * You can stop (Ctrl+C) and resume any time; labels are kept
Originals are only read (to show a large preview when you double-click).
"""
import argparse
import json
import mimetypes
import secrets
import threading
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

import common

PAGE = r"""<!doctype html><html><head><meta charset="utf-8"><title>Rentique labelling</title>
<style>
*{box-sizing:border-box}
body{font-family:Segoe UI,Arial,sans-serif;margin:0;display:flex;height:100vh;background:#f4f5f7;color:#1c1e21}
#side{width:285px;background:#fff;border-right:1px solid #ddd;padding:12px;overflow:auto}
#main{flex:1;overflow:auto;padding:12px}
h3{margin:4px 0 8px}
.catbtn{display:flex;justify-content:space-between;width:100%;margin:3px 0;padding:7px 9px;border:1px solid #bbb;background:#fafafa;border-radius:6px;cursor:pointer;font-size:13px;text-align:left}
.catbtn:hover{background:#e8f0fe;border-color:#4a7bd0}
.catbtn.nr{background:#fff4e5;border-color:#e0a050}
.catbtn span{color:#777}
#bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
button,select,input{font-size:13px;padding:5px 8px}
#grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.card{background:#fff;border:3px solid transparent;border-radius:8px;padding:6px;cursor:pointer;user-select:none}
.card.sel{border-color:#1a73e8;background:#e8f0fe}
.card img{width:100%;height:150px;object-fit:contain;background:#eee;border-radius:4px}
.cap{font-size:11px;color:#444;margin-top:4px;word-break:break-all}
.lab{font-size:12px;font-weight:600;color:#0a7a2f;min-height:16px}
.badge{background:#fff0d6;color:#8a5200;border-radius:4px;padding:0 4px;margin-left:3px}
#msg{color:#555;font-size:13px}
</style></head><body>
<div id="side"><h3>1. Click image(s)</h3><div id="msg">then 2. click a category below.</div>
<h3 style="margin-top:14px">2. Assign category</h3><div id="cats"></div>
<button style="margin-top:10px;width:100%" onclick="apply('')">Clear label of selected</button></div>
<div id="main"><div id="bar">
<select id="flt" onchange="filter=this.value;page=0;sel.clear();render()">
<option value="unlabelled">Show: Unlabelled</option><option value="labelled">Show: Labelled</option>
<option value="review">Show: Needs Review</option><option value="all">Show: All</option></select>
<input id="q" placeholder="search ID" oninput="q=this.value.toLowerCase();page=0;render()">
<button onclick="selPage()">Select all on page</button><button onclick="sel.clear();render()">Clear selection</button>
<button onclick="go(-1)">&larr; Prev</button><span id="pg"></span><button onclick="go(1)">Next &rarr;</button>
<span id="prog"></span></div><div id="grid"></div></div>
<script>
const TOKEN="__TOKEN__", PER=48;
let S=null, filter="unlabelled", page=0, sel=new Set(), q="";
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function load(){S=await (await fetch("/api/state")).json();render();}
function vis(){return S.items.filter(i=>(filter==="all"||(filter==="unlabelled"&&!i.label)||(filter==="labelled"&&i.label)||(filter==="review"&&i.label==="Needs Review"))&&(!q||i.id.toLowerCase().includes(q)));}
function render(){
 const v=vis(), pages=Math.max(1,Math.ceil(v.length/PER)); if(page>=pages)page=pages-1;
 const cur=v.slice(page*PER,page*PER+PER);
 document.getElementById("grid").innerHTML=cur.map(i=>`<div class="card ${sel.has(i.id)?"sel":""}" data-id="${esc(i.id)}"><img loading="lazy" src="/thumb/${esc(i.id)}"><div class="cap">${esc(i.id)}${i.n>1?`<span class="badge">x${i.n} copies</span>`:""}${i.near?`<span class="badge">look-alikes</span>`:""}</div><div class="lab">${esc(i.label||"")}</div></div>`).join("");
 document.getElementById("pg").textContent=`Page ${page+1}/${pages} (${v.length} images)`;
 const done=S.items.filter(i=>i.label).length;
 document.getElementById("prog").textContent=`Labelled ${done}/${S.items.length} unique images`;
 const counts={};S.items.forEach(i=>{if(i.label)counts[i.label]=(counts[i.label]||0)+1;});
 document.getElementById("cats").innerHTML=S.categories.map(c=>`<button class="catbtn ${c==="Needs Review"?"nr":""}" data-cat="${esc(c)}">${esc(c)}<span>${counts[c]||0}</span></button>`).join("");
 document.getElementById("msg").textContent=sel.size?`${sel.size} selected. Now click a category.`:"then 2. click a category below.";
}
function go(d){page=Math.max(0,page+d);render();window.scrollTo(0,0);document.getElementById("main").scrollTop=0;}
function selPage(){vis().slice(page*PER,page*PER+PER).forEach(i=>sel.add(i.id));render();}
document.getElementById("grid").addEventListener("click",e=>{const c=e.target.closest(".card");if(!c)return;const id=c.dataset.id;sel.has(id)?sel.delete(id):sel.add(id);render();});
document.getElementById("grid").addEventListener("dblclick",e=>{const c=e.target.closest(".card");if(c)window.open("/image/"+encodeURIComponent(c.dataset.id),"_blank");});
document.getElementById("cats").addEventListener("click",e=>{const b=e.target.closest(".catbtn");if(b)apply(b.dataset.cat);});
async function apply(cat){
 if(!sel.size){alert("Click one or more images first.");return;}
 const r=await fetch("/api/label",{method:"POST",headers:{"Content-Type":"application/json","X-Token":TOKEN},body:JSON.stringify({ids:[...sel],category:cat})});
 const d=await r.json(); if(!r.ok){alert(d.error||"Save failed");return;}
 if(d.warning)alert(d.warning);
 S.items.forEach(i=>{if(sel.has(i.id))i.label=cat;}); sel.clear(); render();
}
load();
</script></body></html>"""

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    common.add_common_args(ap)
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()

    paths = common.Paths(args.workspace)
    images_dir = common.load_images_dir(paths)
    manifest = common.require_manifest(paths)
    if not paths.thumbs.exists() or not any(paths.thumbs.iterdir()):
        raise SystemExit("ERROR: no thumbnails yet. Run 02_make_contact_sheets.py first.")

    by_id = {r["image_id"]: r for r in manifest}
    groups = {}
    for r in manifest:
        if r["scan_status"] == "ok" and r["duplicate_group"]:
            groups.setdefault(r["duplicate_group"], []).append(r["image_id"])
    seen, items = set(), []
    for r in manifest:
        if r["scan_status"] != "ok":
            continue
        g = r["duplicate_group"]
        if g:
            if g in seen:
                continue
            seen.add(g)
        items.append({"id": r["image_id"], "n": len(groups.get(g, [1])) if g else 1,
                      "near": bool(r["near_duplicate_group"])})

    labels = {}
    for row in common.read_csv(paths.labels):
        if row.get("confirmed_category"):
            labels[row["image_id"]] = (row["confirmed_category"], row.get("labelled_at", ""))
    lock = threading.Lock()
    token = secrets.token_hex(16)
    page_html = PAGE.replace("__TOKEN__", token).encode("utf-8")

    def save():
        rows = [{"image_id": i, "original_filename": by_id[i]["original_filename"],
                 "relative_image_path": by_id[i]["relative_image_path"],
                 "confirmed_category": c, "labelled_at": t}
                for i, (c, t) in sorted(labels.items()) if i in by_id]
        common.write_csv(paths.labels, common.LABEL_FIELDS, rows)
        try:
            common.sync_manifest_labels(paths)
            return ""
        except PermissionError:
            return ("labels.csv was saved, but manifest.csv could not be updated because another "
                    "program (probably Excel) has it open. Close it; it syncs on your next save.")

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, body, ctype="application/json"):
            if isinstance(body, (dict, list)):
                body = json.dumps(body).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            p = urlparse(self.path).path
            if p == "/":
                return self._send(200, page_html, "text/html; charset=utf-8")
            if p == "/api/state":
                with lock:
                    out = [dict(it, label=labels.get(it["id"], ("", ""))[0]) for it in items]
                return self._send(200, {"categories": common.CATEGORIES, "items": out})
            if p.startswith("/thumb/"):
                iid = unquote(p[7:])
                f = (paths.thumbs / f"{iid}.jpg").resolve()
                if iid in by_id and f.is_relative_to(paths.thumbs.resolve()) and f.exists():
                    try:
                        return self._send(200, f.read_bytes(), "image/jpeg")
                    except OSError:
                        return self._send(500, {"error": "unreadable thumbnail"})
            if p.startswith("/image/"):
                iid = unquote(p[7:])
                if iid in by_id:
                    f = (images_dir / by_id[iid]["relative_image_path"]).resolve()
                    if f.is_relative_to(images_dir.resolve()) and f.exists():
                        ctype = mimetypes.guess_type(str(f))[0] or "application/octet-stream"
                        try:
                            return self._send(200, f.read_bytes(), ctype)
                        except OSError:
                            return self._send(500, {"error": "unreadable image"})
            self._send(404, {"error": "not found"})

        def do_POST(self):
            if urlparse(self.path).path != "/api/label" or self.headers.get("X-Token") != token:
                return self._send(403, {"error": "forbidden"})
            try:
                clen = int(self.headers.get("Content-Length", 0))
                if clen <= 0 or clen > 5_000_000:
                    return self._send(400, {"error": "invalid content length"})
                data = json.loads(self.rfile.read(clen))
                ids, cat = data["ids"], data["category"]
            except Exception:  # noqa: BLE001
                return self._send(400, {"error": "bad request"})
            if not isinstance(ids, list) or not isinstance(cat, str):
                return self._send(400, {"error": "bad request"})
            if cat and cat not in common.CATEGORIES:
                return self._send(400, {"error": "unknown category"})
            now = datetime.now().isoformat(timespec="seconds")
            with lock:
                for iid in ids:
                    if iid not in by_id:
                        continue
                    g = by_id[iid]["duplicate_group"]
                    members = groups.get(g, [iid]) if g else [iid]
                    for m in members:
                        if cat:
                            labels[m] = (cat, now)
                        else:
                            labels.pop(m, None)
                warning = save()
            self._send(200, {"ok": True, "warning": warning})

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    url = f"http://127.0.0.1:{args.port}/"
    print(f"Labelling tool running at {url}")
    print("Leave this window open while you label. Press Ctrl+C to stop (labels are already saved).")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped. Labels are in", paths.labels)
    finally:
        server.server_close()

if __name__ == "__main__":
    main()
