"use strict";

const {
  resolveAssignmentStatus
} = require("./riderWorkflow");

function serializeRiderOrder(order) {
  let assignmentStatus;

  try {
    assignmentStatus = resolveAssignmentStatus(order);
  } catch {
    return null;
  }

  const assigned =
    assignmentStatus === "ASSIGNED" &&
    order.status === "Packed";

  const accepted =
    assignmentStatus === "ACCEPTED" &&
    order.status === "Packed";

  const activePickup =
    assignmentStatus === "PICKED_UP" &&
    order.status === "Out for Delivery";

  const completed =
    assignmentStatus === "COMPLETED" &&
    order.status === "Delivered";

  if (!assigned && !accepted && !activePickup && !completed) {
    return null;
  }

  const result = {
    orderId: order.orderId,
    status: order.status,
    riderAssignmentStatus: assignmentStatus,
    createdAt: order.createdAt,
    orderDate: order.orderDate,
    riderAssignedAt: order.riderAssignedAt,
    riderAcceptedAt: order.riderAcceptedAt,
    riderPickedUpAt: order.riderPickedUpAt,
    riderCompletedAt: order.riderCompletedAt,

    store: {
      name: order.store?.name,
      code: order.store?.code,
      ...(completed ? {} : {
        address: order.store?.address
      })
    },

    deliveryDistance: order.deliveryDistance,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    items: []
  };

  if (accepted || activePickup) {
    result.items = (order.items || []).map(item => ({
      name: item.name,
      quantity: item.quantity,
      unit: item.unit
    }));
  }

  if (activePickup || completed) {
    result.total = order.total;
  }

  if (activePickup) {
    result.customer = {
      name: order.customer?.name,
      phone: order.customer?.phone,
      address: order.customer?.address
    };

    result.location = {
      latitude: order.location?.latitude,
      longitude: order.location?.longitude
    };
  }

  return result;
}

module.exports = {
  serializeRiderOrder
};
