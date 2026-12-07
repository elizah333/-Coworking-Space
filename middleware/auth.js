const jwt = require('jsonwebtoken');
const User = require('../models/User');

async function requireAuth(req, res, next) {
  const authorization = req.get('Authorization') ?? '';
  const token = authorization.match(/^Bearer (\S+)$/i)?.[1];

  if (!token) {
    return res.status(401).json({ message: 'Token saknas' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
  } catch {
    return res.status(401).json({ message: 'ogiltig eller utgången  token' });
  }

  try {
    const user = await User.findById(payload.sub).select('username role');

    if (!user) {
      return res.status(401).json({ message: 'Användaren finns inte längre' });
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'Admin') {
    return res.status(403).json({ message: 'Adminbehörigheter krävs' });
  }
  next();
}

module.exports = { requireAuth, requireAdmin };
