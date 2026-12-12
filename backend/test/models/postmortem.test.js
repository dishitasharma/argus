
const assert = require("node:assert/strict");
const test = require("node:test");
const mongoose = require("mongoose");
const Postmortem = require("../../src/models/Postmortem");

const validPostmortem = {
  incidentId: new mongoose.Types.ObjectId(),
  serviceId: new mongoose.Types.ObjectId(),
  ownerId: new mongoose.Types.ObjectId(),
  createdBy: new mongoose.Types.ObjectId(),
  title: "Database outage postmortem",
  summary: "A database outage affected the application.",
  impact: "Users experienced intermittent service disruption.",
  rootCause: "A database connection pool was exhausted.",
  contributingFactors: "Insufficient connection monitoring.",
  resolution: "Connection limits were adjusted.",
  lessonsLearned: "Add connection pool monitoring.",
};

test("accepts a valid postmortem", async () => {
  const postmortem = new Postmortem(validPostmortem);
  await postmortem.validate();

  assert.equal(postmortem.status, "draft");
  assert.equal(postmortem.title, validPostmortem.title);
  assert.equal(postmortem.publishedAt, undefined);
});

test("requires incident, service, owner, creator and core analysis fields", async () => {
  const requiredFields = [
    "incidentId",
    "serviceId",
    "ownerId",
    "createdBy",
    "title",
    "summary",
    "impact",
    "rootCause",
    "resolution",
  ];

  for (const field of requiredFields) {
    const postmortem = new Postmortem({
      ...validPostmortem,
      [field]: undefined,
    });

    await assert.rejects(
      postmortem.validate(),
      (error) =>
        error.name === "ValidationError" &&
        Boolean(error.errors[field])
    );
  }
});

test("accepts all supported postmortem statuses", async () => {
  for (const status of ["draft", "in_review", "published"]) {
    const postmortem = new Postmortem({
      ...validPostmortem,
      status,
    });

    await postmortem.validate();
  }
});

test("rejects unsupported postmortem statuses", async () => {
  const postmortem = new Postmortem({
    ...validPostmortem,
    status: "archived",
  });

  await assert.rejects(
    postmortem.validate(),
    (error) =>
      error.name === "ValidationError" &&
      Boolean(error.errors.status)
  );
});

test("rejects invalid ObjectId references", async () => {
  const postmortem = new Postmortem({
    ...validPostmortem,
    incidentId: "invalid-id",
  });

  await assert.rejects(
    postmortem.validate(),
    (error) =>
      error.name === "ValidationError" &&
      Boolean(error.errors.incidentId)
  );
});

test("enforces unique incident references", () => {
  const index = Postmortem.schema.indexes().find(([fields, options]) =>
    fields.incidentId === 1 && options.unique === true
  );

  assert.ok(index, "incidentId should have a unique index");
});

test("marks relationship and creator fields as immutable", () => {
  for (const field of [
    "incidentId",
    "serviceId",
    "ownerId",
    "createdBy",
  ]) {
    assert.equal(
      Postmortem.schema.path(field).options.immutable,
      true,
      `${field} should be immutable`
    );
  }
});

test("defines owner and service listing indexes", () => {
  const indexes = Postmortem.schema.indexes();

  assert.ok(indexes.some(([fields]) =>
    fields.ownerId === 1 && fields.createdAt === -1
  ));

  assert.ok(indexes.some(([fields]) =>
    fields.serviceId === 1 && fields.createdAt === -1
  ));
});

test("uses timestamps", () => {
  assert.equal(Postmortem.schema.options.timestamps, true);
});
