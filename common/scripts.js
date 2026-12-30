/*!
    * Start Bootstrap - SB Admin v7.0.5 (https://startbootstrap.com/template/sb-admin)
    * Copyright 2013-2022 Start Bootstrap
    * Licensed under MIT (https://github.com/StartBootstrap/startbootstrap-sb-admin/blob/master/LICENSE)
    */
    // 
// Scripts
// 

(() => {
    const linksOnly = document.currentScript.hasAttribute("data-links-only");
    const localizedPages = ["/simulator.html", "/global_reload_cap_simulator.html", "/sonar_cap_simulator.html",
        "/veteran_probability_simulator.html", "/Statistics/global_player_statistics.html", "/Statistics/reference.html",
        "/Statistics/server_stats.html", "/Statistics/leaderboard.html"];
    function updateLanguageLinks() {
        let language = document.documentElement.dataset.pageLanguage;
        if (!language) {
            try { language = localStorage.getItem("nfSiteLanguage") || localStorage.getItem("nfCalculatorLanguage")
                || localStorage.getItem("nfPlayersLanguage"); } catch { /* Use browser preference. */ }
        }
        if (!language) language = /^ko(?:-|$)/i.test(navigator.language) ? "ko" : "en";
        for (const path of localizedPages) {
            const korean = path.replace(".html", "_ko.html");
            for (const link of document.querySelectorAll(`a[href="${path}"], a[href="${korean}"]`)) {
                link.href = language === "ko" ? korean : path;
            }
        }
    }
    document.addEventListener("nf-site-language", updateLanguageLinks);
    window.addEventListener("pageshow", updateLanguageLinks);
    window.addEventListener("DOMContentLoaded", () => {
        updateLanguageLinks();
        const sidebar = document.getElementById("sidenavAccordion");
        if (sidebar && !sidebar.querySelector("a")) {
            // The shared sidebar is inserted asynchronously by jQuery.
            const observer = new MutationObserver(() => {
                if (!sidebar.querySelector("a")) return;
                observer.disconnect();
                updateLanguageLinks();
            });
            observer.observe(sidebar, { childList: true, subtree: true });
        }
        if (linksOnly) return;
        document.getElementById("sidebarToggle")?.addEventListener("click", event => {
            event.preventDefault();
            const toggled = document.body.classList.toggle("sb-sidenav-toggled");
            try { localStorage.setItem("sb|sidebar-toggle", toggled); } catch { /* Optional preference. */ }
        });
    });
})();
