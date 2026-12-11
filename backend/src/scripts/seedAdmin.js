require("dotenv").config();

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/User");
const connectDatabase = require("../config/database");
let seedInProgress = false;

const getSeedCredentials = () => {
  const name = process.env.INITIAL_ADMIN_NAME?.trim();
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error("Initial Admin credentials are not fully configured");
  }

  if (password.length < 8) {
    throw new Error("Initial Admin password does not meet the minimum length");
  }

  return { name, email, password };
};

const seedAdmin = async ({ UserModel = User, hashPassword = bcrypt.hash } = {}) => {
  if (seedInProgress) {
    throw new Error("An Admin seed is already in progress");
  }

  seedInProgress = true;

  try {
    const { name, email, password } = getSeedCredentials();
    const existingAdmin = await UserModel.exists({ role: "Admin" });

    if (existingAdmin) {
      throw new Error("An Admin account already exists");
    }

    const existingUser = await UserModel.exists({ email });

    if (existingUser) {
      throw new Error("A user with the configured Admin email already exists");
    }

    const passwordHash = await hashPassword(password, 12);

    await UserModel.create({
      name,
      email,
      passwordHash,
      role: "Admin",
      isActive: true,
    });
  } finally {
    seedInProgress = false;
  }
};

const run = async ({
  connect = connectDatabase,
  disconnect = () => mongoose.disconnect(),
  seed = seedAdmin,
} = {}) => {
  let failed = false;

  try {
    await connect();
    await seed();
    console.log("Initial Admin account created");
  } catch (error) {
    failed = true;
    console.error("Initial Admin seed failed");
  }

  try {
    await disconnect();
  } catch (error) {
    failed = true;
    console.error("Initial Admin cleanup failed");
  }

  if (failed) {
    process.exitCode = 1;
  }
};

if (require.main === module) {
  run();
}

module.exports = {
  seedAdmin,
  run,
};
