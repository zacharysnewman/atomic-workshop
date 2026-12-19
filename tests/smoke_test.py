"""Play the core loop in a phone-sized browser."""
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = (Path(__file__).resolve().parent.parent / "index.html").as_uri()

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 390, "height": 780})
    page.route("https://**/*", lambda route: route.abort())  # fonts are not needed
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(APP)

    def press(id, times=1):
        for _ in range(times):
            page.click(f"#{id}")

    def expect(id, text):
        got = page.text_content(f"#{id}")
        assert text in got, f"expected {text!r} in {got!r}"

    def atoms():
        return [a.get_attribute("id") for a in page.query_selector_all("#sm .atom")]

    def centre(id):
        b = page.locator(f"#{id} > g > circle").last.bounding_box()
        return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2

    def join(a, b):
        for id in (a, b):
            page.mouse.click(*centre(id))
        page.wait_for_timeout(600)

    def drag(a, b):
        (x, y), (u, v) = centre(a), centre(b)
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(u + (x - u) * 0.35, v + (y - v) * 0.35, steps=8)
        page.mouse.up()
        page.wait_for_timeout(600)

    def place(*symbols):
        if atoms():
            press("clear")
        for s in symbols:
            press(f"get-{s}")
        page.wait_for_timeout(800)
        return atoms()

    # Atom Builder
    expect("msgA", "Add electrons to make it neutral")
    press("more-e")
    press("collect")
    press("more-p", 7)
    expect("msgA", "wobbling")
    press("more-n", 8)
    press("more-e", 7)
    expect("msgA", "oxygen-16, stable and neutral")
    press("collect")

    # Molecule Builder
    o, h1, h2 = place("O", "H", "H")
    drag(h1, o)
    expect("msgM", "not finished")
    drag(h2, o)
    expect("win", "Water")
    press("get-H")
    page.wait_for_timeout(600)
    join(atoms()[-1], o)
    expect("msgM", "already used")

    a, b = place("H", "H")
    join(a, b)
    expect("win", "Hydrogen gas")
    press("undo")
    assert page.locator("#sm .bond").count() == 0

    a, b = place("O", "O")
    join(a, b)
    expect("msgM", "tap the bond to double it")
    (x, y), (u, v) = centre(a), centre(b)
    page.mouse.click((x + u) / 2, (y + v) / 2)
    expect("win", "Oxygen gas")

    a, b, c, d = place("O", "O", "H", "H")
    join(a, b)
    join(c, a)
    join(d, b)
    expect("win", "Hydrogen peroxide")
    expect("quest", "All done")

    # Progress survives a reload, and nothing overflows a narrow phone
    page.reload()
    expect("quest", "All done")
    page.set_viewport_size({"width": 360, "height": 700})
    assert page.evaluate("document.documentElement.scrollWidth") <= 360
    assert not errors, errors
    browser.close()

print("Smoke test passed")
