const test = require("node:test");
const assert = require("node:assert/strict");

const {
  markPacked
} = require("../services/packing");

const branchId = "111111111111111111111111";
const organizationId = "222222222222222222222222";

const input = {
  user: {
    userId: "333333333333333333333333",
    role: "admin"
  },
  branchId,
  orderId: "ORG-TEST-001"
};

const authorizeStore = async (
  user,
  branch,
  permission
) => {
  assert.equal(user,input.user);
  assert.equal(branch,branchId);
  assert.equal(permission,"MANAGE_PACKING");

  return {
    _id: branchId,
    organizationId
  };
};

test("Packing update is restricted to authorized store",async () => {
  const result = await markPacked(input,{
    authorizeStore,
    orders: {
      async updateOne(filter,update) {
        assert.equal(filter.orderId,input.orderId);
        assert.equal(filter["store.branchId"],branchId);
        assert.equal(
          filter["store.organizationId"],
          organizationId
        );
        assert.equal(filter.status,"Confirmed");
        assert.equal(update.$set.status,"Packed");
        assert.equal(update.$inc.__v,1);
        assert.equal(
          update.$push.statusHistory.status,
          "Packed"
        );

        return {modifiedCount:1};
      }
    }
  });

  assert.deepEqual(result,{
    orderId:input.orderId,
    status:"Packed"
  });
});

test("Duplicate packing update is rejected",async () => {
  await assert.rejects(
    markPacked(input,{
      authorizeStore,
      orders: {
        async updateOne() {
          return {modifiedCount:0};
        }
      }
    }),
    error => error.status === 409
  );
});

test("Unauthorized employee cannot update packing",async () => {
  let updated = false;

  await assert.rejects(
    markPacked(input,{
      authorizeStore: async () => {
        throw Object.assign(
          new Error("Forbidden"),
          {status:403}
        );
      },
      orders: {
        async updateOne() {
          updated = true;
        }
      }
    }),
    error => error.status === 403
  );

  assert.equal(updated,false);
});

test("Invalid order ID is rejected",async () => {
  await assert.rejects(
    markPacked({
      ...input,
      orderId:""
    },{
      authorizeStore
    }),
    error => error.status === 400
  );
});

test("Packing response contains no personal or financial data",async () => {
  const result = await markPacked(input,{
    authorizeStore,
    orders: {
      async updateOne() {
        return {modifiedCount:1};
      }
    }
  });

  assert.deepEqual(
    Object.keys(result).sort(),
    ["orderId","status"]
  );
});
