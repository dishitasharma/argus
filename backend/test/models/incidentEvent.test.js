
const assert = require("node:assert/strict");
const test = require("node:test");
const mongoose = require("mongoose");
const IncidentEvent = require("../../src/models/IncidentEvent");

const validEvent = {
  incidentId: new mongoose.Types.ObjectId(),
  serviceId: new mongoose.Types.ObjectId(),
  ownerId: new mongoose.Types.ObjectId(),
  actorId: new mongoose.Types.ObjectId(),
  eventType: "status_changed",
  previousValue: "open",
  newValue: "investigating",
};

test("accepts a valid incident event", async () => {
  const event = new IncidentEvent(validEvent);
  await event.validate();

  assert.equal(event.eventType, "status_changed");
  assert.ok(event.createdAt === undefined);
});

test("requires incident, service, owner, actor and event type", async () => {
  const requiredFields = [
    "incidentId",
    "serviceId",
    "ownerId",
    "actorId",
    "eventType",
  ];

  for (const field of requiredFields) {
    const event = new IncidentEvent({
      ...validEvent,
      [field]: undefined,
    });

    await assert.rejects(
      event.validate(),
      (error) => error.name === "ValidationError" &&
        Boolean(error.errors[field])
    );
  }
});

test("accepts all supported event types", async () => {
  const eventTypes = [
    "incident_created",
    "status_changed",
    "assignment_changed",
    "severity_changed",
    "deployment_linked",
    "deployment_unlinked",
  ];

  for (const eventType of eventTypes) {
    const event = new IncidentEvent({ ...validEvent, eventType });
    await event.validate();
  }
});

test("rejects unsupported event types", async () => {
  const event = new IncidentEvent({
    ...validEvent,
    eventType: "incident_deleted",
  });

  await assert.rejects(
    event.validate(),
    (error) => error.name === "ValidationError" &&
      Boolean(error.errors.eventType)
  );
});

test("rejects invalid ObjectId references", async () => {
  const event = new IncidentEvent({
    ...validEvent,
    incidentId: "not-a-valid-id",
  });

  await assert.rejects(
    event.validate(),
    (error) => error.name === "ValidationError" &&
      Boolean(error.errors.incidentId)
  );
});

test("marks historical event fields as immutable", () => {
  const immutableFields = [
    "incidentId",
    "serviceId",
    "ownerId",
    "actorId",
    "eventType",
    "previousValue",
    "newValue",
    "deploymentId",
  ];

  for (const field of immutableFields) {
    assert.equal(
      IncidentEvent.schema.path(field).options.immutable,
      true,
      `${field} should be immutable`
    );
  }
});

test("defines timeline indexes", () => {
  const indexes = IncidentEvent.schema.indexes();

  assert.ok(indexes.some(([fields]) =>
    fields.incidentId === 1 && fields.createdAt === -1
  ));

  assert.ok(indexes.some(([fields]) =>
    fields.ownerId === 1 && fields.createdAt === -1
  ));
});

test("uses createdAt without updatedAt", () => {
  assert.equal(IncidentEvent.schema.options.timestamps.createdAt, true);
  assert.equal(IncidentEvent.schema.options.timestamps.updatedAt, false);
});
