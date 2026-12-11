const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const app = require("../../src/app");
const Deployment = require("../../src/models/Deployment");
const Service = require("../../src/models/Service");
const User = require("../../src/models/User");
const { signToken } = require("../../src/utils/jwt");
const Incident = require("../../src/models/Incident");
const originalIncidentFind = Incident.find;

process.env.JWT_SECRET = "stage6-test-secret-that-is-long-enough-123";

const originalUserFindById = User.findById;
const originalServiceFindOne = Service.findOne;
const originalDeploymentMethods = {
  create: Deployment.create,
  find: Deployment.find,
  findOne: Deployment.findOne,
  findOneAndUpdate: Deployment.findOneAndUpdate,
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
  const clientRequest = http.request({ host: "127.0.0.1", port, path, method, headers }, (response) => {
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
  ownerId: currentUser._id,
  status: "operational",
  ...overrides,
});

const deploymentFixture = (overrides = {}) => ({
  _id: "507f1f77bcf86cd799439013",
  serviceId: "507f1f77bcf86cd799439012",
  ownerId: currentUser._id,
  initiatedBy: currentUser._id,
  version: "v1.2.3",
  environment: "staging",
  status: "planned",
  releaseNotes: "Release notes",
  commitSha: "abcdef1234567",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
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
  Service.findOne = originalServiceFindOne;
  Object.assign(Deployment, originalDeploymentMethods);
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  Incident.find = originalIncidentFind;
});

test.beforeEach(() => {
  currentUser = {
    _id: "507f1f77bcf86cd799439011",
    role: "Engineer",
    isActive: true,
  };
});

test("requires authentication for deployment operations", async () => {
  const responses = await Promise.all([
    request("GET", "/api/deployments"),
    request("POST", "/api/deployments", { serviceId: "507f1f77bcf86cd799439012", version: "v1", environment: "staging" }),
    request("GET", "/api/deployments/507f1f77bcf86cd799439013"),
    request("PATCH", "/api/deployments/507f1f77bcf86cd799439013/status", { status: "in_progress" }),
  ]);

  assert.deepEqual(responses.map((response) => response.statusCode), [401, 401, 401, 401]);
});

test("Engineer creates a deployment only for an owned service", async () => {
  let serviceFilter;
  let createdData;
  Service.findOne = async (filter) => {
    serviceFilter = filter;
    return serviceFixture();
  };
  Deployment.create = async (data) => {
    createdData = data;
    return deploymentFixture(data);
  };

  const response = await request(
    "POST",
    "/api/deployments",
    {
      serviceId: "507f1f77bcf86cd799439012",
      version: "v1.2.3",
      environment: "staging",
      ownerId: "507f1f77bcf86cd799439099",
      initiatedBy: "507f1f77bcf86cd799439099",
    },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 201);
  assert.deepEqual(serviceFilter, {
    _id: "507f1f77bcf86cd799439012",
    status: { $ne: "archived" },
    ownerId: currentUser._id,
  });
  assert.equal(createdData.ownerId, currentUser._id);
  assert.equal(createdData.initiatedBy, currentUser._id);
});

test("Engineer cannot create a deployment for another owner's service", async () => {
  let serviceFilter;
  Service.findOne = async (filter) => {
    serviceFilter = filter;
    return null;
  };

  const response = await request(
    "POST",
    "/api/deployments",
    { serviceId: "507f1f77bcf86cd799439012", version: "v1", environment: "production" },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 404);
  assert.equal(serviceFilter.ownerId, currentUser._id);
});

test("Admin can access deployments across owners", async () => {
  currentUser.role = "Admin";
  let listFilter;
  let detailFilter;
  Deployment.find = (filter) => {
    listFilter = filter;
    return { sort: async () => [deploymentFixture({ ownerId: "507f1f77bcf86cd799439099" })] };
  };
  Deployment.findOne = async (filter) => {
    detailFilter = filter;
    return deploymentFixture({ ownerId: "507f1f77bcf86cd799439099" });
  };

  const list = await request("GET", "/api/deployments", null, tokenForCurrentUser());
  const detail = await request("GET", "/api/deployments/507f1f77bcf86cd799439013", null, tokenForCurrentUser());

  assert.equal(list.statusCode, 200);
  assert.equal(detail.statusCode, 200);
  assert.deepEqual(listFilter, {});
  assert.deepEqual(detailFilter, { _id: "507f1f77bcf86cd799439013" });
});

test("Viewer can read but cannot create or change deployment status", async () => {
  currentUser.role = "Viewer";
  Deployment.find = () => ({ sort: async () => [deploymentFixture()] });
  Deployment.findOne = async () => deploymentFixture();

  const list = await request("GET", "/api/deployments", null, tokenForCurrentUser());
  const detail = await request("GET", "/api/deployments/507f1f77bcf86cd799439013", null, tokenForCurrentUser());
  const create = await request("POST", "/api/deployments", { serviceId: "507f1f77bcf86cd799439012", version: "v1", environment: "staging" }, tokenForCurrentUser());
  const status = await request("PATCH", "/api/deployments/507f1f77bcf86cd799439013/status", { status: "in_progress" }, tokenForCurrentUser());

  assert.equal(list.statusCode, 200);
  assert.equal(detail.statusCode, 200);
  assert.equal(create.statusCode, 403);
  assert.equal(status.statusCode, 403);
});

test("rejects missing and archived service references", async () => {
  const serviceFilters = [];
  Service.findOne = async (filter) => {
    serviceFilters.push(filter);
    return null;
  };

  const missing = await request(
    "POST",
    "/api/deployments",
    { serviceId: "507f1f77bcf86cd799439012", version: "v1", environment: "staging" },
    tokenForCurrentUser()
  );
  const archived = await request(
    "POST",
    "/api/deployments",
    { serviceId: "507f1f77bcf86cd799439012", version: "v2", environment: "staging" },
    tokenForCurrentUser()
  );

  assert.equal(missing.statusCode, 404);
  assert.equal(archived.statusCode, 404);
  assert.deepEqual(serviceFilters[1], {
    _id: "507f1f77bcf86cd799439012",
    status: { $ne: "archived" },
    ownerId: currentUser._id,
  });
});

test("scopes Engineer deployment lists by owner", async () => {
  let deploymentFilter;
  Deployment.find = (filter) => {
    deploymentFilter = filter;
    return { sort: async () => [] };
  };

  const list = await request("GET", "/api/deployments", null, tokenForCurrentUser());

  assert.equal(list.statusCode, 200);
  assert.deepEqual(deploymentFilter, { ownerId: currentUser._id });
});

test("scopes service deployment history by owner", async () => {
  let serviceFilter;
  let deploymentFilter;
  Service.findOne = async (filter) => {
    serviceFilter = filter;
    return serviceFixture();
  };
  Deployment.find = (filter) => {
    deploymentFilter = filter;
    return { sort: async () => [] };
  };

  const history = await request("GET", "/api/services/507f1f77bcf86cd799439012/deployments", null, tokenForCurrentUser());

  assert.equal(history.statusCode, 200);
  assert.deepEqual(serviceFilter, {
    _id: "507f1f77bcf86cd799439012",
    status: { $ne: "archived" },
    ownerId: currentUser._id,
  });
  assert.deepEqual(deploymentFilter, {
    serviceId: "507f1f77bcf86cd799439012",
    ownerId: currentUser._id,
  });
});

test("validates deployment fields and route IDs", async () => {
  const invalidId = await request("GET", "/api/deployments/not-an-id", null, tokenForCurrentUser());
  const invalidFields = await request(
    "POST",
    "/api/deployments",
    { serviceId: "not-an-id", version: "   ", environment: "unknown", commitSha: "not-a-sha" },
    tokenForCurrentUser()
  );

  assert.equal(invalidId.statusCode, 400);
  assert.equal(invalidId.body.message, "Validation failed");
  assert.equal(invalidFields.statusCode, 400);
  assert.equal(invalidFields.body.message, "Validation failed");
  assert.ok(Array.isArray(invalidFields.body.errors));
});

test("applies valid lifecycle transitions with an expected-status filter", async () => {
  let currentFilter;
  let updateFilter;
  let updateDocument;
  Deployment.findOne = async (filter) => {
    currentFilter = filter;
    return deploymentFixture({ status: "planned" });
  };
  Deployment.findOneAndUpdate = async (filter, update) => {
    updateFilter = filter;
    updateDocument = update;
    return deploymentFixture({ status: "in_progress", startedAt: new Date() });
  };

  const response = await request(
    "PATCH",
    "/api/deployments/507f1f77bcf86cd799439013/status",
    { status: "in_progress" },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(currentFilter, { _id: "507f1f77bcf86cd799439013", ownerId: currentUser._id });
  assert.deepEqual(updateFilter, {
    _id: "507f1f77bcf86cd799439013",
    ownerId: currentUser._id,
    status: "planned",
  });
  assert.equal(updateDocument.$set.status, "in_progress");
  assert.ok(updateDocument.$set.startedAt instanceof Date);
});

test("sets finishedAt for every terminal transition", async () => {
  for (const status of ["succeeded", "failed", "cancelled"]) {
    let updateDocument;
    Deployment.findOne = async () => deploymentFixture({ status: "in_progress" });
    Deployment.findOneAndUpdate = async (filter, update) => {
      updateDocument = update;
      return deploymentFixture({ status, finishedAt: update.$set.finishedAt });
    };

    const response = await request(
      "PATCH",
      "/api/deployments/507f1f77bcf86cd799439013/status",
      { status },
      tokenForCurrentUser()
    );

    assert.equal(response.statusCode, 200);
    assert.equal(updateDocument.$set.status, status);
    assert.ok(updateDocument.$set.finishedAt instanceof Date);
  }
});

test("protects all terminal deployments from further transitions", async () => {
  let updateCalled;

  for (const status of ["succeeded", "failed", "cancelled"]) {
    updateCalled = false;
    Deployment.findOne = async () => deploymentFixture({ status });
    Deployment.findOneAndUpdate = async () => { updateCalled = true; return null; };

    const response = await request(
      "PATCH",
      "/api/deployments/507f1f77bcf86cd799439013/status",
      { status: "in_progress" },
      tokenForCurrentUser()
    );

    assert.equal(response.statusCode, 400);
    assert.equal(updateCalled, false);
  }
});

test("allows Admin to change another owner's deployment status", async () => {
  currentUser.role = "Admin";
  let updateFilter;
  let updateDocument;
  Deployment.findOne = async () => deploymentFixture({
    ownerId: "507f1f77bcf86cd799439099",
    status: "in_progress",
  });
  Deployment.findOneAndUpdate = async (filter, update) => {
    updateFilter = filter;
    updateDocument = update;
    return deploymentFixture({
      ownerId: "507f1f77bcf86cd799439099",
      status: "succeeded",
      finishedAt: update.$set.finishedAt,
    });
  };

  const response = await request(
    "PATCH",
    "/api/deployments/507f1f77bcf86cd799439013/status",
    { status: "succeeded" },
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(updateFilter, {
    _id: "507f1f77bcf86cd799439013",
    status: "in_progress",
  });
  assert.equal(updateDocument.$set.status, "succeeded");
  assert.ok(updateDocument.$set.finishedAt instanceof Date);
});

test("rejects invalid lifecycle transitions and stale concurrent updates", async () => {
  let updateCalled = false;
  Deployment.findOne = async () => deploymentFixture({ status: "succeeded" });
  Deployment.findOneAndUpdate = async () => { updateCalled = true; return null; };

  const invalid = await request(
    "PATCH",
    "/api/deployments/507f1f77bcf86cd799439013/status",
    { status: "in_progress" },
    tokenForCurrentUser()
  );
  assert.equal(invalid.statusCode, 400);
  assert.equal(updateCalled, false);

  Deployment.findOne = async () => deploymentFixture({ status: "planned" });
  const stale = await request(
    "PATCH",
    "/api/deployments/507f1f77bcf86cd799439013/status",
    { status: "in_progress" },
    tokenForCurrentUser()
  );
  assert.equal(stale.statusCode, 409);
});

test("passes unexpected database errors to the global error handler", async () => {
  Deployment.find = () => { throw new Error("database unavailable"); };

  const response = await request("GET", "/api/deployments", null, tokenForCurrentUser());

  assert.equal(response.statusCode, 500);
  assert.deepEqual(response.body, {
    success: false,
    message: "An unexpected server error occurred",
  });
});


test("lists incidents correlated with a deployment using owner scope", async () => {
  const incidentId = "507f1f77bcf86cd799439099";
  let deploymentFilter;
  let incidentFilter;

  Deployment.findOne = async (filter) => {
    deploymentFilter = filter;
    return deploymentFixture();
  };

  Incident.find = (filter) => {
    incidentFilter = filter;
    return {
      sort: async () => [{
        _id: incidentId,
        serviceId: "507f1f77bcf86cd799439012",
        ownerId: currentUser._id,
        reportedBy: currentUser._id,
        title: "API outage",
        description: "Requests failed",
        severity: "SEV-2",
        status: "open",
        relatedDeploymentIds: ["507f1f77bcf86cd799439013"],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }],
    };
  };

  const response = await request(
    "GET",
    "/api/deployments/507f1f77bcf86cd799439013/incidents",
    null,
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
  assert.equal(deploymentFilter.ownerId, currentUser._id);
  assert.equal(incidentFilter.ownerId, currentUser._id);
  assert.equal(incidentFilter.serviceId, deploymentFixture().serviceId);
  assert.equal(
    incidentFilter.relatedDeploymentIds,
    "507f1f77bcf86cd799439013"
  );
  assert.equal(response.body.data.incidents[0].title, "API outage");
});

test("allows Admin to list correlated incidents across owners", async () => {
  currentUser.role = "Admin";

  let deploymentFilter;
  let incidentFilter;

  Deployment.findOne = async (filter) => {
    deploymentFilter = filter;
    return deploymentFixture({ ownerId: "507f1f77bcf86cd799439099" });
  };

  Incident.find = (filter) => {
    incidentFilter = filter;
    return { sort: async () => [] };
  };

  const response = await request(
    "GET",
    "/api/deployments/507f1f77bcf86cd799439013/incidents",
    null,
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(deploymentFilter, {
    _id: "507f1f77bcf86cd799439013",
  });
  assert.deepEqual(incidentFilter, {
    serviceId: deploymentFixture().serviceId,
    relatedDeploymentIds: "507f1f77bcf86cd799439013",
  });
});

test("returns 404 for inaccessible deployments and rejects invalid deployment IDs", async () => {
  Deployment.findOne = async () => null;

  const inaccessible = await request(
    "GET",
    "/api/deployments/507f1f77bcf86cd799439013/incidents",
    null,
    tokenForCurrentUser()
  );

  const invalid = await request(
    "GET",
    "/api/deployments/not-an-id/incidents",
    null,
    tokenForCurrentUser()
  );

  assert.equal(inaccessible.statusCode, 404);
  assert.equal(invalid.statusCode, 400);
});

test("keeps deployment correlation lookup read-only for Viewers", async () => {
  currentUser.role = "Viewer";
  Deployment.findOne = async () => deploymentFixture();
  Incident.find = () => ({ sort: async () => [] });

  const response = await request(
    "GET",
    "/api/deployments/507f1f77bcf86cd799439013/incidents",
    null,
    tokenForCurrentUser()
  );

  assert.equal(response.statusCode, 200);
});
