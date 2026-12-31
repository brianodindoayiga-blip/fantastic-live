const getTimestamp = () => {
  const now = new Date();
  const nairobiTime = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  const year = nairobiTime.getUTCFullYear();
  const month = String(nairobiTime.getUTCMonth() + 1).padStart(2, "0");
  const day = String(nairobiTime.getUTCDate()).padStart(2, "0");
  const hours = String(nairobiTime.getUTCHours()).padStart(2, "0");
  const minutes = String(nairobiTime.getUTCMinutes()).padStart(2, "0");
  const seconds = String(nairobiTime.getUTCSeconds()).padStart(2, "0");
  return `${year}${month}${day}${hours}${minutes}${seconds}`;
};

const formatPhoneNumber = (rawPhone) => {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.startsWith("254") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `254${digits.slice(1)}`;
  if ((digits.startsWith("7") || digits.startsWith("1")) && digits.length === 9) {
    return `254${digits}`;
  }
  return null;
};

exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ error: "Method Not Allowed" }),
    };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const phone = formatPhoneNumber(body.phone || body.phoneNumber);
    const amount = Math.max(1, Math.round(Number(body.amount || 99)));
    const accountReference = String(body.accountReference || "Fantastic").slice(0, 12);

    if (!phone) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error: "Invalid phone number. Use 07XXXXXXXX or 2547XXXXXXXX.",
        }),
      };
    }

    const consumerKey = "smBN0i2BwC4HPzkJBzl3Tpe2YYhU4EYKr1eQCmZwfS5QGveA";
    const consumerSecret = "cmF88DAHIaAOJkfdKlVWGG2oKNXu5FSV7tc18KeJHtnMRGDkELG44DajHtJFfshR";
    const passkey = "d9baf3683c103ec1452ab79525cd7e7788ac19c385e394cf47b39d59debd01e5";
    const businessShortCode = "7037939";
    const tillNumber = "7551537";
    const callbackUrl = "https://fantastic.co.ke/.netlify/functions/mpesa-callback";
    const baseUrl = "https://api.safaricom.co.ke";

    const authString = Buffer.from(`${consumerKey}:${consumerSecret}`).toString("base64");
    const tokenRes = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      {
        method: "GET",
        headers: {
          Authorization: `Basic ${authString}`,
        },
      }
    );

    const tokenText = await tokenRes.text();
    let tokenData = {};
    try {
      tokenData = JSON.parse(tokenText);
    } catch (_) {
      tokenData = { raw: tokenText };
    }

    if (!tokenRes.ok || !tokenData.access_token) {
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          error:
            tokenData.errorMessage ||
            tokenData.error_description ||
            "Safaricom Auth Failed (" + tokenRes.status + ")",
        }),
      };
    }

    const timestamp = getTimestamp();
    const password = Buffer.from(
      `${businessShortCode}${passkey}${timestamp}`
    ).toString("base64");

    const stkPayload = {
      BusinessShortCode: businessShortCode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: "CustomerBuyGoodsOnline",
      Amount: amount,
      PartyA: phone,
      PartyB: tillNumber,
      PhoneNumber: phone,
      CallBackURL: callbackUrl,
      AccountReference: accountReference,
      TransactionDesc: "Unlock Video Match",
    };

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(stkPayload),
    });

    const stkText = await stkRes.text();
    let stkData = {};
    try {
      stkData = JSON.parse(stkText);
    } catch (_) {
      stkData = { raw: stkText };
    }

    if (!stkRes.ok || stkData.ResponseCode !== "0") {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error:
            stkData.errorMessage ||
            stkData.ResponseDescription ||
            "Safaricom Rejected STK (" + stkRes.status + ")",
        }),
      };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        message: stkData.CustomerMessage || "STK Push sent! Enter your M-Pesa PIN.",
        checkoutRequestID: stkData.CheckoutRequestID,
      }),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: err.message || "Server error sending STK Push",
      }),
    };
  }
};
