import handler from './index.js';

export default function health(req, res) {
  req.url = '/api/health';
  return handler(req, res);
}
