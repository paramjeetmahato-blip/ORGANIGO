import test from "node:test";
import assert from "node:assert/strict";
import {customerResponse,destination,digits,readReply} from "../src/utils/customerOtp.mjs";

test("four numeric cells accept formatted paste and ignore non-digits",()=>{
  assert.equal(digits(" 01-2 3 4"),"0123");
  assert.equal(digits("x5"),"5");
});
test("reject malformed, failed or non-customer sign-in responses",async()=>{
  const data={success:true,user:{role:"customer",id:"customer"},token:"header.payload.signature"};
  assert.equal(customerResponse(data),true);
  for(const patch of [{token:"bad"},{user:{role:"admin",id:"a"}},{success:false},{user:{role:"customer"}}])
    assert.ok(!customerResponse({...data,...patch}));
  for(const [status,message] of [[429,/attempts/],[503,/unavailable/],[200,/Invalid/]])
    assert.match((await readReply(new Response("not JSON",{status}))).message,message);
  assert.equal((await readReply(Response.json({message:"OTP expired"},{status:400}))).message,"OTP expired");
});
test("restore checkout and product paths without login loops or external destinations",()=>{
  for(const path of ["/cart","/checkout","/product/123?seller=a#item"])assert.equal(destination(path),path);
  for(const path of ["//bad","/login","/login?from=x","https://bad","/admin-login"])assert.equal(destination(path),"/shop");
});
