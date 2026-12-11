const mongoose = require("mongoose");
const User = require("../models/User");
const { verifyToken } = require("../utils/jwt");

const authenticationError = (res) => res.status(401).json({
  success: false,
  message: "Authentication required",
});

const extractBearerToken = (authorizationHeader) => {
  if (typeof authorizationHeader !== "string") {
    return null;
  }

  const [scheme, token, ...extraParts] = authorizationHeader.trim().split(/\s+/);

  if (scheme !== "Bearer" || !token || extraParts.length > 0) {
    return null;
  }

  return token;
};

const authenticate = async (req, res, next) => {
  const token = extractBearerToken(req.get("Authorization"));

  if (!token) {
    return authenticationError(res);
  }

  let payload;

  try {
    payload = verifyToken(token);
  } catch (error) {
    return authenticationError(res);
  }

  if (!mongoose.Types.ObjectId.isValid(payload.sub)) {
    return authenticationError(res);
  }

  try {
    const user = await User.findById(payload.sub).select("-passwordHash");

    if (!user || !user.isActive) {
      return authenticationError(res);
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = authenticate;
