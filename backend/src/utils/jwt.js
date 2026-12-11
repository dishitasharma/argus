const jwt = require("jsonwebtoken");

const JWT_ALGORITHM = "HS256";
const MIN_SECRET_LENGTH = 32;

const getJwtConfig = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }

  return {
    secret,
    expiresIn: process.env.JWT_EXPIRES_IN || "15m",
  };
};

const signToken = (userId) => {
  if (!userId) {
    throw new TypeError("A user ID is required to sign a token");
  }

  const { secret, expiresIn } = getJwtConfig();

  return jwt.sign({}, secret, {
    algorithm: JWT_ALGORITHM,
    expiresIn,
    subject: String(userId),
  });
};

const verifyToken = (token) => {
  if (!token || typeof token !== "string") {
    throw new TypeError("A token is required for verification");
  }

  const { secret } = getJwtConfig();
  const payload = jwt.verify(token, secret, {
    algorithms: [JWT_ALGORITHM],
  });

  if (!payload || typeof payload === "string" || !payload.sub) {
    throw new Error("Token subject is missing");
  }

  return payload;
};

module.exports = {
  signToken,
  verifyToken,
};
