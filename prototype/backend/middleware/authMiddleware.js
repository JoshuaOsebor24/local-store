// Authentication middleware
// - Verifies a Bearer JWT on incoming requests
// - Attaches decoded user payload to `req.user` when valid
const jwt = require("jsonwebtoken");

const authMiddleware = (req, res, next) => {
  try {
    // Expect Authorization header in format: "Bearer <token>"
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        message: "No token provided",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Invalid token format",
      });
    }

    // Verify token using the JWT secret from environment
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Make user info available to downstream handlers
    req.user = decoded;

    next();
  } catch (error) {
    // Any error -> unauthorized (invalid or expired token)
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }
};

module.exports = authMiddleware;