
const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");

const app = require("../../src/app");
const Postmortem = require("../../src/models/Postmortem");
const Incident = require("../../src/models/Incident");
const User = require("../../src/models/User");
const { signToken } = require("../../src/utils/jwt");

process.env.JWT_SECRET = "stage10-test-secret-that-is-long-enough-123";

const originals = {
  userFindById: User.findById,
  incidentFindOne: Incident.findOne,
  postmortemCreate: Postmortem.create,
  postmortemFind: Postmortem.find,
  postmortemFindOne: Postmortem.findOne,
  postmortemUpdate: Postmortem.findOneAndUpdate,
};

let currentUser;
let server;
let port;

const request = (method, path, body, auth = true) =>
  new Promise((resolve, reject) => {
    const payload = body === undefined ? "" : JSON.stringify(body);

    const headers = {
      ...(auth
        ? { Authorization: `Bearer ${signToken(currentUser._id)}` }
        : {}),
      ...(body !== undefined
        ? {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payload),
          }
        : {}),
    };

    const client = http.request(
      { host: "127.0.0.1", port, path, method, headers },
      (response) => {
        let responseBody = "";
        response.setEncoding("utf8");

        response.on("data", (chunk) => {
          responseBody += chunk;
        });

        response.on("end", () => {
          resolve({
            statusCode: response.statusCode,
            body: JSON.parse(responseBody),
          });
        });
      }
    );

    client.on("error", reject);

    if (payload) client.write(payload);
    client.end();
  });

const engineerId = "507f1f77bcf86cd799439011";
const adminId = "507f1f77bcf86cd799439010";
const otherId = "507f1f77bcf86cd799439099";
const incidentId = "507f1f77bcf86cd799439013";
const serviceId = "507f1f77bcf86cd799439012";
const postmortemId = "507f1f77bcf86cd799439014";

const incident = (overrides = {}) => ({
  _id: incidentId,
  serviceId,
  ownerId: engineerId,
  reportedBy: engineerId,
  status: "resolved",
  ...overrides,
});

const postmortem = (overrides = {}) => ({
  _id: postmortemId,
  incidentId,
  serviceId,
  ownerId: engineerId,
  createdBy: engineerId,
  title: "API outage postmortem",
  summary: "Summary of the outage",
  impact: "API requests were unavailable",
  rootCause: "Database connection exhaustion",
  contributingFactors: "",
  resolution: "Connection pool configuration corrected",
  lessonsLearned: "",
  status: "draft",
  toObject() {
    return { ...this };
  },
  ...overrides,
});

const mockQuery = (value) => ({
  sort: async () => value,
  then: (resolve, reject) =>
    Promise.resolve(value).then(resolve, reject),
});

test.before(async () => {
  process.env.JWT_EXPIRES_IN = "15m";

  User.findById = () => ({
    select: async () => currentUser,
  });

  server = http.createServer(app);

  await new Promise((resolve) =>
    server.listen(0, "127.0.0.1", resolve)
  );

  port = server.address().port;
});

test.after(async () => {
  User.findById = originals.userFindById;
  Incident.findOne = originals.incidentFindOne;
  Postmortem.create = originals.postmortemCreate;
  Postmortem.find = originals.postmortemFind;
  Postmortem.findOne = originals.postmortemFindOne;
  Postmortem.findOneAndUpdate = originals.postmortemUpdate;

  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve()))
  );
});

test.beforeEach(() => {
  currentUser = {
    _id: engineerId,
    role: "Engineer",
    isActive: true,
  };

  Incident.findOne = () => mockQuery(incident());

  Postmortem.create = async (data) => postmortem(data);

  Postmortem.find = () => mockQuery([postmortem()]);

  Postmortem.findOne = () => mockQuery(postmortem());

  Postmortem.findOneAndUpdate = async (filter, update) =>
    postmortem({
      ...(update.$set || {}),
      status: filter.status?.$in
        ? "draft"
        : update.$set?.status || "draft",
    });
});


test("requires authentication and keeps Viewer read-only", async () => {
  const unauthenticated = await request(
    "GET",
    "/api/postmortems",
    undefined,
    false
  );

  assert.equal(unauthenticated.statusCode, 401);

  currentUser.role = "Viewer";

  const list = await request("GET", "/api/postmortems");

  const create = await request("POST", "/api/postmortems", {
    incidentId,
    title: "API outage postmortem",
    summary: "Summary",
    impact: "Impact",
    rootCause: "Root cause",
    resolution: "Resolution",
  });

  const update = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}`,
    { title: "Updated title" }
  );

  assert.deepEqual(
    [list.statusCode, create.statusCode, update.statusCode],
    [200, 403, 403]
  );
});

test("creates a postmortem with ownership derived from the incident", async () => {
  let created;

  Postmortem.create = async (data) => {
    created = data;
    return postmortem(data);
  };

  const response = await request("POST", "/api/postmortems", {
    incidentId,
    title: "API outage postmortem",
    summary: "Summary",
    impact: "Impact",
    rootCause: "Root cause",
    resolution: "Resolution",
    ownerId: otherId,
    serviceId: otherId,
    createdBy: otherId,
    status: "published",
  });

  assert.equal(response.statusCode, 201);
  assert.equal(String(created.incidentId), incidentId);
  assert.equal(String(created.serviceId), serviceId);
  assert.equal(String(created.ownerId), engineerId);
  assert.equal(String(created.createdBy), engineerId);
  assert.equal(created.status, undefined);
  assert.equal(response.body.data.postmortem.status, "draft");
});

test("rejects postmortem creation for unresolved incidents", async () => {
  Incident.findOne = () =>
    mockQuery(incident({ status: "investigating" }));

  const response = await request("POST", "/api/postmortems", {
    incidentId,
    title: "API outage postmortem",
    summary: "Summary",
    impact: "Impact",
    rootCause: "Root cause",
    resolution: "Resolution",
  });

  assert.equal(response.statusCode, 400);
});

test("returns 404 for inaccessible incidents", async () => {
  Incident.findOne = () => mockQuery(null);

  const response = await request("POST", "/api/postmortems", {
    incidentId,
    title: "API outage postmortem",
    summary: "Summary",
    impact: "Impact",
    rootCause: "Root cause",
    resolution: "Resolution",
  });

  assert.equal(response.statusCode, 404);
});

test("returns 409 when an incident already has a postmortem", async () => {
  Postmortem.create = async () => {
    const error = new Error("Duplicate key");
    error.code = 11000;
    throw error;
  };

  const response = await request("POST", "/api/postmortems", {
    incidentId,
    title: "API outage postmortem",
    summary: "Summary",
    impact: "Impact",
    rootCause: "Root cause",
    resolution: "Resolution",
  });

  assert.equal(response.statusCode, 409);
});

test("scopes non-Admin postmortem reads by owner", async () => {
  let filter;

  Postmortem.find = (query) => {
    filter = query;
    return mockQuery([postmortem()]);
  };

  const response = await request("GET", "/api/postmortems");

  assert.equal(response.statusCode, 200);
  assert.equal(String(filter.ownerId), engineerId);
});

test("allows Admin to read postmortems across owners", async () => {
  currentUser = {
    _id: adminId,
    role: "Admin",
    isActive: true,
  };

  let filter;

  Postmortem.find = (query) => {
    filter = query;
    return mockQuery([postmortem()]);
  };

  const response = await request("GET", "/api/postmortems");

  assert.equal(response.statusCode, 200);
  assert.equal(filter.ownerId, undefined);
});

test("allows an Engineer to move a draft into review", async () => {
  let filter;
  let update;

  Postmortem.findOneAndUpdate = async (query, changes) => {
    filter = query;
    update = changes;
    return postmortem({ status: "in_review" });
  };

  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}/status`,
    { status: "in_review" }
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(filter.status, "draft");
  assert.equal(update.$set.status, "in_review");
});

test("prevents Engineers from publishing postmortems", async () => {
  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}/status`,
    { status: "published" }
  );

  assert.equal(response.statusCode, 403);
});

test("allows only Admins to publish postmortems", async () => {
  currentUser = {
    _id: adminId,
    role: "Admin",
    isActive: true,
  };

  let update;

  Postmortem.findOne = () =>
    mockQuery(postmortem({ status: "in_review" }));

  Postmortem.findOneAndUpdate = async (filter, changes) => {
    update = changes;
    return postmortem({
      status: "published",
      publishedAt: changes.$set.publishedAt,
    });
  };

  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}/status`,
    { status: "published" }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(update.$set.status, "published");
  assert.ok(update.$set.publishedAt instanceof Date);
  assert.ok(response.body.data.postmortem.publishedAt);
});

test("rejects invalid postmortem lifecycle transitions", async () => {
  currentUser = {
    _id: adminId,
    role: "Admin",
    isActive: true,
  };

  Postmortem.findOne = () =>
    mockQuery(postmortem({ status: "draft" }));

  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}/status`,
    { status: "published" }
  );

  assert.equal(response.statusCode, 400);
});

test("rejects stale concurrent postmortem status updates", async () => {
  Postmortem.findOneAndUpdate = async () => null;

  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}/status`,
    { status: "in_review" }
  );

  assert.equal(response.statusCode, 409);
});

test("does not edit published postmortems", async () => {
  Postmortem.findOneAndUpdate = async () => null;

  Postmortem.findOne = () =>
    mockQuery(postmortem({ status: "published" }));

  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}`,
    { title: "Changed title" }
  );

  assert.equal(response.statusCode, 409);
});

test("uses an atomic status filter when editing postmortems", async () => {
  let filter;

  Postmortem.findOneAndUpdate = async (query) => {
    filter = query;
    return postmortem({ title: "Updated title" });
  };

  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}`,
    { title: "Updated title" }
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(filter.status, {
    $in: ["draft", "in_review"],
  });
});

test("returns 404 for missing postmortems", async () => {
  Postmortem.findOne = () => mockQuery(null);

  const response = await request(
    "GET",
    `/api/postmortems/${postmortemId}`
  );

  assert.equal(response.statusCode, 404);
});

test("rejects invalid postmortem IDs", async () => {
  const response = await request(
    "GET",
    "/api/postmortems/not-a-valid-id"
  );

  assert.equal(response.statusCode, 400);
});

test("rejects empty postmortem updates", async () => {
  const response = await request(
    "PATCH",
    `/api/postmortems/${postmortemId}`,
    {}
  );

  assert.equal(response.statusCode, 400);
});

test("returns 404 when an incident has no postmortem", async () => {
  Postmortem.findOne = () => mockQuery(null);

  const response = await request(
    "GET",
    `/api/postmortems/incident/${incidentId}`
  );

  assert.equal(response.statusCode, 404);
});
