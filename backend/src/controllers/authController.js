const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { signToken } = require("../utils/jwt");
const sanitizeUser = require("../utils/sanitizeUser");

const register = async (req, res, next) => {
  const { name, email, password } = req.body;

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: "Engineer",
      isActive: true,
    });

    return res.status(201).json({
      success: true,
      message: "Registration successful",
      data: {
        user: sanitizeUser(user),
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    return next(error);
  }
};

const login = async (req, res, next) => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "This account is inactive",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        token: signToken(user._id),
        user: sanitizeUser(user),
      },
    });
  } catch (error) {
    return next(error);
  }
};

const getCurrentUser = (req, res) => res.status(200).json({
  success: true,
  message: "Current user retrieved",
  data: {
    user: sanitizeUser(req.user),
  },
});

module.exports = {
  register,
  login,
  getCurrentUser,
};
