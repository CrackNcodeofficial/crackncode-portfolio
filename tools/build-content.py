import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else root / "server" / "seed.json"
data = json.loads(src.read_text(encoding="utf-8"))
out = {"company": data.get("company", {})}
for col in ["industries", "milestones", "products", "projects", "team", "testimonials"]:
    items = []
    for d in data.get(col, []):
        if d.get("visible", True) is False:
            continue
        d = {k: v for k, v in d.items() if k not in ("position", "updatedAt")}
        items.append(d)
    out[col] = items
(root / "dist" / "content.js").write_text("window.ccContent=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
print("wrote dist/content.js", sum(len(v) for k, v in out.items() if isinstance(v, list)), "items")
