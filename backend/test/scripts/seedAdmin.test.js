const assert = require("node:assert/strict");
const test = require("node:test");
const { seedAdmin, run } = require("../../src/scripts/seedAdmin");

const originalCredentials = {
  name: process.env.INITIAL_ADMIN_NAME,
  email: process.env.INITIAL_ADMIN_EMAIL,
  password: process.env.INITIAL_ADMIN_PASSWORD,
};
const originalExitCode = process.exitCode;

const setCredentials = () => {
  process.env.INITIAL_ADMIN_NAME = "Argus Administrator";
  process.env.INITIAL_ADMIN_EMAIL = "admin@example.com";
  process.env.INITIAL_ADMIN_PASSWORD = "strong-admin-password";
};

const restoreCredentials = () => {
  for (const [key, value] of Object.entries({
    INITIAL_ADMIN_NAME: originalCredentials.name,
    INITIAL_ADMIN_EMAIL: originalCredentials.email,
    INITIAL_ADMIN_PASSWORD: originalCredentials.password,
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

test.afterEach(() => {
  restoreCredentials();
  process.exitCode = originalExitCode;
});

test("rejects missing Admin seed configuration", async () => {
  delete process.env.INITIAL_ADMIN_NAME;
  delete process.env.INITIAL_ADMIN_EMAIL;
  delete process.env.INITIAL_ADMIN_PASSWORD;

  await assert.rejects(
    seedAdmin({ UserModel: { exists: async () => null } }),
    /not fully configured/
  );
});

test("rejects a whitespace-only Admin name", async () => {
  setCredentials();
  process.env.INITIAL_ADMIN_NAME = "   ";

  await assert.rejects(
    seedAdmin({ UserModel: { exists: async () => null } }),
    /not fully configured/
  );
});

test("refuses to create a second Admin", async () => {
  setCredentials();

  await assert.rejects(
    seedAdmin({ UserModel: { exists: async () => ({ _id: "existing-admin" }) } }),
    /already exists/
  );
});

test("does not modify an existing non-Admin with the configured email", async () => {
  setCredentials();
  let createCalled = false;

  await assert.rejects(
    seedAdmin({
      UserModel: {
        exists: async (query) => query.email ? { _id: "existing-engineer" } : null,
        create: async () => { createCalled = true; },
      },
    }),
    /configured Admin email already exists/
  );

  assert.equal(createCalled, false);
});

test("hashes the configured password and creates an active Admin", async () => {
  setCredentials();
  let createdUser;
  let hashedPassword;

  await seedAdmin({
    UserModel: {
      exists: async () => null,
      create: async (user) => { createdUser = user; return user; },
    },
    hashPassword: async (password, rounds) => {
      hashedPassword = { password, rounds };
      return "hashed-password";
    },
  });

  assert.deepEqual(hashedPassword, { password: "strong-admin-password", rounds: 12 });
  assert.deepEqual(createdUser, {
    name: "Argus Administrator",
    email: "admin@example.com",
    passwordHash: "hashed-password",
    role: "Admin",
    isActive: true,
  });
});

test("closes the database connection after a successful seed run", async () => {
  let connected = false;
  let disconnected = false;

  await run({
    connect: async () => { connected = true; },
    disconnect: async () => { disconnected = true; },
    seed: async () => {},
  });

  assert.equal(connected, true);
  assert.equal(disconnected, true);
});

test("prevents concurrent seed attempts in the same process", async () => {
  setCredentials();
  let releaseFirstCheck;
  const firstCheck = new Promise((resolve) => { releaseFirstCheck = resolve; });
  let existsCalls = 0;
  const UserModel = {
    exists: async () => {
      existsCalls += 1;
      if (existsCalls === 1) await firstCheck;
      return null;
    },
    create: async () => {},
  };

  const firstSeed = seedAdmin({ UserModel, hashPassword: async () => "hash" });
  await new Promise((resolve) => setImmediate(resolve));

  await assert.rejects(
    seedAdmin({ UserModel }),
    /seed is already in progress/
  );

  releaseFirstCheck();
  await firstSeed;
});

test("cleans up after connection and seeding failures", async () => {
  let disconnectedAfterConnectionFailure = false;
  process.exitCode = undefined;
  await run({
    connect: async () => { throw new Error("connection failed"); },
    disconnect: async () => { disconnectedAfterConnectionFailure = true; },
  });
  assert.equal(disconnectedAfterConnectionFailure, true);
  assert.equal(process.exitCode, 1);

  let disconnectedAfterSeedFailure = false;
  process.exitCode = undefined;
  await run({
    connect: async () => {},
    seed: async () => { throw new Error("seed failed"); },
    disconnect: async () => { disconnectedAfterSeedFailure = true; },
  });
  assert.equal(disconnectedAfterSeedFailure, true);
  assert.equal(process.exitCode, 1);
});

test("sets exit code when database disconnect fails", async () => {
  process.exitCode = undefined;

  await run({
    connect: async () => {},
    seed: async () => {},
    disconnect: async () => { throw new Error("disconnect failed"); },
  });

  assert.equal(process.exitCode, 1);
});
