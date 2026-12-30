(() => {
    const key = "nfSiteLanguage";
    const preferred = navigator.languages?.[0] || navigator.language || "";
    const browser = /^ko(?:-|$)/i.test(preferred.trim()) ? "ko" : "en";
    let current = browser;
    try {
        const saved = localStorage.getItem(key) || localStorage.getItem("nfCalculatorLanguage")
            || localStorage.getItem("nfPlayersLanguage");
        if (saved === "ko" || saved === "en") current = saved;
    } catch { /* Private browsing can block storage. */ }

    const pageLanguage = document.documentElement.dataset.pageLanguage;
    if (pageLanguage) current = pageLanguage;

    // A transfer is consumed once, in the same tab, after following a language link.
    const transferKey = "nfSiteTransfer.v1";
    function onTransfer(capture) {
        for (const link of document.querySelectorAll("a[data-language]")) {
            link.addEventListener("click", event => {
                if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                try { localStorage.setItem(key, link.dataset.language); } catch { /* Storage is optional. */ }
                if (link.dataset.language === pageLanguage) {
                    event.preventDefault();
                    return;
                }
                try {
                    sessionStorage.setItem(transferKey, JSON.stringify({
                        target: link.pathname, time: Date.now(), state: capture(),
                    }));
                } catch { /* Keep the link usable even if storage is blocked or full. */ }
            });
        }
    }
    function takeTransfer() {
        try {
            const raw = sessionStorage.getItem(transferKey);
            sessionStorage.removeItem(transferKey);
            const saved = JSON.parse(raw);
            if (saved?.target === location.pathname && Date.now() - saved.time < 120000) return saved.state;
        } catch { /* Start with defaults. */ }
        return null;
    }

    function render() {
        document.documentElement.lang = current;
        for (const node of document.querySelectorAll("[data-nf-ko]")) {
            node.dataset.nfEn ??= node.textContent;
            node.textContent = current === "ko" ? node.dataset.nfKo : node.dataset.nfEn;
        }
        document.getElementById("sidebarToggle")?.setAttribute("aria-label",
            current === "ko" ? "사이드바 열기/닫기" : "Toggle navigation");
        for (const button of document.querySelectorAll("[data-calc-language]")) {
            const active = current === button.dataset.calcLanguage;
            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
            button.parentElement.setAttribute("aria-label", current === "ko" ? "표시 언어" : "Display language");
        }
    }
    function select(value) {
        if (value !== "ko" && value !== "en") return;
        current = value;
        try { localStorage.setItem(key, current); } catch { /* Keep the in-page selection. */ }
        render();
    }
    const nationNames = {
        ko: { 1: "미국", 2: "영국", 3: "일본", 4: "독일", 5: "프랑스", 6: "소련", 7: "이탈리아", 8: "중국" },
        en: { 1: "US Navy", 2: "Royal Navy", 3: "Imperial Navy", 4: "Kriegsmarine",
              5: "Marine Nationale", 6: "Soviet Navy", 7: "Regia Marina", 8: "China Navy" },
    };
    function nationName(language, id, fallback) {
        return nationNames[language]?.[Number(id)] || fallback;
    }
    window.nfSiteLanguage = { browser, nationName, onTransfer, takeTransfer, get current() { return current; }, select };
    render();
    for (const button of document.querySelectorAll("[data-calc-language]")) {
        button.addEventListener("click", () => {
            select(button.dataset.calcLanguage);
            document.dispatchEvent(new Event("nf-site-language"));
        });
    }
})();
