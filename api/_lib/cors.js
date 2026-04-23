export function getCorsHeaders(req) {
  const origin = req.headers.origin || '';

  // Allow localhost development origins automatically
  if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
    return {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Credentials': 'true',
    };
  }

  // Production allowed origins
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS || 'https://the-brain.app'
  ).split(',');
  const allowed = allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
  return {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Credentials': 'true',
  };
}
