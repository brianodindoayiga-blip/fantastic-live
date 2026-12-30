exports.handler = async (event) => {
  try {
    const body = JSON.parse(event.body || '{}');
    const callback = body?.Body?.stkCallback;

    if (callback) {
      console.log('M-Pesa STK Callback:', JSON.stringify({
        MerchantRequestID: callback.MerchantRequestID,
        CheckoutRequestID: callback.CheckoutRequestID,
        ResultCode: callback.ResultCode,
        ResultDesc: callback.ResultDesc,
        Metadata: callback.CallbackMetadata?.Item || []
      }));
    }

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ResultCode: 0, ResultDesc: 'Accepted' })
    };
  } catch (err) {
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ResultCode: 0, ResultDesc: 'Accepted' })
    };
  }
};
