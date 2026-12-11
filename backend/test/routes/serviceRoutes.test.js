const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const app = require("../../src/app");
const Service = require("../../src/models/Service");
const User = require("../../src/models/User");
const { signToken } = require("../../src/utils/jwt");

process.env.JWT_SECRET = "stage5-test-secret-that-is-long-enough-123";

const originalUserFindById = User.findById;
const originalServiceMethods = {
  create: Service.create,
  find: Service.find,
  findOne: Service.findOne,
  findOneAndUpdate: Service.findOneAndUpdate,
};
let currentUser;
let server;
let port;

const request = (method, path, body, token) => new Promise((resolve, reject) => {
  const payload = body ? JSON.stringify(body) : "";
  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(body ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
  };
  const requestOptions = { host: "127.0.0.1", port, path, method, headers };
  const clientRequest = http.request(requestOptions, (response) => {
    let responseBody = "";
    response.setEncoding("utf8");
    response.on("data", (chunk) => { responseBody += chunk; });
    response.on("end", () => resolve({
      statusCode: response.statusCode,
      body: JSON.parse(responseBody),
    }));
  });

  clientRequest.on("error", reject);
  if (payload) clientRequest.write(payload);
  clientRequest.end();
});

const tokenForCurrentUser = () => signToken(currentUser._id);

const serviceFixture = (overrides = {}) => ({
  _id: "507f1f77bcf86cd799439012",
  name: "Checkout API",
  description: "Checkout service",
  ownerId: currentUser._id,
  environments: ["production"],
  criticality: "high",
  status: "operational",
  repositoryUrl: "https://github.com/example/checkout",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  internalSecret: "must-not-return",
  ...overrides,
});

test.before(async () => {
  process.env.JWT_EXPIRES_IN = "15m";
  User.findById = () => ({ select: async () => currentUser });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});

test.after(async () => {
  User.findById = originalUserFindById;
  Object.assign(Service, originalServiceMethods);
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test.beforeEach(() => {
  currentUser = {
    _id: "507f1f77bcf86cd799439011",
    role: "Engineer",
    isActive: true,
  };
});

test("requires authentication for service routes", async () => {
  const response = await request("GET", "/api/services");

  assert.equal(response.statusCode, 401);
});

test("scopes Engineer list queries by owner and excludes archived services", async () => {
  let listFilter;
  Service.find = (filter) => {
    listFilter = filter;
    return { sort: async () => [serviceFixture()] };
  };

  const response = await request("GET", "/api/services", null, tokenForCurrentUser());

  assert.equal(response.statusCode, 200);
  assert.deepEqual(listFilter, {
    status: { $ne: "archived" },
    ownerId: currentUser._id,
  });
  assert.equal(Object.prototype.hasOwnProperty.call(response.body.data.services[0], "internalSecret"), false);
});

test("allows Admin to list all non-archived services", async () => {
  currentUser.role = "Admin";
  let listFilter;
  Service.find = (filter) => {
    listFilter = filter;
    return { sort: async () => [] };
  };

  const response = await request("GET", "/api/services", null, tokenForCurrentUser());

  assert.equal(response.statusCode, 200);
  assert.deepEqual(listFilter, { status: { $ne: "archived" } });
});

test("creates a service with the authenticated owner, ignoring body ownerId", async () => {
  let createdData;
  Service.create = async (data) => {
    createdData = data;
    return serviceFixture(data);
  };

  const response = await request("POST", "/api/services", {
    name: "Checkout API",
    ownerId: "507f1f77bcf86cd799439099",
  }, tokenForCurrentUser());

  assert.equal(response.statusCode, 201);
  assert.equal(createdData.ownerId, currentUser._id);
  assert.notEqual(createdData.ownerId, "507f1f77bcf86cd799439099");
});

test("allows different owners to reuse a service name", async () => {
  Service.create = async (data) => serviceFixture(data);

  const first = await request("POST", "/api/services", { name: "Shared API" }, tokenForCurrentUser());
  currentUser._id = "507f1f77bcf86cd799439013";
  const second = await request("POST", "/api/services", { name: "Shared API" }, tokenForCurrentUser());

  assert.equal(first.statusCode, 201);
  assert.equal(second.statusCode, 201);
});

test("returns 409 for a duplicate service name owned by the same user", async () => {
  Service.create = async () => { throw Object.assign(new Error("duplicate"), { code: 11000 }); };

  const response = await request("POST", "/api/services", { name: "Checkout API" }, tokenForCurrentUser());

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.success, false);
});

test("prevents Viewer mutations and allows Viewer reads only through authentication", async () => {
  currentUser.role = "Viewer";
  const mutation = await request("POST", "/api/services", { name: "Read Only API" }, tokenForCurrentUser());

  assert.equal(mutation.statusCode, 403);
});

test("rejects archived status changes and archives only through the archive route", async () => {
  let updateCalled = false;
  Service.findOneAndUpdate = async () => { updateCalled = true; return serviceFixture({ status: "archived" }); };

  const invalidStatus = await request("PATCH", "/api/services/507f1f77bcf86cd799439012/status", { status: "archived" }, tokenForCurrentUser());
  assert.equal(invalidStatus.statusCode, 400);
  assert.equal(updateCalled, false);

  const archived = await request("PATCH", "/api/services/507f1f77bcf86cd799439012/archive", {}, tokenForCurrentUser());
  assert.equal(archived.statusCode, 200);
  assert.equal(updateCalled, true);
});

test("applies ownership to detail queries", async () => {
  let detailFilter;
  Service.findOne = async (filter) => {
    detailFilter = filter;
    return null;
  };

  const response = await request("GET", "/api/services/507f1f77bcf86cd799439012", null, tokenForCurrentUser());

  assert.equal(response.statusCode, 404);
  assert.deepEqual(detailFilter, { _id: "507f1f77bcf86cd799439012", ownerId: currentUser._id });
});

test("allows an Engineer to update their own service", async () => {
  let updateFilter;
  let updateDocument;
  Service.findOneAndUpdate = async (filter, update) => {
    updateFilter = filter;
    updateDocument = update;
    return serviceFixture({ description: "Updated checkout service" });
  };

  const response = await request(
    "PATCH",
    "/api/services/507f1f77bcf86cd799439012",
    { description: "Updated checkout service" },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
  assert.equal(updateFilter.ownerId, currentUser._id);
  assert.deepEqual(updateDocument, { $set: { description: "Updated checkout service" } });
});

test("prevents an Engineer from updating another owner's service", async () => {
  let updateFilter;
  Service.findOneAndUpdate = async (filter) => {
    updateFilter = filter;
    return null;
  };

  const response = await request(
    "PATCH",
    "/api/services/507f1f77bcf86cd799439012",
    { description: "Unauthorized update" },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 404);
  assert.equal(updateFilter.ownerId, currentUser._id);
});

test("allows a Viewer to retrieve their service but not mutate it", async () => {
  currentUser.role = "Viewer";
  Service.findOne = async () => serviceFixture({ ownerId: currentUser._id });

  const detail = await request(
    "GET",
    "/api/services/507f1f77bcf86cd799439012",
    null,
    tokenForCurrentUser()
  );
  const mutation = await request(
    "PATCH",
    "/api/services/507f1f77bcf86cd799439012",
    { description: "Viewer update" },
    tokenForCurrentUser()
  );

  assert.equal(detail.statusCode, 200);
  assert.equal(mutation.statusCode, 403);
});

test("allows an Admin to retrieve and update another owner's service", async () => {
  currentUser.role = "Admin";
  const otherOwnerId = "507f1f77bcf86cd799439013";
  let detailFilter;
  let updateFilter;
  Service.findOne = async (filter) => {
    detailFilter = filter;
    return serviceFixture({ ownerId: otherOwnerId });
  };
  Service.findOneAndUpdate = async (filter) => {
    updateFilter = filter;
    return serviceFixture({ ownerId: otherOwnerId, description: "Admin update" });
  };

  const detail = await request(
    "GET",
    "/api/services/507f1f77bcf86cd799439012",
    null,
    tokenForCurrentUser()
  );
  const update = await request(
    "PATCH",
    "/api/services/507f1f77bcf86cd799439012",
    { description: "Admin update" },
    tokenForCurrentUser()
  );

  assert.equal(detail.statusCode, 200);
  assert.equal(update.statusCode, 200);
  assert.deepEqual(detailFilter, { _id: "507f1f77bcf86cd799439012" });
  assert.deepEqual(updateFilter, { _id: "507f1f77bcf86cd799439012", status: { $ne: "archived" } });
});

test("allows valid service status changes", async () => {
  let updateFilter;
  Service.findOneAndUpdate = async (filter) => {
    updateFilter = filter;
    return serviceFixture({ status: "degraded" });
  };

  const response = await request(
    "PATCH",
    "/api/services/507f1f77bcf86cd799439012/status",
    { status: "degraded" },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.data.service.status, "degraded");
  assert.equal(updateFilter.ownerId, currentUser._id);
});

test("returns structured 400 responses for invalid IDs and fields", async () => {
  const invalidId = await request(
    "GET",
    "/api/services/not-an-object-id",
    null,
    tokenForCurrentUser()
  );
  const invalidField = await request(
    "POST",
    "/api/services",
    { name: "x", repositoryUrl: "not-a-url" },
    tokenForCurrentUser()
  );

  assert.equal(invalidId.statusCode, 400);
  assert.equal(invalidId.body.success, false);
  assert.equal(invalidId.body.message, "Validation failed");
  assert.equal(invalidField.statusCode, 400);
  assert.equal(invalidField.body.success, false);
  assert.equal(invalidField.body.message, "Validation failed");
  assert.ok(Array.isArray(invalidField.body.errors));
});

test("normal service lists exclude archived records", async () => {
  let listFilter;
  Service.find = (filter) => {
    listFilter = filter;
    return { sort: async () => [serviceFixture({ status: "operational" })] };
  };

  const response = await request("GET", "/api/services", null, tokenForCurrentUser());

  assert.equal(response.statusCode, 200);
  assert.deepEqual(listFilter.status, { $ne: "archived" });
  assert.equal(response.body.data.services.every((service) => service.status !== "archived"), true);
});
