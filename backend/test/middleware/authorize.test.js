const assert = require("node:assert/strict");
const test = require("node:test");
const authorizeRoles = require("../../src/middleware/authorize");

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

for (const role of ["Admin", "Engineer", "Viewer"]) {
  test(`allows an authenticated ${role}`, () => {
    const req = { user: { role } };
    const res = createResponse();
    let nextCalled = false;

    authorizeRoles(role)(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
  });
}

test("rejects unauthenticated requests with 401", () => {
  const res = createResponse();

  authorizeRoles("Admin")({}, res, () => {});

  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { success: false, message: "Authentication required" });
});

test("rejects forbidden roles with 403", () => {
  const res = createResponse();

  authorizeRoles("Admin")({ user: { role: "Viewer" } }, res, () => {});

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.success, false);
});

test("does not allow a user to escalate by supplying another role", () => {
  const req = { user: { role: "Engineer", requestedRole: "Admin" } };
  const res = createResponse();

  authorizeRoles("Admin")(req, res, () => {});

  assert.equal(res.statusCode, 403);
});
