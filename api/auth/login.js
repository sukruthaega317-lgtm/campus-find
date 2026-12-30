import handler from '../index.js';

export default function login(req, res) {
  const qs = req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
  req.url = `/api/auth/login${qs}`;
  return handler(req, res);
}
