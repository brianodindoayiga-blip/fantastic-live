exports.handler = async (event) => {
  try {
    const payload = JSON.parse(event.body || "{}");
    console.log("M-Pesa Callback:", JSON.stringify(payload));
  } catch (_) {}
  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }),
  };
};
