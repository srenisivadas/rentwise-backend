const jwt = require("jsonwebtoken");

function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = {
      _id: decoded.sub,
      role: decoded.role,
    };
    return next();
  } catch (e) {
    return res.status(403).json({ message: "Invalid or expired access token." });
  }
}

module.exports = { auth };

