
const $ = id => document.getElementById(id);

let running = false;
let timer = null;
let logs = [];

const symbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const money = n => "$" + Number(n).toLocaleString("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4
});

function log(message) {
  logs.unshift({
    time: new Date().toLocaleTimeString("ru-RU"),
    message
  });
  logs = logs.slice(0, 20);
  $("log").innerHTML = logs.map(x =>
    `<div class="logline"><time>${x.time}</time> ${x.message}</div>`
  ).join("");
}

function addAnalysisPanel() {
  if ($("analysisPanel")) return;

  const panel = document.createElement("section");
  panel.className = "panel";
  panel.id = "analysisPanel";
  panel.innerHTML = `
    <div class="section-head">
      <h2>Анализ рынка</h2>
      <span id="analysisStatus">ОЖИДАНИЕ</span>
    </div>
    <p class="muted">
      Тренд 15 минут · вход 5 минут · EMA 20/50 · RSI 14 · ATR 14
    </p>
    <div id="signals">
      <div class="empty">Запусти наблюдение для анализа рынка.</div>
    </div>
    <p class="muted" id="analysisUpdated"></p>
  `;

  $("marketPrices").closest(".panel").after(panel);
}

async function requestJSON(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Ошибка Binance: " + response.status);
  }
  return response.json();
}

async function getPrices() {
  const data = await requestJSON(
    "https://fapi.binance.com/fapi/v1/ticker/price"
  );

  const selected = symbols.map(symbol =>
    data.find(item => item.symbol === symbol)
  );

  if (selected.some(item => !item)) {
    throw new Error("Не удалось получить котировки");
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
}

function ema(values, period) {
  if (values.length < period) return null;

  const k = 2 / (period + 1);
  let result = values.slice(0, period)
    .reduce((a, b) => a + b, 0) / period;

  for (let i = period; i < values.length; i++) {
    result = values[i] * k + result * (1 - k);
  }

  return result;
}

function rsi(values, period = 14) {
  if (values.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }

  const avgGain = gains / period;
  const avgLoss = losses / period;

  if (avgLoss === 0) return 100;

  return 100 - 100 / (1 + avgGain / avgLoss);
}

function atr(candles, period = 14) {
  if (candles.length <= period) return null;

  const ranges = [];

  for (let i = 1; i < candles.length; i++) {
    const high = Number(candles[i][2]);
    const low = Number(candles[i][3]);
    const previous = Number(candles[i - 1][4]);

    ranges.push(Math.max(
      high - low,
      Math.abs(high - previous),
      Math.abs(low - previous)
    ));
  }

  const recent = ranges.slice(-period);
  return recent.reduce((a, b) => a + b, 0) / period;
}

async function getCandles(symbol, interval) {
  const url =
    `https://fapi.binance.com/fapi/v1/klines?symbol=${symbol}&interval=${interval}&limit=100`;

  return requestJSON(url);
}

async function analyze(symbol) {
  const [five, fifteen] = await Promise.all([
    getCandles(symbol, "5m"),
    getCandles(symbol, "15m")
  ]);

  const closes5 = five.map(c => Number(c[4]));
  const closes15 = fifteen.map(c => Number(c[4]));

  const ema20_5 = ema(closes5, 20);
  const ema50_5 = ema(closes5, 50);
  const ema20_15 = ema(closes15, 20);
  const ema50_15 = ema(closes15, 50);

  const currentRSI = rsi(closes5);
  const currentATR = atr(five);

  let signal = "ЖДАТЬ";
  let reason = "Нет подтверждения направления";

  const upTrend = ema20_15 > ema50_15;
  const downTrend = ema20_15 < ema50_15;
  const upEntry = ema20_5 > ema50_5;
  const downEntry = ema20_5 < ema50_5;

  if (upTrend && upEntry && currentRSI >= 50 && currentRSI < 70) {
    signal = "LONG";
    reason = "Восходящий тренд подтверждён";
  } else if (
    downTrend && downEntry &&
    currentRSI <= 50 && currentRSI > 30
  ) {
    signal = "SHORT";
    reason = "Нисходящий тренд подтверждён";
  }

  return {
    symbol,
    signal,
    reason,
    price: closes5[closes5.length - 1],
    rsi: currentRSI,
    atr: currentATR
  };
}

async function updateAnalysis() {
  try {
    const results = await Promise.all(symbols.map(analyze));

    $("signals").innerHTML = results.map(item => {
      const color = item.signal === "LONG"
        ? "#35d39a"
        : item.signal === "SHORT"
          ? "#ff7185"
          : "#a5b2c7";

      return `
        <div class="position">
          <div>
            <b>${item.symbol}</b>
            <small style="display:block">Сигнал:
              <strong style="color:${color}">${item.signal}</strong>
            </small>
            <small style="display:block">${item.reason}</small>
            <small style="display:block">
              RSI: ${item.rsi.toFixed(1)} · ATR: ${item.atr.toFixed(4)}
            </small>
            <small style="display:block">
              Цена: ${money(item.price)}
            </small>
          </div>
        </div>
      `;
    }).join("");

    $("analysisStatus").textContent = "АНАЛИЗ ГОТОВ";
    $("analysisStatus").style.color = "#35d39a";
    $("analysisUpdated").textContent =
      "Последний анализ: " + new Date().toLocaleTimeString("ru-RU");

    log("Анализ BTC, ETH и SOL завершён. Сделки не открывались.");
  } catch (error) {
    $("analysisStatus").textContent = "ОШИБКА";
    $("analysisStatus").style.color = "#ff7185";
    log("Ошибка анализа: " + error.message);
  }
}

async function updateMarket() {
  try {
    await getPrices();
    await updateAnalysis();
  } catch (error) {
    $("connection").textContent = "НЕТ СВЯЗИ";
    $("connection").style.color = "#ff7185";
    $("updatedAt").textContent = error.message;
    log(error.message);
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
  $("botState").textContent = "АНАЛИЗ РЫНКА";

  log("Запущено получение котировок и анализ рынка.");

  updateMarket();
  timer = setInterval(updateMarket, 30000);
}

addAnalysisPanel();

$("toggle").addEventListener("click", toggle);

$("clear").addEventListener("click", () => {
  logs = [];
  $("log").innerHTML = '<div class="muted">Журнал очищен.</div>';
});

$("positions").innerHTML =
  '<div class="empty">Торговля отключена. Бот только анализирует рынок.</div>';

$("positionCount").textContent = "0 / 0";

$("balance").closest(".hero").querySelector(".sub").textContent =
  "Анализ реальных котировок Binance Futures · торговля отключена";

log("Аналитический модуль готов.");
