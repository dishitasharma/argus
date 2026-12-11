const assert = require("node:assert/strict");
const test = require("node:test");
const jwt = require("jsonwebtoken");
const User = require("../../src/models/User");
const authenticate = require("../../src/middleware/authenticate");

const testSecret = "stage3-test-secret-that-is-long-enough-123";
process.env.JWT_SECRET = testSecret;

const originalFindById = User.findById;

const createResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

const createRequest = (authorization) => ({
  get: (headerName) => headerName === "Authorization" ? authorization : undefined,
});

const tokenFor = (subject, options = {}) => jwt.sign({}, testSecret, {
  subject,
  algorithm: "HS256",
  ...options,
});

test.afterEach(() => {
  User.findById = originalFindById;
});

test("authenticates a valid active user and attaches it to req.user", async () => {
  const user = { _id: "507f1f77bcf86cd799439011", role: "Engineer", isActive: true };
  User.findById = () => ({ select: async () => user });
  const req = createRequest(`Bearer ${tokenFor(user._id)}`);
  const res = createResponse();
  let nextCalled = false;

  await authenticate(req, res, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(req.user, user);
  assert.equal(res.statusCode, 200);
});

test("rejects a missing Authorization header", async () => {
  const req = createRequest(undefined);
  const res = createResponse();

  await authenticate(req, res, () => {});

  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { success: false, message: "Authentication required" });
});

test("rejects malformed Bearer headers", async () => {
  const req = createRequest("Basic not-a-bearer-token");
  const res = createResponse();

  await authenticate(req, res, () => {});

  assert.equal(res.statusCode, 401);
});

test("rejects expired tokens", async () => {
  const req = createRequest(`Bearer ${tokenFor("507f1f77bcf86cd799439011", { expiresIn: "-1s" })}`);
  const res = createResponse();

  await authenticate(req, res, () => {});

  assert.equal(res.statusCode, 401);
});

test("rejects invalid user IDs and deleted users", async (t) => {
  await t.test("invalid user ID", async () => {
    let findByIdCalled = false;
    User.findById = () => { findByIdCalled = true; };
    const res = createResponse();

    await authenticate(createRequest(`Bearer ${tokenFor("not-an-object-id")}`), res, () => {});

    assert.equal(res.statusCode, 401);
    assert.equal(findByIdCalled, false);
  });

  await t.test("deleted user", async () => {
    User.findById = () => ({ select: async () => null });
    const res = createResponse();

    await authenticate(createRequest(`Bearer ${tokenFor("507f1f77bcf86cd799439011")}`), res, () => {});

    assert.equal(res.statusCode, 401);
  });
});

test("rejects inactive users", async () => {
  User.findById = () => ({ select: async () => ({ isActive: false }) });
  const res = createResponse();

  await authenticate(createRequest(`Bearer ${tokenFor("507f1f77bcf86cd799439011")}`), res, () => {});

  assert.equal(res.statusCode, 401);
});

test("passes unexpected database errors to next", async () => {
  const databaseError = new Error("database unavailable");
  User.findById = () => ({ select: async () => { throw databaseError; } });
  const res = createResponse();
  let nextError;

  await authenticate(
    createRequest(`Bearer ${tokenFor("507f1f77bcf86cd799439011")}`),
    res,
    (error) => { nextError = error; }
  );

  assert.equal(nextError, databaseError);
  assert.equal(res.statusCode, 200);
});
