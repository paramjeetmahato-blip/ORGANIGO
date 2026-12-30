const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const {createLoginToken} =
  require('../utils/loginToken');
const AdminSession =
  require('../models/AdminSession');
const User = require('../models/User');
const Revision = require('../models/BrandRevision');
const defaults = require('../config/brandDefaults.json');
const router = require('../routes/branding');

test('Brand routes enforce roles, snapshots, validation, stale versions and rollback', async t=>{
  process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');
  const rows=[];
  const sessionId="a".repeat(64);

  t.mock.method(AdminSession,"updateOne",
    async filter=>({
      matchedCount:
        ["superadmin","admin"].includes(filter.userId) &&
        filter.sessionId===sessionId ? 1 : 0
    })
  );
  t.mock.method(User,'findById',id=>({select:async()=>({_id:id,role:id,isActive:true})}));
  t.mock.method(Revision,'findOne',()=>({sort:()=>({lean:async()=>rows.at(-1)})}));
  t.mock.method(Revision,'findById',id=>({lean:async()=>rows[id-1]}));
  t.mock.method(Revision,'create',async row=>rows.push(row));
  const app=express();
  app.use(express.json(),router);
  const server=app.listen(0,'127.0.0.1');
  await require('events').once(server,'listening');
  t.after(()=>server.close());
  const call=(role,body,path='/')=>fetch('http://127.0.0.1:'+server.address().port+path,{
    method:body?'PUT':'GET',body:JSON.stringify(body),
    headers:{'Content-Type':'application/json',Authorization:role?'Bearer '+createLoginToken(
      {_id:role,role},
      process.env.JWT_SECRET,
      ["superadmin","admin"].includes(role)?sessionId:undefined,
      role==="superadmin"?"super-admin":
      role==="admin"?"operations":undefined
    ):''}
  });
  const owner='superadmin';
  const loginPhoto='https://res.cloudinary.com/sample/image/upload/v1/login.webp';
  const save={version:0,config:{...defaults,name:'Sample',loginPhoto}};
  assert.deepEqual(await (await call()).json(),{version:0,config:defaults});
  assert.equal((await call(null,save)).status,401);
  for(const role of ['customer','admin','rider']){
    assert.equal((await call(role,save)).status,403);
    assert.equal((await call(role,undefined,'/history')).status,403);
  }
  for(const bad of [{name:'<script>'},{name:{$ne:null}},{primary:'red'},{loginPhoto:'https://example.org/a.jpg'},{logo:'https://invalid.example/logo.png'},{instagram:'javascript:alert(1)'},{role:'admin'}])
    assert.equal((await call(owner,{version:0,config:{...defaults,...bad}})).status,400);
  assert.equal((await call(owner,save)).status,200);
  assert.equal((await call(owner,save)).status,409);
  assert.equal((await call(owner,{version:1,restore:0})).status,200);
  assert.equal((await call(owner,{version:2,restore:1})).status,200);
  assert.equal(rows.length,3);
  assert.equal(rows[2].actor,owner);
  assert.deepEqual(await (await call()).json(),{version:3,config:save.config});
  delete rows[0].config.loginPhoto;
  assert.equal((await call(owner,{version:3,restore:1})).status,200);
  assert.equal((await (await call()).json()).config.loginPhoto,'');
  assert.equal((await call(owner,{version:4,restore:0})).status,429);
});
