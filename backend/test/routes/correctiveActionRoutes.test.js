
const assert = require("node:assert/strict");
const http = require("node:http");
const test = require("node:test");

const app = require("../../src/app");
const CorrectiveAction = require("../../src/models/CorrectiveAction");
const Postmortem = require("../../src/models/Postmortem");
const User = require("../../src/models/User");
const { signToken } = require("../../src/utils/jwt");

process.env.JWT_SECRET = "stage10-action-test-secret-long-enough-123";

const originals = {
  userFindById: User.findById,
  userFindOne: User.findOne,
  postmortemFindOne: Postmortem.findOne,
  actionCreate: CorrectiveAction.create,
  actionFind: CorrectiveAction.find,
  actionFindOne: CorrectiveAction.findOne,
  actionUpdate: CorrectiveAction.findOneAndUpdate,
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
const serviceId = "507f1f77bcf86cd799439012";
const incidentId = "507f1f77bcf86cd799439013";
const postmortemId = "507f1f77bcf86cd799439014";
const actionId = "507f1f77bcf86cd799439015";

const postmortem = (overrides = {}) => ({
  _id: postmortemId,
  incidentId,
  serviceId,
  ownerId: engineerId,
  status: "published",
  ...overrides,
});

const action = (overrides = {}) => ({
  _id: actionId,
  postmortemId,
  incidentId,
  serviceId,
  ownerId: engineerId,
  title: "Increase database connection capacity",
  description: "Review and adjust the database connection pool",
  assignedTo: engineerId,
  priority: "high",
  status: "open",
  dueDate: undefined,
  completedAt: undefined,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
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
  User.findOne = originals.userFindOne;
  Postmortem.findOne = originals.postmortemFindOne;
  CorrectiveAction.create = originals.actionCreate;
  CorrectiveAction.find = originals.actionFind;
  CorrectiveAction.findOne = originals.actionFindOne;
  CorrectiveAction.findOneAndUpdate = originals.actionUpdate;

  await new Promise((resolve, reject) =>
    server.close((error) =>
      error ? reject(error) : resolve()
    )
  );
});

test.beforeEach(() => {
  currentUser = {
    _id: engineerId,
    role: "Engineer",
    isActive: true,
  };

  User.findOne = () => mockQuery({
    _id: engineerId,
    role: "Engineer",
    isActive: true,
  });

  Postmortem.findOne = () => mockQuery(postmortem());

  CorrectiveAction.create = async (data) => action(data);

  CorrectiveAction.find = () => mockQuery([action()]);

  CorrectiveAction.findOne = () => mockQuery(action());

  CorrectiveAction.findOneAndUpdate = async (filter, update) =>
    action({
      ...(update.$set || {}),
      status: update.$set?.status || "open",
    });
});


const validActionBody = {
  title: "Improve database resilience",
  description: "Review database connection pool configuration",
  priority: "high",
};

test("requires authentication and keeps Viewer read-only", async () => {
  const unauthenticated = await request(
    "GET",
    `/api/postmortems/${postmortemId}/actions`,
    undefined,
    false
  );

  assert.equal(unauthenticated.statusCode, 401);

  currentUser.role = "Viewer";

  const list = await request(
    "GET",
    `/api/postmortems/${postmortemId}/actions`
  );

  const create = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    validActionBody
  );

  const update = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}`,
    { title: "Updated action" }
  );

  const status = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "in_progress" }
  );

  assert.deepEqual(
    [
      list.statusCode,
      create.statusCode,
      update.statusCode,
      status.statusCode,
    ],
    [200, 403, 403, 403]
  );
});

test("creates an action with ownership derived from its postmortem", async () => {
  let created;

  CorrectiveAction.create = async (data) => {
    created = data;
    return action(data);
  };

  const response = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    {
      ...validActionBody,
      ownerId: otherId,
      serviceId: otherId,
      incidentId: otherId,
      postmortemId: otherId,
      status: "completed",
      completedAt: new Date(),
    }
  );

  assert.equal(response.statusCode, 201);
  assert.equal(String(created.postmortemId), postmortemId);
  assert.equal(String(created.incidentId), incidentId);
  assert.equal(String(created.serviceId), serviceId);
  assert.equal(String(created.ownerId), engineerId);
  assert.equal(created.status, undefined);
  assert.equal(created.completedAt, undefined);
});

test("allows actions to be created for published postmortems", async () => {
  Postmortem.findOne = () =>
    mockQuery(postmortem({ status: "published" }));

  const response = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    validActionBody
  );

  assert.equal(response.statusCode, 201);
});

test("returns 404 when the parent postmortem is inaccessible", async () => {
  Postmortem.findOne = () => mockQuery(null);

  const response = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    validActionBody
  );

  assert.equal(response.statusCode, 404);
});

test("rejects invalid corrective action fields", async () => {
  const response = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    {
      title: "x",
      description: "",
      priority: "urgent",
    }
  );

  assert.equal(response.statusCode, 400);
});

test("lists actions with owner scoping", async () => {
  let filter;

  CorrectiveAction.find = (query) => {
    filter = query;
    return mockQuery([action()]);
  };

  const response = await request(
    "GET",
    `/api/postmortems/${postmortemId}/actions`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(String(filter.ownerId), engineerId);
});

test("allows Admin to list actions across owners", async () => {
  currentUser = {
    _id: adminId,
    role: "Admin",
    isActive: true,
  };

  let filter;

  CorrectiveAction.find = (query) => {
    filter = query;
    return mockQuery([action()]);
  };

  const response = await request(
    "GET",
    `/api/postmortems/${postmortemId}/actions`
  );

  assert.equal(response.statusCode, 200);
  assert.equal(filter.ownerId, undefined);
});

test("validates assignees as active Engineers who own the service", async () => {
  User.findOne = () => mockQuery({
    _id: engineerId,
    role: "Engineer",
    isActive: true,
  });

  const response = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    {
      ...validActionBody,
      assignedTo: engineerId,
    }
  );

  assert.equal(response.statusCode, 201);
});

test("rejects inactive or unauthorized assignees", async () => {
  User.findOne = () => mockQuery({
    _id: otherId,
    role: "Engineer",
    isActive: true,
  });

  const response = await request(
    "POST",
    `/api/postmortems/${postmortemId}/actions`,
    {
      ...validActionBody,
      assignedTo: otherId,
    }
  );

  assert.equal(response.statusCode, 400);
});

test("requires an explicit assignment value", async () => {
  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/assignment`,
    {}
  );

  assert.equal(response.statusCode, 400);
});

test("allows an Engineer to clear an assignment explicitly", async () => {
  let update;

  CorrectiveAction.findOneAndUpdate = async (filter, changes) => {
    update = changes;
    return action({ assignedTo: null });
  };

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/assignment`,
    { assignedTo: null }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(update.$set.assignedTo, null);
});

test("rejects assignment to another user", async () => {
  User.findOne = () => mockQuery({
    _id: otherId,
    role: "Engineer",
    isActive: true,
  });

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/assignment`,
    { assignedTo: otherId }
  );

  assert.equal(response.statusCode, 400);
});

test("updates action fields atomically while active", async () => {
  let filter;
  let update;

  CorrectiveAction.findOneAndUpdate = async (query, changes) => {
    filter = query;
    update = changes;
    return action({ title: "Updated action" });
  };

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}`,
    { title: "Updated action" }
  );

  assert.equal(response.statusCode, 200);
  assert.deepEqual(filter.status, {
    $in: ["open", "in_progress"],
  });
  assert.equal(update.$set.title, "Updated action");
});

test("prevents editing completed actions", async () => {
  CorrectiveAction.findOneAndUpdate = async () => null;
  CorrectiveAction.findOne = () =>
    mockQuery(action({ status: "completed" }));

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}`,
    { title: "Changed action" }
  );

  assert.equal(response.statusCode, 409);
});

test("allows open actions to move into progress", async () => {
  let filter;

  CorrectiveAction.findOneAndUpdate = async (query, update) => {
    filter = query;
    return action({ status: update.$set.status });
  };

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "in_progress" }
  );

  assert.equal(response.statusCode, 200);
  assert.equal(filter.status, "open");
});

test("sets completedAt when an action is completed", async () => {
  let update;

  CorrectiveAction.findOne = () =>
    mockQuery(action({ status: "in_progress" }));

  CorrectiveAction.findOneAndUpdate = async (filter, changes) => {
    update = changes;
    return action({
      status: "completed",
      completedAt: changes.$set.completedAt,
    });
  };

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "completed" }
  );

  assert.equal(response.statusCode, 200);
  assert.ok(update.$set.completedAt instanceof Date);
});

test("rejects skipping the in-progress state", async () => {
  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "completed" }
  );

  assert.equal(response.statusCode, 400);
});

test("protects terminal actions from further status changes", async () => {
  CorrectiveAction.findOne = () =>
    mockQuery(action({ status: "completed" }));

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "open" }
  );

  assert.equal(response.statusCode, 400);
});

test("returns 409 for concurrent status updates", async () => {
  CorrectiveAction.findOneAndUpdate = async () => null;

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "in_progress" }
  );

  assert.equal(response.statusCode, 409);
});

test("rejects invalid corrective action IDs", async () => {
  const response = await request(
    "PATCH",
    "/api/corrective-actions/not-a-valid-id/status",
    { status: "in_progress" }
  );

  assert.equal(response.statusCode, 400);
});

test("returns 404 for inaccessible corrective actions", async () => {
  CorrectiveAction.findOne = () => mockQuery(null);

  const response = await request(
    "PATCH",
    `/api/corrective-actions/${actionId}/status`,
    { status: "in_progress" }
  );

  assert.equal(response.statusCode, 404);
});
