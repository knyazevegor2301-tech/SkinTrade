
const cache = new Map();

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Accept",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function reply(statusCode, data) {
  return {
    statusCode,
    headers: HEADERS,
    body: JSON.stringify(data)
  };
}

async function requestJson(url, options = {}, timeout = 25000) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(timeout)
  });

  const text = await response.text();

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Сервис вернул некорректный ответ");
  }

  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Ошибка сервиса: ${response.status}`
    );
  }

  return data;
}

function getCached(key) {
  const entry = cache.get(key);

  if (!entry || entry.expiresAt < Date.now()) {
    cache.delete(key);
    return null;
  }

  return entry.data;
}

function setCached(key, data, duration) {
  cache.set(key, {
    data,
    expiresAt: Date.now() + duration
  });
}

exports.handler = async function(event) {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: HEADERS,
      body: ""
    };
  }

  if (event.httpMethod !== "POST") {
    return reply(405, { error: "Method not allowed" });
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const action = body.action;

    // КУРС ДОЛЛАРА К РУБЛЮ
    if (action === "rate") {
      const key = "usd-rub-rate";
      const cached = getCached(key);

      if (cached) {
        return reply(200, cached);
      }

      const data = await requestJson(
        "https://open.er-api.com/v6/latest/USD",
        {},
        15000
      );

      if (
        data.result !== "success" ||
        !data.rates ||
        !data.rates.RUB
      ) {
        throw new Error("Не удалось получить курс USD/RUB");
      }

      const result = {
        rate: Number(data.rates.RUB)
      };

      if (!Number.isFinite(result.rate) || result.rate <= 0) {
        throw new Error("Некорректный курс валют");
      }

      setCached(key, result, 6 * 60 * 60 * 1000);

      return reply(200, result);
    }

    // ЦЕНА STEAM
    if (action === "price") {
      const item = String(body.item || "").trim();

      if (!item) {
        return reply(400, { error: "Не указано название предмета" });
      }

      const key = "price:" + item;
      const cached = getCached(key);

      if (cached) {
        return reply(200, cached);
      }

      const url =
        "https://api.openskin.dev/v1/prices/steam?item=" +
        encodeURIComponent(item);

      const data = await requestJson(url, {}, 25000);

      setCached(key, data, 5 * 60 * 1000);

      return reply(200, data);
    }

    // ИСТОРИЯ ЦЕН STEAM
    
if (action === "history") {
  const item = String(body.item || "").trim();

  if (!item) {
    return reply(400, { error: "Не указано название предмета" });
  }

  const requestBody = {
    item,
    marketplace: body.marketplace || "steam",
    interval: body.interval || "daily",
    ...(body.from ? { from: body.from } : {}),
    ...(body.to ? { to: body.to } : {})
  };

  const key = "history:" + JSON.stringify(requestBody);
  const cached = getCached(key);

  if (cached) {
    return reply(200, cached);
  }

  const data = await requestJson(
    "https://api.openskin.dev/v1/history",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify(requestBody)
    },
    30000
  );

  setCached(key, data, 30 * 60 * 1000);

  return reply(200, data);
}


    return reply(400, {
      error: "Неизвестное действие"
    });

  } catch (error) {
    return reply(502, {
      error: error.message || "Ошибка сервера"
    });
  }
};
