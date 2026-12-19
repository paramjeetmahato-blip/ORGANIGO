const Notification = require("../models/Notification");

const categories = new Set([
  "ORDER",
  "INVENTORY",
  "PAYMENT",
  "REFUND",
  "SETTLEMENT",
  "SUBSCRIPTION",
  "KITCHEN",
  "DELIVERY",
  "SECURITY",
  "SYSTEM"
]);

const priorities = new Set([
  "LOW",
  "MEDIUM",
  "HIGH",
  "CRITICAL"
]);

function validId(value) {
  return /^[a-fA-F0-9]{24}$/.test(String(value || ""));
}

function cleanText(value, maxLength) {
  if (typeof value !== "string") {
    throw new Error("Invalid notification text.");
  }

  const text = value.trim();

  if (!text || text.length > maxLength) {
    throw new Error("Invalid notification text length.");
  }

  return text;
}

function validateNotification(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid notification.");
  }

  if (!validId(input.recipientId)) {
    throw new Error("Invalid recipient.");
  }

  if (input.organizationId != null &&
      !validId(input.organizationId)) {
    throw new Error("Invalid organization.");
  }

  if (input.branchId != null &&
      (!validId(input.branchId) || !input.organizationId)) {
    throw new Error("Invalid branch scope.");
  }

  if (!categories.has(input.category)) {
    throw new Error("Invalid notification category.");
  }

  const priority = input.priority ?? "MEDIUM";

  if (!priorities.has(priority)) {
    throw new Error("Invalid notification priority.");
  }

  return {
    recipientId: input.recipientId,
    organizationId: input.organizationId ?? null,
    branchId: input.branchId ?? null,
    category: input.category,
    priority,
    title: cleanText(input.title, 120),
    message: cleanText(input.message, 500),
    eventKey: cleanText(input.eventKey, 200),
    referenceId: input.referenceId
      ? cleanText(input.referenceId, 100)
      : ""
  };
}

async function createNotification(input, { session = null } = {}) {
  const data = validateNotification(input);

  const filter = {
    recipientId: data.recipientId,
    eventKey: data.eventKey
  };

  try {
    return await Notification.findOneAndUpdate(
      filter,
      {
        $setOnInsert: {
          ...data,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      },
      {
        upsert: true,
        returnDocument: "after",
        runValidators: true,
        setDefaultsOnInsert: true,
        timestamps: false,
        session
      }
    );
  } catch (error) {
    if (error.code === 11000 && !session) {
      const existing = await Notification.findOne(filter);
      if (existing) return existing;
    }

    throw error;
  }
}

module.exports = {
  validateNotification,
  createNotification
};
