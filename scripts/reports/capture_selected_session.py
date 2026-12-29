import os
import subprocess
from PIL import Image

edge_exe = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

def capture_session():
    # Read app.js and index.html
    with open("prototype/app.js", "r", encoding="utf-8") as f:
        app_js = f.read()

    with open("prototype/index.html", "r", encoding="utf-8") as f:
        html = f.read()

    # In app_js, change default activeSessionId to 'sess-901'
    # so that on initial load renderSessionView renders sess-901 immediately!
    app_js_mod = app_js.replace("activeSessionId: null,", "activeSessionId: 'sess-901',")

    # In html, set tab-session as active and reference temp_app.js
    html_mod = html.replace('data-tab="tab-feed" class="nav-tab active"', 'data-tab="tab-feed" class="nav-tab"')
    html_mod = html_mod.replace('data-tab="tab-session" class="nav-tab"', 'data-tab="tab-session" class="nav-tab active"')
    html_mod = html_mod.replace('id="tab-feed" class="view-panel active"', 'id="tab-feed" class="view-panel"')
    html_mod = html_mod.replace('id="tab-session" class="view-panel"', 'id="tab-session" class="view-panel active"')
    html_mod = html_mod.replace('<script src="app.js"></script>', '<script src="temp_app.js"></script>')

    temp_app = os.path.abspath("prototype/temp_app.js")
    temp_html = os.path.abspath("prototype/temp_session_view.html")

    with open(temp_app, "w", encoding="utf-8") as f:
        f.write(app_js_mod)

    with open(temp_html, "w", encoding="utf-8") as f:
        f.write(html_mod)

    out_png = os.path.abspath("diagrams/exports/fig_prototype_session.png")
    url = "file:///" + temp_html.replace("\\", "/")

    cmd = [
        edge_exe,
        "--headless=new",
        "--disable-gpu",
        "--window-size=1280,1150",
        f"--screenshot={out_png}",
        url
    ]
    subprocess.run(cmd, check=True)
    print("fig_prototype_session.png successfully generated with activeSessionId='sess-901':", out_png)

    # Clean up temp files
    if os.path.exists(temp_app):
        os.remove(temp_app)
    if os.path.exists(temp_html):
        os.remove(temp_html)

if __name__ == "__main__":
    capture_session()
