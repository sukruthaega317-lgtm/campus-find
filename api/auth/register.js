import handler from '../index.js';

export default function register(req, res) {
  const qs = req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  req.url = `/api/auth/register${qs}`;
  return handler(req, res);
}
