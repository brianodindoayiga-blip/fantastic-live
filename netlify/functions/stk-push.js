const https = require('https');

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode, data: JSON.parse(body) });
        } catch (e) {
          resolve({ statusCode: res.statusCode, data: body });
        }
      });
    });
    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

function getTimestamp() {
  const now = new Date();
  const nairobi = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  return nairobi.toISOString().replace(/[-T:.Z]/g, '').slice(0, 14);
}

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json'
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    const { phone, amount, accountReference } = JSON.parse(event.body || '{}');
    if (!phone || !amount) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: 'Phone and amount are required.' }) };
    }

    const env = (process.env.MPESA_ENV || 'production').trim().toLowerCase();
    const host = env === 'production' ? 'api.safaricom.co.ke' : 'sandbox.safaricom.co.ke';

    const consumerKey = (process.env.MPESA_CONSUMER_KEY || '').trim();
    const consumerSecret = (process.env.MPESA_CONSUMER_SECRET || '').trim();
    const passkey = (process.env.MPESA_PASSKEY || '').trim();
    const shortcode = (process.env.MPESA_SHORTCODE || '7037939').trim();
    const tillNumber = (process.env.MPESA_TILL_NUMBER || '7551537').trim();
    const callbackUrl = (process.env.MPESA_CALLBACK_URL || 'https://fantastic.co.ke/.netlify/functions/mpesa-callback').trim();

    if (!consumerKey || !consumerSecret || !passkey) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ error: 'Missing M-Pesa Daraja credentials in Netlify environment variables.' })
      };
    }

    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const tokenRes = await makeRequest({
      hostname: host,
      path: '/oauth/v1/generate?grant_type=client_credentials',
      method: 'GET',
      headers: { Authorization: `Basic ${auth}` }
    });

    const accessToken = tokenRes.data && tokenRes.data.access_token;
    if (!accessToken) {
      return {
        statusCode: 401,
        headers,
        body: JSON.stringify({ error: 'Invalid Access Token from Safaricom Daraja', details: tokenRes.data })
      };
    }

    const timestamp = getTimestamp();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    const stkPayload = JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerBuyGoodsOnline',
      Amount: Math.round(Number(amount)),
      PartyA: phone,
      PartyB: tillNumber,
      PhoneNumber: phone,
      CallBackURL: callbackUrl,
      AccountReference: accountReference || 'FantasticMatch',
      TransactionDesc: 'Fantastic Video Match'
    });

    const stkRes = await makeRequest(
      {
        hostname: host,
        path: '/mpesa/stkpush/v1/processrequest',
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(stkPayload)
        }
      },
      stkPayload
    );

    return {
      statusCode: stkRes.statusCode || 200,
      headers,
      body: JSON.stringify(stkRes.data)
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ error: err.message })
    };
  }
};
