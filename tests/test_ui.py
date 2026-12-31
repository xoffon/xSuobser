"""Runs the real HTML/CSS/JavaScript with a clearly labelled in-memory demo.
Requires Python playwright + Chromium. Does not open the real archive."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import os
ROOT=Path(__file__).resolve().parent.parent
out=Path(os.environ.get("XSUOBSER_TEST_OUTPUT","/tmp/xsuobser-ui-v1"))
out.mkdir(parents=True,exist_ok=True)
errors=[]
with sync_playwright() as p:
    executable = os.environ.get("CHROMIUM") or p.chromium.executable_path
    b=p.chromium.launch(executable_path=executable,args=["--no-sandbox"],headless=True)
    page=b.new_page(viewport={"width":1440,"height":900},device_scale_factor=1,locale="tr-TR",offline=True)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((ROOT/"frontend/index.html").as_uri())
    page.wait_for_selector(".criterion")
    assert page.locator(".criterion").count()==13
    assert "ÖRNEK VERİ" in page.locator("#mode").inner_text()
    page.screenshot(path=str(out/"editor-1440.png"))
    def geometry(width,height):
        page.set_viewport_size({"width":width,"height":height})
        page.wait_for_timeout(100)
        info=page.evaluate("""() => {
          const main=document.querySelector('.main'), table=document.querySelector('.criteria-table');
          const rows=[...document.querySelectorAll('.criterion')]; const cells=rows.map(r=>[...r.children].map(c=>({l:c.getBoundingClientRect().left,r:c.getBoundingClientRect().right})));
          return {mainW:main.clientWidth,scrollW:main.scrollWidth,tableH:table.getBoundingClientRect().height,lastBottom:rows.at(-1).getBoundingClientRect().bottom,mainBottom:main.getBoundingClientRect().bottom,
          overlap:cells.some(row=>row.some((c,i)=>i>0&&c.l<row[i-1].r-0.5)),aligned:cells.every(row=>row.every((c,i)=>Math.abs(c.l-cells[0][i].l)<1))}
        }""")
        print(width,height,info)
        assert info["scrollW"]<=info["mainW"]+2 and not info["overlap"] and info["aligned"]
        return info
    for w,h in [(1440,900),(1280,800),(1024,700)]:
        info=geometry(w,h)
        if w>=1280:assert info["lastBottom"]<=info["mainBottom"]+1
        page.screenshot(path=str(out/f"editor-{w}.png"))
    page.set_viewport_size({"width":1440,"height":900})
    # N/A, 0, note independent, saving and switching film.
    page.locator('[data-criterion="1.3"] .criterion-name').click()
    page.locator("#criterion-note").fill("Yalnızca not")
    assert page.locator('[data-criterion="1.3"] .point').inner_text()=="—"
    page.locator('[data-criterion="1.3"] button.na').click()
    page.locator('[data-score="1.3"]').evaluate("(e)=>{e.value=0;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    assert page.locator('[data-criterion="1.3"] .point').inner_text()=="0,0"
    page.locator('[data-criterion="1.3"] button.na').click()
    assert page.locator("#criterion-note").input_value()=="Yalnızca not"
    assert page.locator("#dirty").inner_text()=="● Kaydedilmedi"
    page.locator("#save").click();page.wait_for_function("document.querySelector('#dirty').textContent==='Kaydedildi'")
    page.locator('.film[data-id="10"]').click();page.locator('.film[data-id="12"]').click()
    page.locator('[data-criterion="1.3"] .criterion-name').click()
    assert page.locator("#criterion-note").input_value()=="Yalnızca not"
    # ranking filters, direction, N/A omission, and selection
    page.locator('[data-tab="rank"]').click()
    page.wait_for_selector(".rank-table tbody tr")
    page.locator("#rank-metric").select_option("1.3")
    page.wait_for_function("!document.querySelector('.rank-table tbody').textContent.includes('Past Lives')")
    assert page.locator(".rank-table tbody tr").count()==5
    page.locator('[data-dir="up"]').click()
    page.wait_for_timeout(80)
    scores=[float(x.replace(",", ".")) for x in page.locator(".rank-score").all_text_contents()]
    assert scores==sorted(scores)
    page.locator("#rank-genre").select_option("Bilim Kurgu")
    page.wait_for_function("document.querySelectorAll('.rank-table tbody tr').length===2")
    page.locator('[data-action="rank-clear"]').click()
    page.wait_for_function("document.querySelectorAll('.rank-table tbody tr').length===5")
    page.screenshot(path=str(out/"rankings.png"))
    page.locator('[data-action="rank-open"]').first.click()
    assert page.locator('[data-criterion="1.3"]').evaluate("e=>e.classList.contains('selected')")
    # Compare 3 films, no horizontal overflow.
    page.locator('[data-tab="compare"]').click()
    page.locator('[data-compare="2"]').select_option("08")
    assert page.locator(".compare-table tbody tr").count()==14
    page.screenshot(path=str(out/"comparison.png"))
    # Export preview JSON, spoiler hiding, no mutation.
    page.locator('[data-tab="edit"]').click()
    page.locator("#general-note").fill("Spoiler kontrolü")
    page.locator("#spoilers").check()
    page.locator("#save").click()
    page.wait_for_function("document.querySelector('#dirty').textContent==='Kaydedildi'")
    page.locator('[data-tab="export"]').click()
    page.locator("#export-format").select_option("json")
    page.wait_for_function("document.querySelector('#export-preview').value.startsWith('[')")
    assert "Spoiler kontrolü" not in page.locator("#export-preview").input_value()
    page.locator("#export-hide").uncheck()
    page.wait_for_function("document.querySelector('#export-preview').value.includes('Spoiler kontrolü')")
    # New film, unsaved guard, cancellation and save.
    page.locator('[data-action="new"]').click()
    page.wait_for_selector("#film-name")
    page.locator("#film-name").fill("UI test filmi")
    page.locator("#film-genres").fill("Drama, Drama")
    page.locator('.film[data-id="12"]').click()
    page.wait_for_selector("#dialog[open]")
    page.locator('[data-choice="cancel"]').click()
    assert page.locator("#film-name").input_value()=="UI test filmi"
    page.locator("#save").click();page.wait_for_function("document.querySelector('#dirty').textContent==='Kaydedildi'")
    assert page.locator(".film").count()==7
    # Profile creation.
    page.locator('[data-action="profiles"]').click()
    page.locator("#profile-new").fill("UI test profili")
    page.locator('[data-action="profile-add"]').click()
    page.locator('[data-weight="1.1"]').fill("2.5")
    page.locator('[data-action="profile-save"]').click()
    page.wait_for_function("!document.querySelector('#dialog').open")
    assert "UI test profili" in page.locator("#review-profile").inner_text()
    assert not errors,errors
    print("UI interactions, layout alignment, no page errors: PASS")
    b.close()

    # Restart a persistent profile while offline to verify the explicit preference.
    launch = {
        "executable_path": executable,
        "args": ["--no-sandbox"],
        "headless": True,
        "locale": "fr-FR",
        "offline": True,
        "viewport": {"width": 1024, "height": 700},
    }
    url = (ROOT / "frontend/index.html").as_uri()
    with TemporaryDirectory(prefix="xsuobser-locales-") as profile:
        context = p.chromium.launch_persistent_context(profile, **launch)
        page = context.pages[0]
        errors = []
        external = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda request: external.append(request.url)
                if request.url.startswith(("http://", "https://")) else None)

        def set_language(code):
            page.locator('[data-action="settings"]').click()
            options = page.locator("#language option").all_text_contents()
            assert {"English", "Türkçe"} <= set(options[1:])
            page.locator("#language").select_option(code)
            page.locator("#dialog [data-choice=cancel]").click()

        page.goto(url)
        page.wait_for_selector(".criterion")
        assert page.locator("html").get_attribute("lang") == "en"
        assert page.locator('[data-tab="edit"]').inner_text() == "Archive"
        assert page.locator(".criterion-name").first.inner_text() == "Story and plot"
        assert page.locator("#mode").inner_text().startswith("DEMO DATA")
        for w, h in [(1440, 900), (1280, 800), (1024, 700)]:
            geometry(w, h)
        page.locator("#archive-search").fill("Past")
        page.locator("#archive-sort").select_option("title")
        page.locator('[data-criterion="1.1"] .criterion-name').click()
        page.locator("#criterion-note").fill("  Çevrilmeyen özgün not  ")
        set_language("tr")
        assert page.locator("html").get_attribute("lang") == "tr"
        assert page.locator(".criterion-name").first.inner_text() == "Hikâye ve kurgu"
        assert page.locator("#criterion-note").input_value() == "  Çevrilmeyen özgün not  "
        assert page.locator("#dirty").text_content() == "● Kaydedilmedi"
        assert page.locator("#archive-search").input_value() == "Past"
        assert page.locator("#archive-sort").input_value() == "title"
        assert page.locator(".film").count() == 1
        page.locator('[data-action="inspector"][data-tab="info"]').click()
        assert "Kas" in page.locator("#film-date-local").inner_text()
        page.locator("#film-genres").fill("Drama, ")
        set_language("en")
        assert page.locator("#film-genres").input_value() == "Drama, "
        assert "Nov" in page.locator("#film-date-local").inner_text()
        assert page.locator("#film-date").input_value() == "2026-11-12"

        page.locator('[data-tab="rank"]').click()
        page.locator("#rank-metric").select_option("1.3")
        page.locator("#rank-genre").select_option("Bilim Kurgu")
        page.locator("#rank-query").fill("Dune")
        page.locator('[data-dir="up"]').click()
        set_language("tr")
        assert page.locator("#rank-metric").input_value() == "1.3"
        assert page.locator("#rank-query").input_value() == "Dune"
        assert page.locator("#rank-genre").input_value() == "Bilim Kurgu"
        assert page.locator('[data-dir="up"]').evaluate("e => e.classList.contains('active')")
        page.wait_for_selector(".rank-table tbody tr")

        page.locator('[data-tab="compare"]').click()
        page.locator('[data-compare="2"]').select_option("08")
        set_language("en")
        assert page.locator('[data-compare="2"]').input_value() == "08"
        assert page.locator(".compare-table tbody tr").count() == 14

        page.locator('[data-tab="export"]').click()
        page.locator("#export-hide").uncheck()
        page.wait_for_function("document.querySelector('#export-preview').value.includes('Overall score')")
        set_language("tr")
        assert not page.locator("#export-hide").is_checked()
        page.wait_for_function("document.querySelector('#export-preview').value.includes('Genel puan')")
        assert "Çevrilmeyen özgün not" in page.locator("#export-preview").input_value()

        page.locator('[data-tab="edit"]').click()
        assert page.locator("#film-genres").input_value() == "Drama"
        page.locator('[data-action="inspector"][data-tab="notes"]').click()
        assert page.locator("#criterion-note").input_value() == "  Çevrilmeyen özgün not  "
        assert not errors and not external, (errors, external)

        # Leave a saved locale and reset the demo draft before closing Chromium.
        page.locator("#save").click()
        page.wait_for_function("document.querySelector('#dirty').textContent === 'Kaydedildi'")
        context.close()
        context = p.chromium.launch_persistent_context(profile, **launch)
        page = context.pages[0]
        page.goto(url)
        page.wait_for_selector(".criterion")
        assert page.locator("html").get_attribute("lang") == "tr"
        set_language("")
        assert page.locator("html").get_attribute("lang") == "en"
        context.close()
    print("English/Turkish offline UI, draft and active view preservation, filters, long labels and restart: PASS")
