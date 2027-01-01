const test=require("node:test"),assert=require("node:assert/strict");
const {groups,scope,validateLedger,validateStatus,permittedCategory,permittedAccount}=require("../services/financeLedgers");
const id="123456789012345678901234",foreign="223456789012345678901234";
const chart=[["1010","Bank","ASSET"],["4000","Sales","REVENUE"],["4190","Returns","REVENUE"],["5110","Rent","EXPENSE"]];
const input={companyId:id,name:"  Other   Income ",type:"REVENUE",group:"OTHER_INCOME"};
test("custom ledger validation fixes type, group, normalized name and exact fields",()=>{
 assert.deepEqual(validateLedger(input),{name:"Other Income",nameKey:"other income",type:"REVENUE",group:"OTHER_INCOME"});
 for(const change of [{code:"90000000"},{name:"=HYPERLINK()"},{name:"bad\nname"},{type:"ASSET"},{group:"OPERATING_EXPENSE"},{companyId:"no"},{type:"__proto__"}])assert.throws(()=>validateLedger({...input,...change}));
});
test("company scope excludes foreign ledgers; unbound scope includes only standard",()=>{
 assert.deepEqual(scope(id),{$or:[{companyId:{$exists:false}},{companyId:id}]});
 assert.deepEqual(scope(null),{companyId:{$exists:false}});
 const custom={companyId:id,code:"90000001",type:"REVENUE",group:"OTHER_INCOME",isActive:true};
 assert.equal(permittedAccount(custom,id,chart,"REVENUE"),true);
 assert.equal(permittedAccount(custom,foreign,chart,"REVENUE"),false);
 assert.equal(permittedAccount(custom,id,chart,"EXPENSE"),false);
 assert.equal(permittedAccount({...custom,isActive:false},id,chart,"REVENUE"),false);
 assert.equal(permittedAccount({...custom,code:"1010"},id,chart,"REVENUE"),false);
});
test("only permitted manual categories; capital and system accounts cannot be injected",()=>{
 assert.equal(permittedCategory("MANUAL_INCOME","4190",chart),false);
 assert.equal(permittedCategory("EXPENSE","1010",chart),false);
 assert.equal(permittedCategory("EXPENSE","5110",chart),true);
 assert.equal(permittedCategory("MANUAL_INCOME","90000001",chart),true);
 assert.equal(permittedCategory("CAPITAL_IN","90000001",chart),false);
});

test("all five ledger types validate only their own groups",()=>{
 for(const [type,list] of Object.entries(groups))for(const group of list)
  assert.equal(validateLedger({...input,type,group}).group,group);
 for(const [type,list] of Object.entries(groups))for(const [foreignType,foreign] of Object.entries(groups))if(type!==foreignType)
  for(const group of foreign)assert.throws(()=>validateLedger({...input,type,group}));
});
test("asset, liability and equity never pass income and expense account guards",()=>{
 for(const type of ["ASSET","LIABILITY","EQUITY"]){
  const a={companyId:id,code:"90000001",type,group:groups[type][0],isActive:true};
  assert.equal(permittedAccount(a,id,chart,"EXPENSE"),false);
  assert.equal(permittedAccount(a,id,chart,"REVENUE"),false);
  assert.equal(permittedAccount(a,id,chart),false);
 }
});
test("ledger status requires exact typed, scoped, versioned request",()=>{
 const request={companyId:id,ledgerId:foreign,isActive:false,expectedVersion:0,reason:"  No longer needed  "};
 assert.equal(validateStatus(request).reason,"No longer needed");
 for(const bad of [{isActive:"false"},{expectedVersion:"0"},{expectedVersion:-1},{expectedVersion:1.5},{ledgerId:"bad"},{reason:"no"},{reason:"bad\nentry"},{actorId:id},{companyId:"bad"}])
  assert.throws(()=>validateStatus({...request,...bad}));
});
test("account model rejects invalid custom code or cross-type group",async()=>{
 const Account=require("../models/FinanceAccount");
 const valid={name:"Equipment",code:"90000001",type:"ASSET",group:"FIXED_ASSET",companyId:id,nameKey:"equipment",createdBy:foreign};
 await new Account(valid).validate();
 await assert.rejects(new Account({...valid,group:"OTHER_INCOME"}).validate());
 await assert.rejects(new Account({...valid,code:"1010"}).validate());
 await new Account({name:"Bank",code:"1010",type:"ASSET"}).validate();
});
