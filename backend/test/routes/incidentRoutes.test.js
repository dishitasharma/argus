const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const app = require("../../src/app");
const Incident = require("../../src/models/Incident");
const Service = require("../../src/models/Service");
const User = require("../../src/models/User");
const Deployment = require("../../src/models/Deployment");
const { signToken } = require("../../src/utils/jwt");

process.env.JWT_SECRET = "stage7-test-secret-that-is-long-enough-123";
const originals = {
  userFindById: User.findById, userFindOne: User.findOne, serviceFindOne: Service.findOne,
  incidentCreate: Incident.create, incidentFind: Incident.find, incidentFindOne: Incident.findOne,
  incidentUpdate: Incident.findOneAndUpdate, deploymentFindOne: Deployment.findOne, deploymentFind: Deployment.find,
};
let currentUser;
let server;
let port;

const request = (method, path, body, auth = true) => new Promise((resolve, reject) => {
  const payload = body === undefined ? "" : JSON.stringify(body);
  const headers = {
    ...(auth ? { Authorization: `Bearer ${signToken(currentUser._id)}` } : {}),
    ...(body !== undefined ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
  };
  const client = http.request({ host: "127.0.0.1", port, path, method, headers }, (response) => {
    let responseBody = "";
    response.setEncoding("utf8");
    response.on("data", (chunk) => { responseBody += chunk; });
    response.on("end", () => resolve({ statusCode: response.statusCode, body: JSON.parse(responseBody) }));
  });
  client.on("error", reject);
  if (payload) client.write(payload);
  client.end();
});

const serviceId = "507f1f77bcf86cd799439012";
const incidentId = "507f1f77bcf86cd799439013";
const engineerId = "507f1f77bcf86cd799439011";
const otherId = "507f1f77bcf86cd799439099";
const deploymentIds = ["507f1f77bcf86cd799439021", "507f1f77bcf86cd799439022"];
const service = (overrides = {}) => ({ _id: serviceId, ownerId: engineerId, status: "operational", ...overrides });
const incident = (overrides = {}) => ({
  _id: incidentId, serviceId, ownerId: engineerId, reportedBy: engineerId, title: "API outage",
  description: "Requests failed for the primary API", severity: "SEV-2", status: "open",
  relatedDeploymentIds: [], createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", ...overrides,
});

test.before(async () => {
  process.env.JWT_EXPIRES_IN = "15m";
  User.findById = () => ({ select: async () => currentUser });
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = server.address().port;
});

test.after(async () => {
  User.findById = originals.userFindById; User.findOne = originals.userFindOne; Service.findOne = originals.serviceFindOne;
  Incident.create = originals.incidentCreate; Incident.find = originals.incidentFind; Incident.findOne = originals.incidentFindOne;
  Incident.findOneAndUpdate = originals.incidentUpdate; Deployment.findOne = originals.deploymentFindOne; Deployment.find = originals.deploymentFind;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test.beforeEach(() => {
  currentUser = { _id: engineerId, role: "Engineer", isActive: true };
  Service.findOne = async () => service();
  Deployment.findOne = async () => ({ _id: deploymentIds[0], serviceId, ownerId: engineerId });
  Incident.find = () => ({ sort: async () => [incident()] });
  Incident.findOne = async () => incident();
  Incident.findOneAndUpdate = async (filter, update) => incident({ status: update.$set.status || "open", ...update.$set });
  Deployment.find = () => ({sort: async () => [{_id: deploymentIds[0],serviceId,ownerId: engineerId,version: "v1.0.0",environment: "staging",status: "succeeded",toObject() {return this;},},],});});

test("requires authentication and keeps Viewer read-only", async () => {
  const unauthenticated = await request("GET", "/api/incidents", undefined, false);
  assert.equal(unauthenticated.statusCode, 401);
  currentUser.role = "Viewer";
  const list = await request("GET", "/api/incidents");
  const create = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity: "SEV-2" });
  const assign = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: engineerId });
  assert.deepEqual([list.statusCode, create.statusCode, assign.statusCode], [200, 403, 403]);
});

test("creates with derived ownership and validates multiple explicit deployment references", async () => {
  let created;
  const seen = [];
  Incident.create = async (data) => { created = data; return incident(data); };
  Deployment.findOne = async (filter) => { seen.push(filter); return { _id: filter._id, serviceId, ownerId: engineerId }; };
  const response = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity: "SEV-1", relatedDeploymentIds: deploymentIds, ownerId: otherId, reportedBy: otherId });
  assert.equal(response.statusCode, 201);
  assert.equal(created.ownerId, engineerId);
  assert.equal(created.reportedBy, engineerId);
  assert.deepEqual(created.relatedDeploymentIds, deploymentIds);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].serviceId, serviceId);
});

test("rejects duplicate deployment references during incident creation", async () => {
  let createCalled = false;
  Incident.create = async (data) => {
    createCalled = true;
    return incident(data);
  };

  const response = await request("POST", "/api/incidents", {
    serviceId,
    title: "API outage",
    description: "Failure",
    severity: "SEV-2",
    relatedDeploymentIds: [deploymentIds[0], deploymentIds[0]],
  });

  assert.equal(response.statusCode, 400);
  assert.equal(createCalled, false);
});

test("rejects archived services and missing, inaccessible, or cross-service deployments", async () => {
  Service.findOne = async () => null;
  const archived = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity: "SEV-2" });
  assert.equal(archived.statusCode, 404);
  Service.findOne = async () => service();
  Deployment.findOne = async () => null;
  const invalidReference = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity: "SEV-2", relatedDeploymentIds: [deploymentIds[0]] });
  assert.equal(invalidReference.statusCode, 400);
});

test("validates title, description, severity, and all list filters", async () => {
  const invalidCreate = await request("POST", "/api/incidents", { serviceId, title: "ab", severity: "bad" });
  const invalidList = await request("GET", `/api/incidents?serviceId=bad&severity=bad&status=bad&assignedTo=bad`);
  assert.equal(invalidCreate.statusCode, 400);
  assert.equal(invalidList.statusCode, 400);
  for (const severity of ["SEV-1", "SEV-2", "SEV-3", "SEV-4"]) {
    Incident.create = async (data) => incident(data);
    const response = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity });
    assert.equal(response.statusCode, 201);
  }
});

test("combines service, severity, status, and assignedTo filters with owner scope", async () => {
  let filter;
  Incident.find = (value) => { filter = value; return { sort: async () => [incident()] }; };
  const response = await request("GET", `/api/incidents?serviceId=${serviceId}&severity=SEV-1&status=investigating&assignedTo=${engineerId}`);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(filter, { serviceId, severity: "SEV-1", status: "investigating", assignedTo: engineerId, ownerId: engineerId });
});

test("allows Admin cross-owner reads but keeps non-Admin queries owner-scoped", async () => {
  let listFilter;
  currentUser.role = "Admin";
  Incident.find = (filter) => { listFilter = filter; return { sort: async () => [incident({ ownerId: otherId })] }; };
  const response = await request("GET", "/api/incidents");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(listFilter, {});
  currentUser.role = "Engineer";
  await request("GET", "/api/incidents");
  assert.equal(listFilter.ownerId, engineerId);
});

test("preserves historical service incident history after archival", async () => {
  let historyFilter;
  Service.findOne = async () => service({ status: "archived" });
  Incident.find = (filter) => { historyFilter = filter; return { sort: async () => [incident({ status: "closed" })] }; };
  const response = await request("GET", `/api/services/${serviceId}/incidents`);
  assert.equal(response.statusCode, 200);
  assert.equal(historyFilter.serviceId, serviceId);
  assert.equal(historyFilter.ownerId, engineerId);
});

test("updates only mutable fields and does not change protected fields", async () => {
  let update;
  Incident.findOneAndUpdate = async (filter, value) => { update = value; return incident({ title: value.$set.title }); };
  const response = await request("PATCH", `/api/incidents/${incidentId}`, { title: "New title", ownerId: otherId, serviceId: otherId, reportedBy: otherId, assignedTo: otherId, status: "closed", acknowledgedAt: "2020-01-01" });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(update, { $set: { title: "New title" } });
});

test("implements the approved lifecycle and timestamp rules", async () => {
  let updates = [];
  Incident.findOne = async () => incident();
  Incident.findOneAndUpdate = async (filter, update) => { updates.push({ filter, update }); return incident({ status: update.$set.status, ...update.$set }); };
  let response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "investigating" });
  assert.equal(response.statusCode, 200);
  assert.equal(updates[0].update.$set.acknowledgedAt, undefined);
  Incident.findOne = async () => incident({ status: "investigating" });
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "monitoring" });
  assert.equal(response.statusCode, 200);
  Incident.findOne = async () => incident({ status: "monitoring" });
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "resolved" });
  assert.equal(response.statusCode, 200);
  assert.ok(updates[2].update.$set.resolvedAt);
  Incident.findOne = async () => incident({ status: "resolved", resolvedAt: "already-set" });
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "closed" });
  assert.equal(response.statusCode, 200);
  assert.ok(updates[3].update.$set.closedAt);
  Incident.findOne = async () => incident({ status: "closed" });
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "open" });
  assert.equal(response.statusCode, 400);
});

test("sets acknowledgedAt only when entering acknowledged and rejects invalid transitions", async () => {
  let update;
  Incident.findOne = async () => incident();
  Incident.findOneAndUpdate = async (filter, value) => { update = value; return incident(value.$set); };
  const acknowledged = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "acknowledged" });
  assert.equal(acknowledged.statusCode, 200);
  assert.ok(update.$set.acknowledgedAt);
  Incident.findOne = async () => incident({ status: "open" });
  const invalid = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "resolved" });
  assert.equal(invalid.statusCode, 400);
});

test("returns 409 for a compare-and-set race", async () => {
  Incident.findOne = async () => incident();
  Incident.findOneAndUpdate = async () => null;
  const response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "acknowledged" });
  assert.equal(response.statusCode, 409);
});

test("enforces Engineer and Admin assignment restrictions", async () => {
  Incident.findOne = async () => incident();
  Incident.findOneAndUpdate = async (filter, update) => incident(update.$set);
  const self = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: engineerId });
  const other = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: otherId });
  assert.deepEqual([self.statusCode, other.statusCode], [200, 403]);
  currentUser.role = "Admin";
  User.findOne = async () => ({ _id: otherId, role: "Engineer", isActive: true });
  Service.findOne = async () => service({ ownerId: engineerId });
  const wrongOwner = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: otherId });
  assert.equal(wrongOwner.statusCode, 400);
  User.findOne = async () => ({ _id: engineerId, role: "Engineer", isActive: true });
  const validAdmin = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: engineerId });
  assert.equal(validAdmin.statusCode, 200);
});

test("allows an Engineer to clear their own assignment and rejects changes to another user's assignment", async () => {
  Incident.findOne = async () => incident({ assignedTo: engineerId });
  Incident.findOneAndUpdate = async (filter, update) => incident(update.$set);
  const clearOwn = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: null });
  assert.equal(clearOwn.statusCode, 200);
  assert.equal(clearOwn.body.data.incident.assignedTo, null);

  Incident.findOne = async () => incident({ assignedTo: otherId });
  const alterOther = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: engineerId });
  assert.equal(alterOther.statusCode, 403);
});

test("rejects inactive Admin assignment targets", async () => {
  currentUser.role = "Admin";
  Incident.findOne = async () => incident();
  Service.findOne = async () => service({ ownerId: engineerId });
  User.findOne = async () => null;
  const response = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: engineerId });
  assert.equal(response.statusCode, 400);
});

test("requires an explicit assignment value and accepts explicit null", async () => {
  Incident.findOne = async () => incident({ assignedTo: engineerId });
  const omitted = await request("PATCH", `/api/incidents/${incidentId}/assignment`, {});
  assert.equal(omitted.statusCode, 400);
  assert.equal(omitted.body.success, false);
  assert.equal(omitted.body.errors[0].field, "assignedTo");

  Incident.findOneAndUpdate = async (filter, update) => incident(update.$set);
  const cleared = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo: null });
  assert.equal(cleared.statusCode, 200);
  assert.equal(cleared.body.data.incident.assignedTo, null);

  for (const assignedTo of ["", "not-an-id", 123, {}]) {
    const invalid = await request("PATCH", `/api/incidents/${incidentId}/assignment`, { assignedTo });
    assert.equal(invalid.statusCode, 400);
  }
});

test("serializes only approved fields and uses the standard unexpected-error handler", async () => {
  Incident.findOne = async () => incident({ passwordHash: "secret", environment: "production", arbitrary: "remove" });
  const detail = await request("GET", `/api/incidents/${incidentId}`);
  assert.equal(detail.statusCode, 200);
  assert.equal(detail.body.data.incident.passwordHash, undefined);
  assert.equal(detail.body.data.incident.environment, undefined);
  Incident.find = () => ({ sort: async () => { throw new Error("database unavailable"); } });
  const error = await request("GET", "/api/incidents");
  assert.equal(error.statusCode, 500);
  assert.equal(error.body.message, "An unexpected server error occurred");
});


test("links a same-service deployment and prevents duplicate links", async () => {
  let updateFilter;
  let updateDocument;

  Incident.findOne = async () => incident();
  Deployment.findOne = async (filter) => ({
    _id: filter._id,
    serviceId,
    ownerId: engineerId,
  });

  Incident.findOneAndUpdate = async (filter, update) => {
    updateFilter = filter;
    updateDocument = update;
    return incident({ relatedDeploymentIds: [deploymentIds[0]] });
  };

  const linked = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  assert.equal(linked.statusCode, 200);
  assert.deepEqual(updateDocument, {
    $addToSet: { relatedDeploymentIds: deploymentIds[0] },
  });
  assert.deepEqual(updateFilter.relatedDeploymentIds, { $ne: deploymentIds[0] });

  Incident.findOneAndUpdate = async () => null;

  const duplicate = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  assert.equal(duplicate.statusCode, 409);
});

test("rejects cross-service and inaccessible deployment links", async () => {
  Incident.findOne = async () => incident();
  Deployment.findOne = async () => null;

  const response = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  assert.equal(response.statusCode, 404);
});

test("enforces owner scoping and Viewer restrictions for correlation changes", async () => {
  currentUser.role = "Engineer";
  Incident.findOne = async (filter) => {
    assert.equal(filter.ownerId, engineerId);
    return null;
  };

  const inaccessible = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  assert.equal(inaccessible.statusCode, 404);

  currentUser.role = "Viewer";

  const link = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  const unlink = await request(
    "DELETE",
    `/api/incidents/${incidentId}/deployments/${deploymentIds[0]}`
  );

  assert.deepEqual([link.statusCode, unlink.statusCode], [403, 403]);
});

test("unlinks a deployment without deleting either record", async () => {
  let updateDocument;

  Incident.findOne = async () => incident({
    relatedDeploymentIds: [deploymentIds[0]],
  });

  Deployment.findOne = async () => ({
    _id: deploymentIds[0],
    serviceId,
    ownerId: engineerId,
  });

  Incident.findOneAndUpdate = async (filter, update) => {
    updateDocument = update;
    return incident({ relatedDeploymentIds: [] });
  };

  const response = await request(
    "DELETE",
    `/api/incidents/${incidentId}/deployments/${deploymentIds[0]}`
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(updateDocument, {
    $pull: { relatedDeploymentIds: deploymentIds[0] },
  });
});

test("returns 404 when unlinking a deployment that is not linked", async () => {
  Incident.findOne = async () => incident();
  Deployment.findOne = async () => ({
    _id: deploymentIds[0],
    serviceId,
    ownerId: engineerId,
  });
  Incident.findOneAndUpdate = async () => null;

  const response = await request(
    "DELETE",
    `/api/incidents/${incidentId}/deployments/${deploymentIds[0]}`
  );

  assert.equal(response.statusCode, 404);
});

test("lists incident deployments with owner scope and safe serialization", async () => {
  let deploymentFilter;

  Incident.findOne = async (filter) => {
    assert.equal(filter.ownerId, engineerId);
    return incident({ relatedDeploymentIds: [deploymentIds[0]] });
  };

  Deployment.find = (filter) => {
    deploymentFilter = filter;
    return {
      sort: async () => [{
        _id: deploymentIds[0],
        serviceId,
        ownerId: engineerId,
        initiatedBy: engineerId,
        version: "v1.0.0",
        environment: "staging",
        status: "succeeded",
        passwordHash: "must-not-leak",
        toObject() {
          return this;
        },
      }],
    };
  };

  const response = await request(
    "GET",
    `/api/incidents/${incidentId}/deployments`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(deploymentFilter.ownerId, engineerId);
  assert.deepEqual(deploymentFilter._id, { $in: [deploymentIds[0]] });
  assert.equal(response.body.data.deployments[0].passwordHash, undefined);
  assert.equal(response.body.data.deployments[0].version, "v1.0.0");
});
