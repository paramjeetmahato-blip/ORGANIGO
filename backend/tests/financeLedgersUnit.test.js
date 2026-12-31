const test=require("node:test"),assert=require("node:assert/strict");
const {scope,validateLedger,permittedCategory,permittedAccount}=require("../services/financeLedgers");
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
