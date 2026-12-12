const assert = require("node:assert/strict");
const test = require("node:test");
const mongoose = require("mongoose");

const IncidentEvent = require("../../src/models/IncidentEvent");
const {
  recordIncidentEvents,
} = require("../../src/services/incidentTimelineService");

test("records multiple timeline events using the supplied session", async (t) => {
  const originalCreate = IncidentEvent.create;
  let capturedDocuments;
  let capturedOptions;

  IncidentEvent.create = async (documents, options) => {
    capturedDocuments = documents;
    capturedOptions = options;
    return documents;
  };

  t.after(() => {
    IncidentEvent.create = originalCreate;
  });

  const session = { id: "test-session" };
  const incidentId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const ownerId = new mongoose.Types.ObjectId();
  const actorId = new mongoose.Types.ObjectId();
  const deploymentId = new mongoose.Types.ObjectId();

  const events = [
    {
      incidentId,
      serviceId,
      ownerId,
      actorId,
      eventType: "status_changed",
      previousValue: "open",
      newValue: "investigating",
    },
    {
      incidentId,
      serviceId,
      ownerId,
      actorId,
      eventType: "deployment_linked",
      deploymentId,
    },
  ];

  const result = await recordIncidentEvents(events, session);

  assert.equal(capturedDocuments.length, 2);
  assert.equal(capturedOptions.session, session);
  assert.equal(capturedDocuments[0].eventType, "status_changed");
  assert.equal(capturedDocuments[1].eventType, "deployment_linked");
  assert.equal(capturedDocuments[1].deploymentId, deploymentId);
  assert.equal(result.length, 2);
});

test("returns an empty array when no events are supplied", async () => {
  const result = await recordIncidentEvents([], undefined);

  assert.deepEqual(result, []);
});

test("rejects event recording without a session", async () => {
  await assert.rejects(
    recordIncidentEvents(
      [{
        incidentId: new mongoose.Types.ObjectId(),
        eventType: "incident_created",
      }],
      undefined
    ),
    /MongoDB session is required/
  );
});

test("omits optional fields when they are not supplied", async (t) => {
  const originalCreate = IncidentEvent.create;
  let capturedDocuments;

  IncidentEvent.create = async (documents) => {
    capturedDocuments = documents;
    return documents;
  };

  t.after(() => {
    IncidentEvent.create = originalCreate;
  });

  const event = {
    incidentId: new mongoose.Types.ObjectId(),
    serviceId: new mongoose.Types.ObjectId(),
    ownerId: new mongoose.Types.ObjectId(),
    actorId: new mongoose.Types.ObjectId(),
    eventType: "incident_created",
  };

  await recordIncidentEvents([event], { id: "test-session" });

  assert.equal("previousValue" in capturedDocuments[0], false);
  assert.equal("newValue" in capturedDocuments[0], false);
  assert.equal("deploymentId" in capturedDocuments[0], false);
});

test("runs callback inside a transaction and ends the session", async (t) => {
  const originalStartSession = mongoose.startSession;
  const calls = [];

  mongoose.startSession = async () => ({
    withTransaction: async (callback) => {
      calls.push("transaction-started");
      await callback({ id: "mock-session" });
      calls.push("transaction-committed");
    },
    endSession: async () => calls.push("session-ended"),
  });

  t.after(() => {
    mongoose.startSession = originalStartSession;
  });

  const { withIncidentTransaction } = require(
    "../../src/services/incidentTimelineService"
  );

  const result = await withIncidentTransaction(async (session) => {
    assert.equal(session.id, "mock-session");
    return "completed";
  });

  assert.equal(result, "completed");
  assert.deepEqual(calls, [
    "transaction-started",
    "transaction-committed",
    "session-ended",
  ]);
});

test("ends the session when a transaction fails", async (t) => {
  const originalStartSession = mongoose.startSession;
  let sessionEnded = false;

  mongoose.startSession = async () => ({
    withTransaction: async () => {
      throw new Error("Simulated transaction failure");
    },
    endSession: async () => {
      sessionEnded = true;
    },
  });

  t.after(() => {
    mongoose.startSession = originalStartSession;
  });

  const { withIncidentTransaction } = require(
    "../../src/services/incidentTimelineService"
  );

  await assert.rejects(
    withIncidentTransaction(async () => "unused"),
    /Simulated transaction failure/
  );

  assert.equal(sessionEnded, true);
});