const Order = require("../models/Order");

const {
  assertStoreAccess,
  accessError
} = require("../middleware/storeAccess");

async function markPacked({
  user,
  branchId,
  orderId
}, dependencies = {}) {
  const authorizeStore =
    dependencies.authorizeStore || assertStoreAccess;

  const orders =
    dependencies.orders || Order;

  if (
    typeof orderId !== "string" ||
    !orderId.trim() ||
    orderId.length > 150
  ) {
    throw accessError("Invalid order ID.",400);
  }

  const store = await authorizeStore(
    user,
    branchId,
    "MANAGE_PACKING"
  );

  const result = await orders.updateOne(
    {
      orderId,
      "store.branchId": store._id,
      "store.organizationId": store.organizationId,
      status: "Confirmed"
    },
    {
      $set: {
        status: "Packed"
      },
      $inc: {
        __v: 1
      },
      $push: {
        statusHistory: {
          status: "Packed",
          message: "Your order has been packed successfully.",
          updatedAt: new Date()
        }
      }
    },
    {
      runValidators: true
    }
  );

  if (result.modifiedCount !== 1) {
    throw accessError(
      "Order is unavailable or no longer awaiting packing.",
      409
    );
  }

  return {
    orderId,
    status: "Packed"
  };
}

module.exports = { markPacked };
