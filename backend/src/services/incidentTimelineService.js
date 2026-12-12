const mongoose = require("mongoose");
const IncidentEvent = require("../models/IncidentEvent");

const withIncidentTransaction = async (callback) => {
  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async (transactionSession) => {
      result = await callback(transactionSession);
    });

    return result;
  } finally {
    await session.endSession();
  }
};

/**
 * Records append-only timeline events inside the caller's transaction.
 */
const recordIncidentEvents = async (events, session) => {
  if (!Array.isArray(events) || events.length === 0) {
    return [];
  }

  if (!session) {
    throw new Error("A MongoDB session is required to record timeline events.");
  }

  const documents = events.map((event) => ({
    incidentId: event.incidentId,
    serviceId: event.serviceId,
    ownerId: event.ownerId,
    actorId: event.actorId,
    eventType: event.eventType,
    ...(event.previousValue !== undefined && {
      previousValue: event.previousValue,
    }),
    ...(event.newValue !== undefined && {
      newValue: event.newValue,
    }),
    ...(event.deploymentId && {
      deploymentId: event.deploymentId,
    }),
  }));

  return IncidentEvent.create(documents, { session });
};

module.exports = {
  withIncidentTransaction,
  recordIncidentEvents,
};