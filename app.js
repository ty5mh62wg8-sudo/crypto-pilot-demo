
const $ = id => document.getElementById(id);

let running = false;
let timer = null;
let logs = [];

const symbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT"];
const money = n => "$" + Number(n).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
});

function log(message) {
  logs.unshift({
    time: new Date().toLocaleTimeString("ru-RU"),
    message
  });
  logs = logs.slice(0, 15);

  $("log").innerHTML = logs.map(x =>
    `<div class="logline"><time>${x.time}</time> ${x.message}</div>`
  ).join("");
}

function setupMarketPanel() {
  const panel = document.createElement("section");
  panel.className = "panel";
  panel.innerHTML = `
    <div class="section-head">
      <h2>Рынок Binance Futures</h2>
      <span id="connection">НЕ ПОДКЛЮЧЕНО</span>
    </div>
    <div id="marketPrices">
      <div class="muted">Нажми «Начать наблюдение»</div>
    </div>
    <p class="muted" id="updatedAt">Котировки ещё не получены</p>
  `;

  $("balance").closest(".hero").after(panel);
}

async function getPrices() {
  const response = await fetch(
    "https://fapi.binance.com/fapi/v1/ticker/price",
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new Error("Binance ответил ошибкой: " + response.status);
  }

  const data = await response.json();

  const selected = symbols.map(symbol =>
    data.find(item => item.symbol === symbol)
  );

  if (selected.some(item => !item)) {
    throw new Error("Не удалось получить все котировки");
  }

  $("marketPrices").innerHTML = selected.map(item => `
    <div class="position">
      <b>${item.symbol}</b>
      <b>${money(item.price)}</b>
    </div>
  `).join("");

  $("connection").textContent = "СВЯЗЬ ЕСТЬ";
  $("connection").style.color = "#35d39a";

  $("updatedAt").textContent =
    "Обновлено: " + new Date().toLocaleTimeString("ru-RU");

  $("botState").textContent = "НАБЛЮДЕНИЕ";
}

async function updateMarket() {
  try {
    await getPrices();
  } catch (error) {
    $("connection").textContent = "НЕТ СВЯЗИ";
    $("connection").style.color = "#ff7185";
    $("updatedAt").textContent = error.message;
    log("Ошибка получения котировок: " + error.message);
  }
}

function stopMonitoring() {
  running = false;
  clearInterval(timer);
  timer = null;

  $("toggle").textContent = "Начать наблюдение";
  $("toggle").classList.remove("running");
  $("botState").textContent = "ОСТАНОВЛЕН";

  log("Наблюдение остановлено.");
}

function toggle() {
  if (running) {
    stopMonitoring();
    return;
  }

  running = true;
  $("toggle").textContent = "Остановить наблюдение";
  $("toggle").classList.add("running");
  $("botState").textContent = "ПОДКЛЮЧЕНИЕ...";

  log("Начато получение котировок Binance Futures.");

  updateMarket();
  timer = setInterval(updateMarket, 5000);
}

setupMarketPanel();

$("toggle").addEventListener("click", toggle);

$("clear").addEventListener("click", () => {
  logs = [];
  $("log").innerHTML = '<div class="muted">Журнал очищен.</div>';
});

$("positions").innerHTML =
  '<div class="empty">Реальные и виртуальные сделки отключены. Сейчас только наблюдаем за рынком.</div>';

$("positionCount").textContent = "0 / 0";

$("balance").closest(".hero").querySelector(".sub").textContent =
  "Тест подключения к реальным котировкам · торговля отключена";

log("Интерфейс готов. Ожидается запуск наблюдения.");
