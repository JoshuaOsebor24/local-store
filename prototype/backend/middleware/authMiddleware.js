// Authentication middleware
// - Verifies a Bearer JWT on incoming requests
// - Attaches decoded user payload to `req.user` when valid
const jwt = require("jsonwebtoken");
const { sendError } = require("../utils/apiResponse");

const authMiddleware = (req, res, next) => {
  try {
    // Expect Authorization header in format: "Bearer <token>"
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return sendError(res, 401, "Not authenticated", {
        message: "Not authenticated",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return sendError(res, 401, "Not authenticated", {
        message: "Not authenticated",
      });
    }

    // Verify token using the JWT secret from environment
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Make user info available to downstream handlers
    req.user = decoded;

    next();
  } catch (error) {
    // Any error -> unauthorized (invalid or expired token)
    return sendError(res, 401, "Not authenticated", {
      message: "Not authenticated",
    });
  }
};

module.exports = authMiddleware;
