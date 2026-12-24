(async () => {
    const scriptUrl = new URL(document.currentScript.src, window.location.href);
    const projectBase = new URL("../", scriptUrl);
    let mount = document.getElementById("site-footer");

    if (!mount) {
        mount = document.createElement("div");
        mount.id = "site-footer";
        document.body.appendChild(mount);
    }

    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = new URL("footer.css", scriptUrl).href;
    document.head.appendChild(stylesheet);

    try {
        const response = await fetch(new URL("footer.html", scriptUrl));
        if (!response.ok) throw new Error(`Footer request failed: ${response.status}`);
        mount.innerHTML = await response.text();

        mount.querySelectorAll("[data-footer-path]").forEach((link) => {
            link.href = new URL(link.dataset.footerPath, projectBase).href;
        });

        const year = mount.querySelector("[data-current-year]");
        if (year) year.textContent = window.NostalgiaTime.format(Date.now(), { year: 'numeric' });

        const backToTop = mount.querySelector("[data-back-to-top]");
        backToTop?.addEventListener("click", () => {
            const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        });
    } catch (error) {
        console.error("Could not load the site footer.", error);
    }
})();

/* Terms and privacy open in a window instead of leaving the page */
(function () { var script = document.createElement('script'); script.src = '/legacy/shared/legal-dialog.js'; document.head.append(script); }());
