const test = require("node:test");
const assert = require("node:assert/strict");
const payments = require("../config/payments");

function fixture(t,stores) {
  const routes = {};
  const order = {
    orderId:"ORG-COD-001",
    status:"Delivered",
    paymentMethod:"Cash on Delivery",
    paymentStatus:"Pending",
    paidAt:null,
    paymentReference:null,
    store:{
      branchId:"branch-a",
      organizationId:"org-a"
    }
  };

  let writes = 0;

  function matches(filter) {
    return Object.entries(filter).every(([key,value]) => {
      if (key === "$or") return value.some(matches);

      const actual = key.split(".")
        .reduce((obj,part) => obj?.[part],order);

      if (value?.$in) return value.$in.includes(actual);

      if (key === "_id" && value === null) return false;

      return value === null ? actual == null : actual === value;
    });
  }

  const router = {
    get(){},
    post(path,protect,roles,handler) {
      routes[path] = {roles,handler};
    }
  };

  const Order = {
    db:{name:"organigo_testing"},
    findOneAndUpdate(filter,update) {
      return {
        select() {
          if (!matches(filter)) return null;

          writes++;
          Object.assign(order,update.$set);

          return {
            orderId:order.orderId,
            paymentReference:order.paymentReference
          };
        }
      };
    }
  };

  const timer = payments.install(router,{
    Order,
    Product:{},
    protect:()=>{},
    authorize:(...roles)=>roles,
    authorizeStores:async(user,permission)=>{
      assert.equal(permission,"MANAGE_ACCOUNTS");
      return stores;
    }
  });

  t.after(()=>clearInterval(timer));

  async function collect(role="admin",orderId=order.orderId) {
    const route = routes["/:orderId/collect"];

    const res = {
      code:200,
      status(n){this.code=n;return this;},
      set(){},
      json(data){this.data=data;}
    };

    if (!route.roles.includes(role)) {
      return {code:403};
    }

    await route.handler({
      user:{role,userId:"employee-a"},
      params:{orderId}
    },res);

    return res;
  }

  return {order,collect,writes:()=>writes};
}

const authorizedStore = {
  _id:"branch-a",
  organizationId:"org-a"
};

test("Authorized accountant can collect COD only once",async t=>{
  const f = fixture(t,[authorizedStore]);

  const first = await f.collect();

  assert.equal(first.code,200);
  assert.match(first.data.receipt,/^COD-/);
  assert.equal(f.order.paymentStatus,"Paid");

  assert.equal((await f.collect()).code,409);
  assert.equal(f.writes(),1);
});

test("Employee without account permission cannot collect",async t=>{
  const f = fixture(t,[]);

  assert.equal((await f.collect()).code,409);
  assert.equal(f.writes(),0);
});

test("Cross-branch collection is denied",async t=>{
  const f = fixture(t,[{
    _id:"branch-b",
    organizationId:"org-a"
  }]);

  assert.equal((await f.collect()).code,409);
  assert.equal(f.writes(),0);
});

test("Cross-organization collection is denied",async t=>{
  const f = fixture(t,[{
    _id:"branch-a",
    organizationId:"org-b"
  }]);

  assert.equal((await f.collect()).code,409);
  assert.equal(f.writes(),0);
});

test("Customer and rider cannot record COD",async t=>{
  const f = fixture(t,[authorizedStore]);

  assert.equal((await f.collect("customer")).code,403);
  assert.equal((await f.collect("rider")).code,403);
  assert.equal(f.writes(),0);
});

test("Undelivered order cannot be collected",async t=>{
  const f = fixture(t,[authorizedStore]);

  f.order.status = "Packed";

  assert.equal((await f.collect()).code,409);
  assert.equal(f.writes(),0);
});

test("Online payment cannot be collected as COD",async t=>{
  const f = fixture(t,[authorizedStore]);

  f.order.paymentMethod = "Cashfree Sandbox";

  assert.equal((await f.collect()).code,409);
  assert.equal(f.writes(),0);
});

test("Invalid order ID cannot be collected",async t=>{
  const f = fixture(t,[authorizedStore]);

  assert.equal((await f.collect("admin","")).code,400);
  assert.equal(f.writes(),0);
});

test("Read-only accountant cannot use collection button",async ()=>{
  const {canRecordCOD} = await import(
    "../../src/admin/utils/accountPermissions.mjs"
  );

  const order = {
    status:"Delivered",
    paymentMethod:"COD",
    paymentStatus:"Pending",
    paidAt:null,
    paymentReference:null
  };

  assert.equal(canRecordCOD(order,false),false);
  assert.equal(canRecordCOD(order,true),true);

  assert.equal(canRecordCOD({
    ...order,paymentStatus:"Paid"
  },true),false);

  assert.equal(canRecordCOD({
    ...order,paymentReference:"COD-OLD"
  },true),false);
});

test("Packing editor excludes unrelated permissions",async ()=>{
  const {
    rolePermissionOptions,
    editablePermissions
  } = await import(
    "../../src/admin/utils/permissionEditor.mjs"
  );

  const available = [
    "VIEW_ORDERS",
    "MANAGE_ACCOUNTS",
    "VIEW_PACKING",
    "MANAGE_PACKING"
  ];

  assert.deepEqual(
    rolePermissionOptions("PACKING_STAFF",available),
    ["VIEW_PACKING","MANAGE_PACKING"]
  );

  assert.deepEqual(
    editablePermissions(
      "PACKING_STAFF",
      ["VIEW_ORDERS","VIEW_PACKING","VIEW_PACKING"],
      available
    ),
    ["VIEW_PACKING"]
  );

  assert.deepEqual(
    rolePermissionOptions("ACCOUNTANT",available),
    available
  );
});

test("Legacy custom packing permissions are not silently upgraded",async ()=>{
  const {editablePermissions} = await import(
    "../../src/admin/utils/permissionEditor.mjs"
  );

  assert.deepEqual(
    editablePermissions(
      "PACKING_STAFF",
      ["VIEW_ORDERS"],
      ["VIEW_ORDERS","VIEW_PACKING","MANAGE_PACKING"]
    ),
    []
  );
});
