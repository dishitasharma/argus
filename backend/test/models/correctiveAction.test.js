
const assert = require("node:assert/strict");
const test = require("node:test");
const mongoose = require("mongoose");
const CorrectiveAction = require("../../src/models/CorrectiveAction");

const validAction = {
  postmortemId: new mongoose.Types.ObjectId(),
  incidentId: new mongoose.Types.ObjectId(),
  serviceId: new mongoose.Types.ObjectId(),
  ownerId: new mongoose.Types.ObjectId(),
  title: "Add database connection monitoring",
  description: "Implement monitoring and alerts for connection pool usage.",
  assignedTo: new mongoose.Types.ObjectId(),
  priority: "high",
  dueDate: new Date("2027-01-15"),
};

test("accepts a valid corrective action", async () => {
  const action = new CorrectiveAction(validAction);
  await action.validate();

  assert.equal(action.status, "open");
  assert.equal(action.priority, "high");
  assert.equal(action.completedAt, undefined);
});

test("requires parent references, title and description", async () => {
  const requiredFields = [
    "postmortemId",
    "incidentId",
    "serviceId",
    "ownerId",
    "title",
    "description",
  ];

  for (const field of requiredFields) {
    const action = new CorrectiveAction({
      ...validAction,
      [field]: undefined,
    });

    await assert.rejects(
      action.validate(),
      (error) =>
        error.name === "ValidationError" &&
        Boolean(error.errors[field])
    );
  }
});

test("accepts all supported priorities", async () => {
  for (const priority of ["low", "medium", "high", "critical"]) {
    const action = new CorrectiveAction({
      ...validAction,
      priority,
    });

    await action.validate();
  }
});

test("rejects unsupported priorities", async () => {
  const action = new CorrectiveAction({
    ...validAction,
    priority: "urgent",
  });

  await assert.rejects(
    action.validate(),
    (error) =>
      error.name === "ValidationError" &&
      Boolean(error.errors.priority)
  );
});

test("accepts all supported action statuses", async () => {
  for (const status of [
    "open",
    "in_progress",
    "completed",
    "cancelled",
  ]) {
    const action = new CorrectiveAction({
      ...validAction,
      status,
    });

    await action.validate();
  }
});

test("rejects unsupported action statuses", async () => {
  const action = new CorrectiveAction({
    ...validAction,
    status: "blocked",
  });

  await assert.rejects(
    action.validate(),
    (error) =>
      error.name === "ValidationError" &&
      Boolean(error.errors.status)
  );
});

test("rejects invalid ObjectId references", async () => {
  const action = new CorrectiveAction({
    ...validAction,
    postmortemId: "invalid-id",
  });

  await assert.rejects(
    action.validate(),
    (error) =>
      error.name === "ValidationError" &&
      Boolean(error.errors.postmortemId)
  );
});

test("marks parent and ownership references as immutable", () => {
  for (const field of [
    "postmortemId",
    "incidentId",
    "serviceId",
    "ownerId",
  ]) {
    assert.equal(
      CorrectiveAction.schema.path(field).options.immutable,
      true,
      `${field} should be immutable`
    );
  }
});

test("defines corrective action indexes", () => {
  const indexes = CorrectiveAction.schema.indexes();

  assert.ok(indexes.some(([fields]) =>
    fields.postmortemId === 1 && fields.createdAt === -1
  ));

  assert.ok(indexes.some(([fields]) =>
    fields.ownerId === 1 &&
    fields.status === 1 &&
    fields.dueDate === 1
  ));

  assert.ok(indexes.some(([fields]) =>
    fields.assignedTo === 1 &&
    fields.status === 1 &&
    fields.dueDate === 1
  ));
});
