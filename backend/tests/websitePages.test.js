const test = require("node:test");
const assert = require("node:assert/strict");
const { pages, publicPage } = require("../config/websiteDefaults");
const { allowedSlugs, validateContent } = require("../utils/websiteContentValidation");
const WebsiteContent = require("../models/WebsiteContent");
const router = require("../routes/websiteContent");

test("all site defaults can be edited and saved", () => {
  assert.deepEqual(Object.keys(pages).sort(), [...allowedSlugs].sort());
  for (const slug of allowedSlugs) {
    const content = validateContent(slug, pages[slug]);
    assert.equal(content.title, publicPage(slug, null).title);
    assert.equal(publicPage(slug, {draft:{title:"private"}}).title, content.title);
  }
});

test("public page uses only visible published sections", () => {
  const result = publicPage("terms", {
    draft: { title:"secret" }, version:2, publishedAt:new Date(),
    published:{title:"Live",sections:[{heading:"shown"},{enabled:false,heading:"secret"}]}
  });
  assert.equal(result.version,2);
  assert.equal(result.title,"Live");
  assert.deepEqual(result.sections,[{heading:"shown"}]);
  assert.ok(!JSON.stringify(result).includes("secret"));
});

test("saving a draft keeps site copy live until publish and rejects stale edits",async t=>{
  const mongoose = require("mongoose");
  const { MongoMemoryReplSet } = require("mongodb-memory-server");
  const replica = await MongoMemoryReplSet.create({replSet:{count:1,ip:"127.0.0.1"}});
  t.after(async()=>{ await mongoose.disconnect(); await replica.stop(); });
  await mongoose.connect(replica.getUri());
  await WebsiteContent.init();
  const user = { userId:new mongoose.Types.ObjectId(),role:"superadmin" };
  async function call(method,path,body={}) {
    const handler = router.stack.find(l=>l.route?.path===path && l.route.methods[method]).route.stack.at(-1).handle;
    const res = {code:200,status(code){this.code=code;return this;},json(data){this.data=data;}};
    await handler({user,params:{slug:"privacy"},body,headers:{},get:()=>""},res);
    return res;
  }
  const read = async()=> (await call("get","/:slug")).data.content;
  const admin = (await call("get","/admin/:slug")).data;
  assert.equal(admin.template.title,(await read()).title);
  const content = { title:"New policy",sections:[
    {heading:"Visible",text:"Live copy"},
    {heading:"Internal",text:"Private copy",enabled:false}
  ]};
  const saved = await call("put","/admin/:slug",{content,expectedRevision:null});
  assert.equal(saved.code,200);
  assert.equal((await read()).title,admin.template.title);
  const publish = () => call("post","/admin/:slug/publish",{expectedRevision:saved.data.revision});
  assert.equal((await publish()).code,200);
  const site = await read();
  assert.equal(site.title,content.title);
  assert.equal(site.sections.length,1);
  assert.equal(site.sections[0].text,"Live copy");
  assert.equal((await publish()).code,409);
  assert.equal((await call("put","/admin/:slug",{content,expectedRevision:saved.data.revision})).code,409);
});

test("footer returns only published navigation titles",async t=>{
  const handler = router.stack.find(l=>l.route?.path==="/:slug").route.stack.at(-1).handle;
  const query = data => ({select:()=>({lean:async()=>data})});
  t.mock.method(WebsiteContent,"findOne",()=>query(null));
  t.mock.method(WebsiteContent,"find",filter=>{
    if (filter.slug) {
      assert.deepEqual(filter,{
        slug:{$in:["partner","careers"]},
        publishedAt:{$ne:null}
      });
      return query([]);
    }
    assert.deepEqual(filter,{publishedAt:{$ne:null}});
    return query([{slug:"privacy",published:{title:"Privacy notice"},draft:{title:"secret"}}]);
  });
  let result;
  await handler({params:{slug:"footer"}},{json:data=>{result=data}});
  assert.deepEqual(result.content.titles,{privacy:"Privacy notice"});
  assert.equal(result.content.navigation.find(g=>g.id==="legal").links.find(l=>l.id==="privacy").label,"Privacy notice");
  assert.ok(!JSON.stringify(result).includes("secret"));
});
