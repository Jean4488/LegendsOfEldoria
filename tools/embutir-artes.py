"""Atualiza o pacote de WebP do HTML a partir das pinturas originais."""

import base64
import json
import re
from pathlib import Path

cutscene = Path(__file__).resolve().parents[1] / "cutscene"
page = cutscene / "index.html"
html = page.read_text(encoding="utf-8")
marker = '<script type="application/json" id="artes-locais">'
start = html.index(marker) + len(marker)
end = html.index("</script>", start)
paths = [
    cutscene / name
    for name in sorted(
        set(
            re.findall(
                r"'((?:art/)[^']+\.webp)'", (cutscene / "timeline.js").read_text()
            )
        )
    )
]
images = {
    path.relative_to(cutscene).as_posix(): base64.b64encode(path.read_bytes()).decode(
        "ascii"
    )
    for path in paths
}
page.write_text(
    html[:start] + json.dumps(images, separators=(",", ":")) + html[end:],
    encoding="utf-8",
)
