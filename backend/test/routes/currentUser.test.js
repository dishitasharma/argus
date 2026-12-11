const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const app = require("../../src/app");
const User = require("../../src/models/User");
const { signToken } = require("../../src/utils/jwt");

const testSecret = "stage4-test-secret-that-is-long-enough-123";
process.env.JWT_SECRET = testSecret;

const originalFindById = User.findById;
let server;
let port;

const requestCurrentUser = (authorization) => new Promise((resolve, reject) => {
  const headers = authorization ? { Authorization: authorization } : {};
  const request = http.request({
    host: "127.0.0.1",
    port,
    path: "/api/auth/me",
    method: "GET",
    headers,
  }, (response) => {
    let body = "";

    response.setEncoding("utf8");
    response.on("data", (chunk) => { body += chunk; });
    response.on("end", () => resolve({
      statusCode: response.statusCode,
      body: JSON.parse(body),
    }));
  });

  request.on("error", reject);
  request.end();
});

const tokenFor = (subject, options = {}) => jwt.sign({}, testSecret, {
  subject,
  algorithm: "HS256",
  ...options,
});

test.before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});

test.after(async () => {
  User.findById = originalFindById;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("rejects a request without a token", async () => {
  const response = await requestCurrentUser();

  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, { success: false, message: "Authentication required" });
});

test("rejects invalid and expired tokens", async (t) => {
  await t.test("invalid token", async () => {
    const response = await requestCurrentUser("Bearer not-a-valid-token");

    assert.equal(response.statusCode, 401);
  });

  await t.test("expired token", async () => {
    const expiredToken = tokenFor("507f1f77bcf86cd799439011", { expiresIn: "-1s" });
    const response = await requestCurrentUser(`Bearer ${expiredToken}`);

    assert.equal(response.statusCode, 401);
  });
});

test("rejects deleted and inactive users", async (t) => {
  await t.test("deleted user", async () => {
    User.findById = () => ({ select: async () => null });
    const response = await requestCurrentUser(`Bearer ${signToken("507f1f77bcf86cd799439011")}`);

    assert.equal(response.statusCode, 401);
  });

  await t.test("inactive user", async () => {
    User.findById = () => ({ select: async () => ({ isActive: false }) });
    const response = await requestCurrentUser(`Bearer ${signToken("507f1f77bcf86cd799439011")}`);

    assert.equal(response.statusCode, 401);
  });
});

for (const role of ["Admin", "Engineer", "Viewer"]) {
  test(`returns a sanitized current user for ${role}`, async () => {
    const user = {
      _id: "507f1f77bcf86cd799439011",
      name: "Demo User",
      email: "demo@example.com",
      role,
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
      passwordHash: "never-return-this",
      internalSecret: "never-return-this-either",
    };
    User.findById = () => ({ select: async () => user });

    const response = await requestCurrentUser(`Bearer ${signToken(user._id)}`);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, {
      success: true,
      message: "Current user retrieved",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role,
          isActive: true,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      },
    });
    assert.equal(Object.prototype.hasOwnProperty.call(response.body.data.user, "passwordHash"), false);
    assert.equal(Object.prototype.hasOwnProperty.call(response.body.data.user, "internalSecret"), false);
  });
}
