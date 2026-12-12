const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");
const app = require("../../src/app");
const Incident = require("../../src/models/Incident");
const Service = require("../../src/models/Service");
const User = require("../../src/models/User");
const Deployment = require("../../src/models/Deployment");
const { signToken } = require("../../src/utils/jwt");
const mongoose = require("mongoose");
const IncidentEvent = require("../../src/models/IncidentEvent");

process.env.JWT_SECRET = "stage7-test-secret-that-is-long-enough-123";
const originals = {
  userFindById: User.findById, userFindOne: User.findOne, serviceFindOne: Service.findOne,
  incidentCreate: Incident.create, incidentFind: Incident.find, incidentFindOne: Incident.findOne,
  incidentUpdate: Incident.findOneAndUpdate, deploymentFindOne: Deployment.findOne, deploymentFind: Deployment.find,
  incidentSave: Incident.prototype.save, mongooseStartSession: mongoose.startSession, incidentEventCreate: IncidentEvent.create,
  incidentEventFind: IncidentEvent.find,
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

const mockQuery = (value) => ({
  session: async () => value,
  then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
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
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));Incident.prototype.save = originals.incidentSave;
  mongoose.startSession = originals.mongooseStartSession; IncidentEvent.create = originals.incidentEventCreate;
  IncidentEvent.find = originals.incidentEventFind;
});


test.beforeEach(() => {
  currentUser = {
    _id: engineerId,
    role: "Engineer",
    isActive: true,
  };

  Service.findOne = () => mockQuery(service());

  Deployment.findOne = () =>
    mockQuery({
      _id: deploymentIds[0],
      serviceId,
      ownerId: engineerId,
    });

  Incident.find = () => ({
    sort: async () => [incident()],
  });

  Incident.findOne = () => mockQuery(incident());

  IncidentEvent.find = () => ({
    sort: async () => [],
  });

  Incident.findOneAndUpdate = async (filter, update) =>
    incident({
      ...(update.$set || {}),
      status: update.$set?.status || "open",
    });

  Deployment.find = () => ({
    sort: async () => [
      {
        _id: deploymentIds[0],
        serviceId,
        ownerId: engineerId,
        version: "v1.0.0",
        environment: "staging",
        status: "succeeded",
        toObject() {
          return this;
        },
      },
    ],
  });

  mongoose.startSession = async () => {
    const session = {
      withTransaction: async (callback) => callback(session),
      endSession: async () => {},
    };

    return session;
  };

  IncidentEvent.create = async (documents) => documents;

  Incident.prototype.save = async function () {
    return this;
  };
});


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
  let recordedEvents;
  const seen = [];

  Incident.prototype.save = async function () {
    created = this;
    return this;
  };

  IncidentEvent.create = async (documents, options) => {
    recordedEvents = documents;
    assert.ok(options.session);
    return documents;
  };

  Deployment.findOne = (filter) => {
    seen.push(filter);
    return mockQuery({
      _id: filter._id,
      serviceId,
      ownerId: engineerId,
    });
  };

  const response = await request("POST", "/api/incidents", {
    serviceId,
    title: "API outage",
    description: "Failure",
    severity: "SEV-1",
    relatedDeploymentIds: deploymentIds,
    ownerId: otherId,
    reportedBy: otherId,
  });

  assert.equal(response.statusCode, 201);
  assert.equal(String(created.ownerId), engineerId);
  assert.equal(String(created.reportedBy), engineerId);
  assert.deepEqual(created.relatedDeploymentIds.map(String), deploymentIds);
  assert.equal(seen.length, 2);
  assert.equal(seen[0].serviceId, serviceId);

  assert.equal(recordedEvents.length, 3);
  assert.equal(recordedEvents[0].eventType, "incident_created");
  assert.equal(recordedEvents[1].eventType, "deployment_linked");
  assert.equal(recordedEvents[2].eventType, "deployment_linked");
});

test("rejects duplicate deployment references during incident creation", async () => {
  let createCalled = false;
  Incident.prototype.save = async function () {
    createCalled = true;
    return this;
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
  Service.findOne = () => mockQuery(null);
  const archived = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity: "SEV-2" });
  assert.equal(archived.statusCode, 404);
  Service.findOne = () => mockQuery(service());
  Deployment.findOne = () => mockQuery(null);
  const invalidReference = await request("POST", "/api/incidents", { serviceId, title: "API outage", description: "Failure", severity: "SEV-2", relatedDeploymentIds: [deploymentIds[0]] });
  assert.equal(invalidReference.statusCode, 400);
});

test("validates title, description, severity, and all list filters", async () => {
  const invalidCreate = await request("POST", "/api/incidents", { serviceId, title: "ab", severity: "bad" });
  const invalidList = await request("GET", `/api/incidents?serviceId=bad&severity=bad&status=bad&assignedTo=bad`);
  assert.equal(invalidCreate.statusCode, 400);
  assert.equal(invalidList.statusCode, 400);
  for (const severity of ["SEV-1", "SEV-2", "SEV-3", "SEV-4"]) {
    Incident.prototype.save = async function () {
      return this;
    };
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
  let recordedEvents = [];

  Incident.findOne = () => mockQuery(incident());

  Incident.findOneAndUpdate = async (filter, value, options) => {
    update = { filter, value, options };
    return incident({ title: value.$set.title });
  };

  IncidentEvent.create = async (documents, options) => {
    recordedEvents = documents;
    assert.ok(options.session);
    return documents;
  };

  const response = await request(
    "PATCH",
    `/api/incidents/${incidentId}`,
    {
      title: "New title",
      ownerId: otherId,
      serviceId: otherId,
      reportedBy: otherId,
      assignedTo: otherId,
      status: "closed",
      acknowledgedAt: "2020-01-01",
    }
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(update.value, { $set: { title: "New title" } });
  assert.ok(update.options.session);
  assert.equal(recordedEvents.length, 0);
});

test("implements the approved lifecycle and timestamp rules", async () => {
  let updates = [];
  Incident.findOne = () => mockQuery(incident());
  Incident.findOneAndUpdate = async (filter, update) => { updates.push({ filter, update }); return incident({ status: update.$set.status, ...update.$set }); };
  let response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "investigating" });
  assert.equal(response.statusCode, 200);
  assert.equal(updates[0].update.$set.acknowledgedAt, undefined);
  Incident.findOne = () => mockQuery(incident({ status: "investigating" }));
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "monitoring" });
  assert.equal(response.statusCode, 200);
  Incident.findOne = () => mockQuery(incident({ status: "monitoring" }));
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "resolved" });
  assert.equal(response.statusCode, 200);
  assert.ok(updates[2].update.$set.resolvedAt);
  Incident.findOne = () => mockQuery(incident({ status: "resolved", resolvedAt: "already-set" }));
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "closed" });
  assert.equal(response.statusCode, 200);
  assert.ok(updates[3].update.$set.closedAt);
  Incident.findOne = () => mockQuery(incident({ status: "closed" }));
  response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "open" });
  assert.equal(response.statusCode, 400);
});

test("sets acknowledgedAt only when entering acknowledged and rejects invalid transitions", async () => {
  let update;
  Incident.findOne = () => mockQuery(incident());
  Incident.findOneAndUpdate = async (filter, value) => { update = value; return incident(value.$set); };
  const acknowledged = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "acknowledged" });
  assert.equal(acknowledged.statusCode, 200);
  assert.ok(update.$set.acknowledgedAt);
  Incident.findOne = () => mockQuery(incident({ status: "open" }));
  const invalid = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "resolved" });
  assert.equal(invalid.statusCode, 400);
});

test("returns 409 for a compare-and-set race", async () => {
  Incident.findOne = () => mockQuery(incident());
  Incident.findOneAndUpdate = async () => null;
  const response = await request("PATCH", `/api/incidents/${incidentId}/status`, { status: "acknowledged" });
  assert.equal(response.statusCode, 409);
});

test("enforces Engineer and Admin assignment restrictions", async () => {
  Incident.findOne = () => mockQuery(incident());
  Incident.findOneAndUpdate = async (filter, update) =>
    incident(update.$set);

  const self = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: engineerId }
  );

  const other = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: otherId }
  );

  assert.deepEqual([self.statusCode, other.statusCode], [200, 403]);

  currentUser.role = "Admin";

  User.findOne = () =>
    mockQuery({ _id: otherId, role: "Engineer", isActive: true });

  Service.findOne = () =>
    mockQuery(service({ ownerId: engineerId }));

  const wrongOwner = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: otherId }
  );

  assert.equal(wrongOwner.statusCode, 400);

  User.findOne = () =>
    mockQuery({ _id: engineerId, role: "Engineer", isActive: true });

  const validAdmin = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: engineerId }
  );

  assert.equal(validAdmin.statusCode, 200);
});


test("allows an Engineer to clear their own assignment and rejects changes to another user's assignment", async () => {
  Incident.findOne = () =>
    mockQuery(incident({ assignedTo: engineerId }));

  Incident.findOneAndUpdate = async (filter, update) =>
    incident(update.$set);

  const clearOwn = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: null }
  );

  assert.equal(clearOwn.statusCode, 200);
  assert.equal(clearOwn.body.data.incident.assignedTo, null);

  Incident.findOne = () =>
    mockQuery(incident({ assignedTo: otherId }));

  const alterOther = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: engineerId }
  );

  assert.equal(alterOther.statusCode, 403);
});

test("records an assignment_changed timeline event", async () => {
  Incident.findOne = () => mockQuery(incident());

  Incident.findOneAndUpdate = async (filter, update) =>
    incident(update.$set);

  let recordedEvents;

  IncidentEvent.create = async (documents) => {
    recordedEvents = documents;
    return documents;
  };

  const response = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: engineerId }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(recordedEvents.length, 1);
  assert.equal(recordedEvents[0].eventType, "assignment_changed");
  assert.equal(recordedEvents[0].previousValue, null);
  assert.equal(String(recordedEvents[0].newValue), engineerId);
});

test("rolls back assignment changes when timeline event recording fails", async () => {
  let currentAssignee = null;
  let transactionAborted = false;

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => {
      const originalAssignee = currentAssignee;

      try {
        await callback({ id: "mock-session" });
      } catch (error) {
        currentAssignee = originalAssignee;
        transactionAborted = true;
        throw error;
      }
    },
    endSession: async () => {},
  });

  Incident.findOne = () =>
    mockQuery(incident({ assignedTo: currentAssignee }));

  Incident.findOneAndUpdate = async (filter, update) => {
    currentAssignee = update.$set.assignedTo;
    return incident(update.$set);
  };

  IncidentEvent.create = async () => {
    throw new Error("Timeline write failed");
  };

  const response = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: engineerId }
  );

  assert.equal(response.statusCode, 500);
  assert.equal(transactionAborted, true);
  assert.equal(currentAssignee, null);
});

test("rejects inactive Admin assignment targets", async () => {
  currentUser.role = "Admin";

  Incident.findOne = () => mockQuery(incident());
  Service.findOne = () =>
    mockQuery(service({ ownerId: engineerId }));
  User.findOne = () => mockQuery(null);

  const response = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: engineerId }
  );

  assert.equal(response.statusCode, 400);
});

test("requires an explicit assignment value and accepts explicit null", async () => {
  Incident.findOne = () =>
    mockQuery(incident({ assignedTo: engineerId }));

  const omitted = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    {}
  );

  assert.equal(omitted.statusCode, 400);
  assert.equal(omitted.body.success, false);
  assert.equal(omitted.body.errors[0].field, "assignedTo");

  Incident.findOneAndUpdate = async (filter, update) =>
    incident(update.$set);

  const cleared = await request(
    "PATCH",
    `/api/incidents/${incidentId}/assignment`,
    { assignedTo: null }
  );

  assert.equal(cleared.statusCode, 200);
  assert.equal(cleared.body.data.incident.assignedTo, null);

  for (const assignedTo of ["", "not-an-id", 123, {}]) {
    const invalid = await request(
      "PATCH",
      `/api/incidents/${incidentId}/assignment`,
      { assignedTo }
    );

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

  Incident.findOne = () => mockQuery(incident());
  Deployment.findOne = (filter) =>
    mockQuery({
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
  Incident.findOne = () => mockQuery(incident());
  Deployment.findOne = () => mockQuery(null);

  const response = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  assert.equal(response.statusCode, 404);
});

test("enforces owner scoping and Viewer restrictions for correlation changes", async () => {
  currentUser.role = "Engineer";
  Incident.findOne = (filter) => {
    assert.equal(String(filter.ownerId), String(engineerId));
    return mockQuery(null);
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

  Incident.findOne = () =>
    mockQuery(incident({
      relatedDeploymentIds: [deploymentIds[0]],
    }));

  Deployment.findOne = () =>
    mockQuery({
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
  Incident.findOne = () => mockQuery(incident());
  Deployment.findOne = () => mockQuery({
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

test("rolls back incident creation when timeline event recording fails", async () => {
  let incidentSaved = false;
  let transactionAborted = false;

  Incident.prototype.save = async function () {
    incidentSaved = true;
    return this;
  };

  IncidentEvent.create = async () => {
    throw new Error("Timeline write failed");
  };

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => {
      try {
        await callback({ id: "rollback-session" });
      } catch (error) {
        transactionAborted = true;
        incidentSaved = false;
        throw error;
      }
    },
    endSession: async () => {},
  });

  const response = await request("POST", "/api/incidents", {
    serviceId,
    title: "API outage",
    description: "Failure",
    severity: "SEV-2",
  });

  assert.equal(response.statusCode, 500);
  assert.equal(transactionAborted, true);
  assert.equal(incidentSaved, false);
});

test("records a timeline event when incident severity changes", async () => {
  let recordedEvents;

  Incident.findOne = () => mockQuery(incident({ severity: "SEV-2" }));

  Incident.findOneAndUpdate = async (filter, update, options) => {
    assert.equal(filter.severity, "SEV-2");
    assert.ok(options.session);
    return incident({ severity: update.$set.severity });
  };

  IncidentEvent.create = async (documents, options) => {
    recordedEvents = documents;
    assert.ok(options.session);
    return documents;
  };

  const response = await request("PATCH", `/api/incidents/${incidentId}`, {
    severity: "SEV-1",
  });

  assert.equal(response.statusCode, 200);
  assert.equal(recordedEvents.length, 1);
  assert.equal(recordedEvents[0].eventType, "severity_changed");
  assert.equal(recordedEvents[0].previousValue, "SEV-2");
  assert.equal(recordedEvents[0].newValue, "SEV-1");
});

test("does not record an event when severity remains unchanged", async () => {
  let eventCreationCalled = false;

  Incident.findOne = () => mockQuery(incident({ severity: "SEV-2" }));

  Incident.findOneAndUpdate = async (filter, update) =>
    incident({ severity: update.$set.severity });

  IncidentEvent.create = async (documents) => {
    eventCreationCalled = true;
    return documents;
  };

  const response = await request("PATCH", `/api/incidents/${incidentId}`, {
    severity: "SEV-2",
  });

  assert.equal(response.statusCode, 200);
  assert.equal(eventCreationCalled, false);
});

test("rolls back severity changes when timeline event recording fails", async () => {
  let severity = "SEV-2";
  let transactionAborted = false;

  Incident.findOne = () => mockQuery(incident({ severity }));

  Incident.findOneAndUpdate = async (filter, update) => {
    severity = update.$set.severity;
    return incident({ severity });
  };

  IncidentEvent.create = async () => {
    throw new Error("Timeline write failed");
  };

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => {
      const originalSeverity = severity;

      try {
        await callback({ id: "rollback-session" });
      } catch (error) {
        severity = originalSeverity;
        transactionAborted = true;
        throw error;
      }
    },
    endSession: async () => {},
  });

  const response = await request("PATCH", `/api/incidents/${incidentId}`, {
    severity: "SEV-1",
  });

  assert.equal(response.statusCode, 500);
  assert.equal(transactionAborted, true);
  assert.equal(severity, "SEV-2");
});


test("records a deployment_unlinked timeline event", async () => {
  let recordedEvents;

  Incident.findOne = () =>
    mockQuery(incident({
      relatedDeploymentIds: [deploymentIds[0]],
    }));

  Deployment.findOne = () =>
    mockQuery({
      _id: deploymentIds[0],
      serviceId,
      ownerId: engineerId,
    });

  Incident.findOneAndUpdate = async (filter, update) =>
    incident({ relatedDeploymentIds: [] });

  IncidentEvent.create = async (documents) => {
    recordedEvents = documents;
    return documents;
  };

  const response = await request(
    "DELETE",
    `/api/incidents/${incidentId}/deployments/${deploymentIds[0]}`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(recordedEvents.length, 1);
  assert.equal(recordedEvents[0].eventType, "deployment_unlinked");
  assert.equal(
    String(recordedEvents[0].deploymentId),
    deploymentIds[0]
  );
});

test("rolls back deployment unlinking when timeline event recording fails", async () => {
  let linkedDeployments = [deploymentIds[0]];
  let transactionAborted = false;

  Incident.findOne = () =>
    mockQuery(incident({
      relatedDeploymentIds: linkedDeployments,
    }));

  Deployment.findOne = () =>
    mockQuery({
      _id: deploymentIds[0],
      serviceId,
      ownerId: engineerId,
    });

  Incident.findOneAndUpdate = async () => {
    linkedDeployments = [];
    return incident({ relatedDeploymentIds: [] });
  };

  IncidentEvent.create = async () => {
    throw new Error("Timeline write failed");
  };

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => {
      const originalDeployments = [...linkedDeployments];

      try {
        await callback({ id: "unlink-rollback-session" });
      } catch (error) {
        linkedDeployments = originalDeployments;
        transactionAborted = true;
        throw error;
      }
    },
    endSession: async () => {},
  });

  const response = await request(
    "DELETE",
    `/api/incidents/${incidentId}/deployments/${deploymentIds[0]}`
  );

  assert.equal(response.statusCode, 500);
  assert.equal(transactionAborted, true);
  assert.deepEqual(linkedDeployments, [deploymentIds[0]]);
});

test("retrieves incident timeline newest first with safe serialization", async () => {
  const events = [
    {
      _id: "507f1f77bcf86cd799439032",
      incidentId,
      serviceId,
      ownerId: engineerId,
      actorId: engineerId,
      eventType: "status_changed",
      previousValue: "investigating",
      newValue: "resolved",
      createdAt: new Date("2026-12-12T12:00:00.000Z"),
      secretField: "must not be exposed",
    },
    {
      _id: "507f1f77bcf86cd799439031",
      incidentId,
      serviceId,
      ownerId: engineerId,
      actorId: engineerId,
      eventType: "incident_created",
      newValue: { severity: "SEV-2", status: "open" },
      createdAt: new Date("2026-12-12T10:00:00.000Z"),
    },
  ];

  let incidentFilter;
  let eventFilter;
  let sortOptions;

  Incident.findOne = (filter) => {
    incidentFilter = filter;
    return mockQuery(incident());
  };

  IncidentEvent.find = (filter) => {
    eventFilter = filter;

    return {
      sort: async (options) => {
        sortOptions = options;
        return events;
      },
    };
  };

  const response = await request(
    "GET",
    `/api/incidents/${incidentId}/timeline`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(incidentFilter.ownerId, engineerId);
  assert.equal(eventFilter.incidentId, incidentId);
  assert.equal(eventFilter.ownerId, engineerId);
  assert.deepEqual(sortOptions, { createdAt: -1, _id: -1 });

  assert.equal(response.body.data.events.length, 2);
  assert.equal(response.body.data.events[0].eventType, "status_changed");
  assert.equal(response.body.data.events[0].actorId, engineerId);
  assert.equal(response.body.data.events[1].eventType, "incident_created");
  assert.equal(
    response.body.data.events[0].secretField,
    undefined
  );
});

test("allows Admin to retrieve timelines across owners", async () => {
  currentUser.role = "Admin";
  currentUser._id = otherId;

  let incidentFilter;
  let eventFilter;

  Incident.findOne = (filter) => {
    incidentFilter = filter;
    return mockQuery(incident({ ownerId: engineerId }));
  };

  IncidentEvent.find = (filter) => {
    eventFilter = filter;
    return {
      sort: async () => [],
    };
  };

  const response = await request(
    "GET",
    `/api/incidents/${incidentId}/timeline`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(incidentFilter.ownerId, undefined);
  assert.equal(eventFilter.ownerId, undefined);
  assert.equal(eventFilter.incidentId, incidentId);
});

test("allows Viewer to read only their own incident timeline", async () => {
  currentUser.role = "Viewer";

  let eventFilter;

  Incident.findOne = (filter) => {
    assert.equal(filter.ownerId, engineerId);
    return mockQuery(incident());
  };

  IncidentEvent.find = (filter) => {
    eventFilter = filter;
    return {
      sort: async () => [],
    };
  };

  const response = await request(
    "GET",
    `/api/incidents/${incidentId}/timeline`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(eventFilter.ownerId, engineerId);
});

test("returns 404 for missing or inaccessible incident timelines", async () => {
  Incident.findOne = () => mockQuery(null);

  const response = await request(
    "GET",
    `/api/incidents/${incidentId}/timeline`
  );

  assert.equal(response.statusCode, 404);
  assert.equal(response.body.success, false);
  assert.equal(response.body.message, "Incident not found");
});

test("validates incident ID before retrieving timeline", async () => {
  const response = await request(
    "GET",
    "/api/incidents/not-a-valid-id/timeline"
  );

  assert.equal(response.statusCode, 400);
});

test("records a status_changed timeline event", async () => {
  let recordedEvents;

  IncidentEvent.create = async (documents, options) => {
    recordedEvents = documents;
    assert.ok(options.session);
    return documents;
  };

  const response = await request(
    "PATCH",
    `/api/incidents/${incidentId}/status`,
    { status: "acknowledged" }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(recordedEvents.length, 1);
  assert.equal(recordedEvents[0].eventType, "status_changed");
  assert.equal(recordedEvents[0].previousValue, "open");
  assert.equal(recordedEvents[0].newValue, "acknowledged");
  assert.equal(String(recordedEvents[0].incidentId), incidentId);
});

test("records a deployment_linked timeline event", async () => {
  let recordedEvents;

  IncidentEvent.create = async (documents, options) => {
    recordedEvents = documents;
    assert.ok(options.session);
    return documents;
  };

  const response = await request(
    "POST",
    `/api/incidents/${incidentId}/deployments`,
    { deploymentId: deploymentIds[0] }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(recordedEvents.length, 1);
  assert.equal(recordedEvents[0].eventType, "deployment_linked");
  assert.equal(String(recordedEvents[0].deploymentId), deploymentIds[0]);
  assert.equal(String(recordedEvents[0].incidentId), incidentId);
});