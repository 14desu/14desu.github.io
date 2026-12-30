(() => {
  const table = document.getElementById("VETERANOUPUTTABLE");
  const body = table.tBodies[0];
  const decimals = document.getElementById("Demical_Place_Input");
  const events = ["A", "B"].map(key => ({
    input: document.getElementById("event-" + key),
    badge: document.getElementById("ratio-" + key),
  }));

  function renderRow(row, count, digits, multipliers) {
    const base = 100 / (3 + count ** 2 / 320);
    multipliers.forEach((factor, index) => {
      const rate = Math.min(100, base * factor);
      row.cells[index + 1].textContent = Number.isFinite(rate) ? rate.toFixed(digits) + "%" : "—";
    });
  }

  function renderResults() {
    const digits = decimals.validity.valid ? decimals.valueAsNumber : 5;
    const factors = events.map(({ input, badge }) => {
      const percent = input.validity.valid ? input.valueAsNumber : NaN;
      badge.textContent = Number.isFinite(percent) ? percent + "%" : "—";
      return percent / 100;
    });
    const multipliers = [1, 1.1, ...factors];
    for (const row of body.rows) {
      const input = row.cells[0].querySelector("input");
      const count = input ? (input.validity.valid ? input.valueAsNumber : NaN) : Number(row.cells[0].textContent);
      renderRow(row, count, digits, multipliers);
    }
  }

  function makeRow(count, custom = false) {
    const row = document.createElement("tr");
    const heading = document.createElement("th");
    heading.scope = "row";
    if (custom) {
      const input = document.createElement("input");
      input.type = "number";
      input.min = "0";
      input.max = "500";
      input.value = count;
      input.required = true;
      input.className = "form-control form-control-sm text-center";
      input.setAttribute("aria-labelledby", "veteran-count-heading");
      heading.append(input);
    } else {
      heading.textContent = count;
    }
    row.append(heading);
    for (let i = 0; i < 4; i++) row.insertCell();
    return row;
  }

  // Keep custom entries when switching between intervals.
  const customRows = [100, 150, 200, 250, 300, 350, 400, 450].map(count => makeRow(count, true));

  const intervals = [...document.querySelectorAll('input[name="interval"]')];
  const customCounts = customRows.map(row => row.querySelector("input"));
  const saved = nfSiteLanguage.takeTransfer();
  if (saved) {
    const selected = intervals.find(button => button.value === saved.interval);
    if (selected) selected.checked = true;
    decimals.value = saved.digits;
    events.forEach(({ input }, i) => { input.value = saved.events[i]; });
    customCounts.forEach((input, i) => { input.value = saved.counts[i]; });
  }
  nfSiteLanguage.onTransfer(() => ({
    interval: intervals.find(button => button.checked).value,
    digits: decimals.value,
    events: events.map(({ input }) => input.value),
    counts: customCounts.map(input => input.value),
  }));

  function showInterval() {
    const interval = document.querySelector('input[name="interval"]:checked').value;
    if (interval === "custom") {
      body.replaceChildren(...customRows);
    } else {
      const step = Number(interval);
      const rows = document.createDocumentFragment();
      for (let count = 0; count <= 500; count += step) rows.append(makeRow(count));
      body.replaceChildren(rows);
    }
    table.parentElement.scrollTop = 0;
    renderResults();
  }

  intervals.forEach(button => button.addEventListener("change", showInterval));
  document.getElementById("veteran-conversion-calc").addEventListener("input", event => {
    if (event.target.type === "number") renderResults();
  });
  body.addEventListener("input", renderResults);
  showInterval();
})();
