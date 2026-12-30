(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const nav = document.querySelectorAll("nav button");
  const rows = $("#rows"), range = $("#range"), slider = $("#slider");
  const hints = {
    nav: "<b>▲ ▼</b>Розділ<b>OK</b>Відкрити<b>1–4</b>Швидкий перехід",
    rows: "<b>▲ ▼</b>Параметр<b>OK</b>Змінити<b>◀</b>До розділів",
    choices: "<b>▲ ▼</b>Вибрати<b>OK</b>Застосувати",
    range: "<b>◀ ▶</b>Змінити<b>▲ ▼</b>Великий крок<b>OK</b>Застосувати"
  };
  let mode = "nav", group = 0, tab = 0, row = 0, choice = 0;
  let items = [], reading = 0, writing = false, bridge;

  function status(text, error = false) {
    $("#status").textContent = text;
    $("#status").classList.toggle("error", error);
  }

  function openLG() {
    try {
      bridge = new window.PalmServiceBridge();
      bridge.onservicecallback = message => {
        if (!JSON.parse(message).returnValue) status("Не вдалося відкрити меню LG", true);
        bridge = null;
      };
      bridge.call("luna://com.webos.applicationManager/launch", '{"id":"com.palm.app.settings"}');
    } catch (_) { status("Не вдалося відкрити меню LG", true); }
  }

  async function request(payload) {
    const url = "http://127.0.0.1:18888/api/settings/panel?group=" + nav[group].dataset.group;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9500);
    try {
      const options = { cache: "no-store", signal: controller.signal };
      if (payload) Object.assign(options, {
        method: "POST", headers: { "X-Requested-With":"com.deku.darksettings","Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const result = await (await fetch(url, options)).json();
      if (!result.ok) throw Error(result.error);
      return result;
    } finally { clearTimeout(timer); }
  }

  function focus(next, reveal = true) {
    mode = next;
    const old = $(".focus");
    if (old) old.classList.remove("focus");
    const i = next === "choices" ? choice : row;
    const selected = next === "nav" ? nav[tab] : next === "range" ? null : rows.children[i];
    if (selected) {
      selected.classList.add("focus");
      if (next !== "nav" && reveal) selected.scrollIntoView({block: "nearest"});
    }
    $("#hint").innerHTML = hints[next];
    $("#backHint").textContent = next === "nav" ? "Закрити" : next === "rows" ? "До розділів" : "Скасувати";
    $("#count").textContent = next === "range" || !rows.children.length ? "" : (i + 1) + " / " + rows.children.length;
  }

  function rowButton(label, index, list) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onmousemove = () => {
      if (writing || button.classList.contains("focus")) return;
      if (list === "choices") choice = index;
      else row = index;
      focus(list, false);
    };
    button.onclick = () => {
      if (writing) return;
      if (list === "choices") save(items[row].options[index].value);
      else { row = index; edit(); }
    };
    rows.appendChild(button);
    return button;
  }

  function render(next) {
    $("#back").hidden = range.hidden = true;
    rows.hidden = false;
    rows.textContent = "";
    $("h2").textContent = nav[group].textContent;
    items.forEach((item, index) => {
      const button = rowButton(item.label, index, "rows");
      const value = document.createElement("span");
      value.className = "value";
      if (item.type === "range") {
        value.innerHTML = '<span class="meter"><i></i></span><strong></strong>';
        value.querySelector("i").style.width = (item.value - item.min) * 100 / (item.max - item.min) + "%";
        value.lastChild.textContent = item.value;
      } else {
        const option = item.options.find(o => o.value === item.value);
        value.textContent = option ? option.label : String(item.value);
      }
      button.appendChild(value);
    });
    focus(next);
  }

  async function load(index, next, feedback = "") {
    if (writing) return;
    const token = ++reading;
    const prior = group === index && items[row] && items[row].key;
    nav[group].classList.remove("active");
    group = tab = index;
    nav[group].classList.add("active");
    items = [];
    row = 0;
    render("nav");
    status("Зчитую налаштування…");
    try {
      const result = await request();
      if (token !== reading) return;
      items = result.items;
      if (!items.length) throw Error("empty");
      row = Math.max(0, items.findIndex(item => item.key === prior));
      render(next);
      status(feedback, !!feedback);
    } catch (_) {
      if (token !== reading) return;
      items = [];
      render("nav");
      status("Параметри недоступні. Натисни OK, щоб повторити.", true);
    }
  }

  function chooseSection(index) {
    if (writing) return;
    if (index === nav.length - 1) return openLG();
    if (index === group && mode === "nav" && items.length) focus("rows");
    else load(index, "rows");
  }

  function edit() {
    const item = items[row];
    $("#back").hidden = false;
    status("");
    $("h2").textContent = item.label;
    if (item.type === "range") {
      rows.hidden = true;
      range.hidden = false;
      slider.setAttribute("aria-label", item.label);
      slider.min = item.min;
      slider.max = item.max;
      slider.step = item.step || 1;
      slider.value = item.value;
      slider.oninput();
      focus("range");
    } else {
      rows.textContent = "";
      choice = 0;
      item.options.forEach((option, i) => {
        const button = rowButton(option.label, i, "choices");
        if (option.value === item.value) {
          choice = i;
          button.className = "chosen";
        }
      });
      focus("choices");
    }
  }

  async function save(value) {
    if (writing) return;
    const item = items[row];
    if (value === item.value) return render("rows");
    writing = true;
    status("Застосовую…");
    let feedback = "";
    try {
      await request({ key: item.key, value });
      if (item.key === "soundOutput") await new Promise(resolve => setTimeout(resolve, 900));
    } catch (_) { feedback = "ТВ не підтвердив зміну"; }
    writing = false;
    await load(group, "rows", feedback);
  }

  function back() {
    if (mode === "nav") window.close();
    else if (mode === "rows") { tab = group; focus("nav"); }
    else render("rows");
  }

  function step(delta) {
    slider.value = Number(slider.value) + delta * Number(slider.step);
    slider.oninput();
  }
  slider.oninput = () => { $("output").textContent = slider.value; };
  $("#minus").onclick = () => step(-1);
  $("#plus").onclick = () => step(1);
  $("#save").onclick = () => save(Number(slider.value));
  $("#exit").onclick = () => window.close();
  $("#refresh").onclick = () => load(group, "rows");
  $("#back").onclick = () => { if (!writing) back(); };
  nav.forEach((button, i) => {
    button.onmousemove = () => {
      if (writing || mode === "choices" || mode === "range" || button.classList.contains("focus")) return;
      tab = i;
      focus("nav");
    };
    button.onclick = () => chooseSection(i);
  });

  document.addEventListener("keydown", event => {
    const k = event.keyCode;
    const dir = k === 38 ? -1 : k === 40 ? 1 : 0;
    const enter = k === 13 || k === 39;
    const isBack = k === 461 || k === 27 || k === 8;
    if (!isBack && !dir && !enter && k !== 37 && !(k >= 49 && k <= 52)) return;
    event.preventDefault();
    if (writing || (event.repeat && (isBack || k === 13))) return;
    if (isBack) return back();
    if (k >= 49 && k <= 52) return chooseSection(k - 49);
    if (mode === "range") {
      if (k === 13) return save(Number(slider.value));
      step(dir ? -dir * 10 : k === 37 ? -1 : 1);
    } else if (mode === "nav") {
      if (enter) return chooseSection(tab);
      tab = (tab + dir + nav.length) % nav.length;
      focus(mode);
    } else if (k === 37) back();
    else if (mode === "rows") {
      if (enter) return edit();
      row = (row + dir + items.length) % items.length;
      focus(mode);
    } else {
      const options = items[row].options;
      if (k === 13) return save(options[choice].value);
      choice = (choice + dir + options.length) % options.length;
      focus(mode);
    }
  });

  document.addEventListener("webOSRelaunch", () => load(group, "nav"));
  load(0, "nav");
})();
