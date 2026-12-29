import os
import subprocess
from PIL import Image, ImageChops

def crop_image(img_path, padding=25):
    im = Image.open(img_path)
    if im.mode != 'RGB':
        im = im.convert('RGB')
    bg = Image.new('RGB', im.size, (255, 255, 255))
    diff = ImageChops.difference(im, bg)
    bbox = diff.getbbox()
    if bbox:
        left = max(0, bbox[0] - padding)
        top = max(0, bbox[1] - padding)
        right = min(im.size[0], bbox[2] + padding)
        bottom = min(im.size[1], bbox[3] + padding)
        cropped = im.crop((left, top, right, bottom))
        cropped.save(img_path)
        print(f"Cropped {img_path} to {cropped.size}")
    else:
        print(f"No bbox found for {img_path}")

edge_exe = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

def render_svg(svg_rel, png_rel, width=1920, height=1280):
    svg_abs = os.path.abspath(svg_rel)
    png_abs = os.path.abspath(png_rel)
    url = "file:///" + svg_abs.replace("\\", "/")
    cmd = [
        edge_exe,
        "--headless=new",
        "--disable-gpu",
        f"--window-size={width},{height}",
        f"--screenshot={png_abs}",
        url
    ]
    subprocess.run(cmd, check=True)
    crop_image(png_abs)

def render_prototype_views():
    # 1. Feed screenshot
    html_feed = os.path.abspath("prototype/index.html")
    out_feed = os.path.abspath("diagrams/exports/fig_prototype_feed.png")
    url_feed = "file:///" + html_feed.replace("\\", "/")
    cmd_feed = [
        edge_exe,
        "--headless=new",
        "--disable-gpu",
        "--window-size=1280,1000",
        f"--screenshot={out_feed}",
        url_feed
    ]
    subprocess.run(cmd_feed, check=True)
    print("Feed screenshot saved:", out_feed)

    # 2. Session screenshot: create a wrapper HTML that auto-switches to tab-session
    wrapper_path = os.path.abspath("prototype/session_capture.html")
    with open("prototype/index.html", "r", encoding="utf-8") as f:
        html_src = f.read()

    # Modify active tab to tab-session directly in HTML
    mod_html = html_src.replace('data-tab="tab-feed" class="nav-tab active"', 'data-tab="tab-feed" class="nav-tab"')
    mod_html = mod_html.replace('data-tab="tab-session" class="nav-tab"', 'data-tab="tab-session" class="nav-tab active"')
    mod_html = mod_html.replace('id="tab-feed" class="view-panel active"', 'id="tab-feed" class="view-panel"')
    mod_html = mod_html.replace('id="tab-session" class="view-panel"', 'id="tab-session" class="view-panel active"')

    with open(wrapper_path, "w", encoding="utf-8") as f:
        f.write(mod_html)

    out_sess = os.path.abspath("diagrams/exports/fig_prototype_session.png")
    url_sess = "file:///" + wrapper_path.replace("\\", "/")
    cmd_sess = [
        edge_exe,
        "--headless=new",
        "--disable-gpu",
        "--window-size=1280,1100",
        f"--screenshot={out_sess}",
        url_sess
    ]
    subprocess.run(cmd_sess, check=True)
    print("Session screenshot saved:", out_sess)

    if os.path.exists(wrapper_path):
        os.remove(wrapper_path)

if __name__ == "__main__":
    os.makedirs("diagrams/exports", exist_ok=True)
    print("Rendering SVG diagrams...")
    render_svg("diagrams/exports/system-context.svg", "diagrams/exports/fig_system_context.png", 1800, 1100)
    render_svg("diagrams/exports/use-case.svg", "diagrams/exports/fig_use_case.png", 2000, 1600)
    render_svg("diagrams/exports/component.svg", "diagrams/exports/fig_component.png", 2000, 1500)
    print("Rendering prototype screenshots...")
    render_prototype_views()
    print("All figures ready.")
