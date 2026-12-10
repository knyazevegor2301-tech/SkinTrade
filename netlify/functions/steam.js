
exports.handler = async (event) => {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
    "Access-Control-Allow-Methods": "POST, OPTIONS"
  };

  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        error: "Method not allowed"
      })
    };
  }

  try {
    const body = JSON.parse(
      event.isBase64Encoded
        ? Buffer.from(event.body, "base64").toString("utf8")
        : event.body || "{}"
    );

    const action = body.action || "history";

    if (!body.item || typeof body.item !== "string") {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error: "Invalid item"
        })
      };
    }

    let url;
    let options;

    if (action === "price") {
      url =
        "https://api.openskin.dev/v1/prices/steam?item=" +
        encodeURIComponent(body.item);

      options = {
        method: "GET",
        headers: {
          "Accept": "application/json"
        }
      };

    } else if (action === "history") {

      if (
        !body.from ||
        !body.to ||
        body.marketplace !== "steam"
      ) {
        return {
          statusCode: 400,
          headers,
          body: JSON.stringify({
            error: "Invalid history request"
          })
        };
      }

      url = "https://api.openskin.dev/v1/history";

      options = {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify(body)
      };

    } else {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error: "Unknown action"
        })
      };
    }

    const upstream = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(30000)
    });

    const result = await upstream.text();

    return {
      statusCode: upstream.status,
      headers: {
        ...headers,
        "Content-Type":
          upstream.headers.get("Content-Type") ||
          "application/json"
      },
      body: result
    };

  } catch (error) {
    return {
      statusCode: 502,
      headers,
      body: JSON.stringify({
        error: "OpenSkin request failed",
        details: error.message
      })
    };
  }
};
