
"use strict";

const $ = id => document.getElementById(id);

let running = false;
let timer = null;
let logs = [];

const symbols = ["BTCUSDT", "ETHUSDT", "SOLUSDT"];
const intervals = {
  "30 секунд": 30000,
  "1 минута": 60000
};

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

  const el = $("log");
  if (el) {
    el.textContent = "";
    logs.forEach(item => {
      const div = document.createElement("div");
      div.className = "logline";
      const time = document.createElement("time");
      time.textContent = item.time + " ";
      div.append(time, document.createTextNode(item.message));
      el.appendChild(div);
    });
  }
}

function ensurePanel(id, title, html) {
  if ($(id)) return $(id);

  const panel = document.createElement("section");
  panel.className = "panel";
  panel.id = id;
  panel.innerHTML = `<h2>${title}</h2>${html}`;

  const target = $("positions") || $("toggle");
  if (target && target.parentElement) {
    target.parentElement.insertBefore(panel, target);
  } else {
    document.body.appendChild(panel);
  }
  return panel;
}

function setup() {
  ensurePanel("marketPanel", "Рынок Binance Futures", `
    <div id="marketPrices">Загрузка котировок...</div>
    <p id="connection">НЕ ПОДКЛЮЧЕНО</p>
    <p id="updatedAt"></p>
  `);

  ensurePanel("analysisPanel", "Анализ рынка", `
    <div id="analysisStatus">ОЖИДАНИЕ</div>
    <div id="signals">Нажми «Начать наблюдение»</div>
    <p id="analysisUpdated"></p>
  `);

  if ($("positions")) {
    $("positions").textContent =
      "Демо-режим. Реальные и виртуальные сделки пока отключены.";
  }

  if ($("positionCount")) {
    $("positionCount").textContent = "0 / 0";
  }

  if ($("balance")) {
    const hero = $("balance").closest(".hero");
    const sub = hero && hero.querySelector(".sub");
    if (sub) {
      sub.textContent =
        "Демо-режим · реальные ордера отключены";
    }
  }

  if ($("toggle")) {
    $("toggle").textContent = "Начать наблюдение";
    $("toggle").addEventListener("click", toggle);
  }

  if ($("clear")) {
    $("clear").addEventListener("click", () => {
      logs = [];
      if ($("log")) $("log").textContent = "Журнал очищен.";
    });
  }

  log("Crypto Pilot v0.3 готов. Торговля отключена.");
}

async function requestJSON(url) {
  const response = await fetch(url, {
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("Ошибка Binance: HTTP " + response.status);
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
    throw new Error("Не удалось получить все котировки.");
  }

  const container = $("marketPrices");
  if (container) {
    container.innerHTML = "";

    selected.forEach(item => {
      const row = document.createElement("div");
      row.className = "position";

      const name = document.createElement("b");
      name.textContent = item.symbol;

      const price = document.createElement("b");
      price.textContent = money(item.price);

      row.append(name, price);
      container.appendChild(row);
    });
  }

  if ($("connection")) {
    $("connection").textContent = "СВЯЗЬ ЕСТЬ";
    $("connection").style.color = "#35d39a";
  }

  if ($("updatedAt")) {
    $("updatedAt").textContent =
      "Обновлено: " + new Date().toLocaleTimeString("ru-RU");
  }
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
    if (change < 0) losses -= change;
  }

  if (losses === 0) return 100;

  const averageGain = gains / period;
  const averageLoss = losses / period;

  return 100 - (100 / (1 + averageGain / averageLoss));
}

async function analyzeSymbol(symbol) {
  const url =
    "https://fapi.binance.com/fapi/v1/klines" +
    `?symbol=${symbol}&interval=5m&limit=100`;

  const candles = await requestJSON(url);
  const closes = candles.map(candle => Number(candle[4]));

  const fast = ema(closes, 20);
  const slow = ema(closes, 50);
  const currentRSI = rsi(closes);

  if (fast === null || slow === null || currentRSI === null) {
    throw new Error("Недостаточно данных для " + symbol);
  }

  let signal = "HOLD";
  let reason = "Нет подтверждённого сигнала";

  if (fast > slow && currentRSI > 50 && currentRSI < 70) {
    signal = "LONG";
    reason = "EMA 20 выше EMA 50, RSI подтверждает рост";
  } else if (fast < slow && currentRSI < 50 && currentRSI > 30) {
    signal = "SHORT";
    reason = "EMA 20 ниже EMA 50, RSI подтверждает снижение";
  }

  return {
    symbol,
    price: closes[closes.length - 1],
    rsi: currentRSI,
    signal,
    reason
  };
}

async function updateAnalysis() {
  const status = $("analysisStatus");
  const signals = $("signals");

  if (status) status.textContent = "АНАЛИЗИРУЮ...";

  try {
    const results = await Promise.all(
      symbols.map(analyzeSymbol)
    );

    if (signals) {
      signals.innerHTML = "";

      results.forEach(result => {
        const card = document.createElement("div");
        card.className = "position";

        const info = document.createElement("div");
        const name = document.createElement("b");
        name.textContent = result.symbol + " — " + result.signal;

        const details = document.createElement("p");
        details.textContent =
          "Цена: " + money(result.price) +
          " · RSI: " + result.rsi.toFixed(1);

        const reason = document.createElement("p");
        reason.textContent = result.reason;

        info.append(name, details, reason);
        card.appendChild(info);
        signals.appendChild(card);
      });
    }

    if (status) {
      status.textContent = "АНАЛИЗ ЗАВЕРШЁН";
      status.style.color = "#35d39a";
    }

    if ($("analysisUpdated")) {
      $("analysisUpdated").textContent =
        "Последний анализ: " +
        new Date().toLocaleTimeString("ru-RU");
    }

    log("Анализ BTC, ETH и SOL завершён. Сделки не открывались.");
  } catch (error) {
    if (status) {
      status.textContent = "ОШИБКА АНАЛИЗА";
      status.style.color = "#ff7185";
    }
    log("Ошибка анализа: " + error.message);
  }
}

async function updateMarket() {
  try {
    await getPrices();
    await updateAnalysis();

    if ($("botState")) {
      $("botState").textContent = "НАБЛЮДЕНИЕ";
    }
  } catch (error) {
    if ($("connection")) {
      $("connection").textContent = "НЕТ СВЯЗИ";
      $("connection").style.color = "#ff7185";
    }

    if ($("updatedAt")) {
      $("updatedAt").textContent = error.message;
    }

    log(error.message);
  }
}

function stopMonitoring() {
  running = false;
  clearInterval(timer);
  timer = null;

  if ($("toggle")) {
    $("toggle").textContent = "Начать наблюдение";
    $("toggle").classList.remove("running");
  }

  if ($("botState")) {
    $("botState").textContent = "ОСТАНОВЛЕН";
  }

  log("Наблюдение остановлено.");
}

function toggle() {
  if (running) {
    stopMonitoring();
    return;
  }

  running = true;

  if ($("toggle")) {
    $("toggle").textContent = "Остановить наблюдение";
    $("toggle").classList.add("running");
  }

  if ($("botState")) {
    $("botState").textContent = "АНАЛИЗ РЫНКА";
  }

  log("Запущено получение котировок и анализ рынка.");

  updateMarket();
  timer = setInterval(updateMarket, 30000);
}

setup();
