(() => {
    const key = "nfCalculatorLanguage";
    const preferred = navigator.languages?.[0] || navigator.language || "";
    const browser = /^ko(?:-|$)/i.test(preferred.trim()) ? "ko" : "en";
    let current = browser;
    try {
        const saved = localStorage.getItem(key);
        if (saved === "ko" || saved === "en") current = saved;
    } catch { /* Private browsing can block storage. */ }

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
    window.nfCalculatorLanguage = { browser, get current() { return current; }, select };
    render();
    for (const button of document.querySelectorAll("[data-calc-language]")) {
        button.addEventListener("click", () => {
            select(button.dataset.calcLanguage);
            document.dispatchEvent(new Event("nf-calculator-language"));
        });
    }
})();
