const test=require("node:test");
const assert=require("node:assert/strict");
const {allowedSlugs,validateContent}=require("../utils/websiteContentValidation");
const {pages,publicPage}=require("../config/websiteDefaults");
test("landing default slots fit the existing CMS and survive validation",()=>{
  assert.ok(allowedSlugs.includes("landing"));
  const content=validateContent("landing",pages.landing);
  assert.equal(content.sections.length,32);
  assert.equal(new Set(content.sections.map(s=>s.slot)).size,32);
  assert.equal(content.sections[0].slot,"hero");
  assert.equal(publicPage("landing",null).sections.length,32);
  assert.deepEqual(Object.keys(pages).sort(),[...allowedSlugs].sort());
});
test("landing rejects unknown and duplicated slots without modifying other CMS pages",()=>{
  const a={...pages.landing.sections[0]};
  for(const sections of [[a,a],[{...a,slot:"unknown"}],[{heading:"Missing",text:"No slot"}]]){
    assert.throws(()=>validateContent("landing",{title:"Landing",sections}),{status:400});
  }
  assert.equal(Object.hasOwn(validateContent("privacy",{title:"Privacy",sections:[{heading:"Policy",text:"Text"}]}).sections[0],"slot"),false);
});
test("landing public records expose published sections only",()=>{
  const data=publicPage("landing",{version:2,publishedAt:new Date(),draft:{title:"Private draft"},published:{title:"Live",sections:[
    {slot:"hero",heading:"Live heading",text:"Public"},
    {slot:"career",heading:"Private",text:"Not published",enabled:false}
  ]}});
  assert.equal(data.sections.length,1);assert.equal(data.sections[0].slot,"hero");
  assert.equal(data.title,"Live");assert.ok(!JSON.stringify(data).includes("Private"));
});
test("unapproved media stays rejected",()=>{
  const a={...pages.landing.sections[0],image:"https://example.com/photo.jpg"};
  assert.throws(()=>validateContent("landing",{title:"Landing",sections:[a]}),{status:400});
});
test("landing settings normalize old content and survive publishing; draft configuration is private",()=>{
  const {validateLandingSettings}=require("../utils/landingSettings");
  const defaults=validateLandingSettings();
  const configured={...defaults,theme:"sage",words:["Fresh.","Local."],animationSpeed:900,groups:[...defaults.groups].reverse()};
  const saved=validateContent("landing",{...pages.landing,landingSettings:configured});
  assert.deepEqual(saved.landingSettings,configured);
  const publicData=publicPage("landing",{publishedAt:new Date(),version:1,published:saved,draft:{landingSettings:{words:["Secret"]}}});
  assert.deepEqual(publicData.landingSettings,configured);
  assert.ok(!JSON.stringify(publicData).includes("Secret"));
  assert.deepEqual(publicPage("landing",{publishedAt:new Date(),published:pages.landing}).landingSettings,defaults);
  assert.equal(Object.hasOwn(validateContent("privacy",{...pages.privacy,landingSettings:configured}),"landingSettings"),false);
});
test("landing rejects arbitrary URLs, themes, timing, and duplicate or missing groups",()=>{
  const {validateLandingSettings}=require("../utils/landingSettings");
  const d=validateLandingSettings();
  for(const invalid of [
    {primaryTarget:"javascript:alert(1)"},{secondaryTarget:"https://other.example"},{theme:"url(x)"},{animationEnabled:"true"},{animationStyle:"infinite"},{animationSpeed:1500},{words:["a","b","c","d","e"]},{groups:d.groups.slice(1)},{groups:d.groups.map(g=>({...g,id:"daily"}))},{navigation:[{label:"Click",target:"//evil.example",enabled:true}]}
  ])assert.throws(()=>validateLandingSettings({...d,...invalid}),{status:400});
});
test("hero mobile media and card CTA use constrained fields",()=>{
  const hero={...pages.landing.sections[0],mobileImage:"https://res.cloudinary.com/demo/image/upload/v1/x.webp",mobilePosition:"top",ctaLabel:"Browse"};
  const saved=validateContent("landing",{title:"Landing",sections:[hero]}).sections[0];
  assert.equal(saved.mobileImage,hero.mobileImage);
  assert.equal(saved.mobilePosition,"top");
  assert.equal(saved.ctaLabel,"Browse");
  for(const extra of [{mobileImage:"https://example.com/x"},{mobilePosition:"url(x)"}])assert.throws(()=>validateContent("landing",{title:"Landing",sections:[{...hero,...extra}]}),{status:400});
});
test("entry mode defaults to smart and only published modes are returned",()=>{
  assert.equal(publicPage("landing",null).landingSettings.entryMode,"smart");
  for(const entryMode of ["smart","shop","landing"]){
    const published=validateContent("landing",{...pages.landing,landingSettings:{entryMode}});
    assert.equal(publicPage("landing",{published,publishedAt:new Date(),draft:{landingSettings:{entryMode:"private"}}}).landingSettings.entryMode,entryMode);
  }
  for(const entryMode of ["redirect","",null,{},false])assert.throws(()=>validateContent("landing",{...pages.landing,landingSettings:{entryMode}}),{status:400});
});
test("Grow links preserve original routes and restrict CMS overrides",()=>{
  for(const slot of ["restaurant","retail","supplier","career"]){
    const card=pages.landing.sections.find(s=>s.slot===slot);
    const save=partnerTarget=>validateContent("landing",{title:"Landing",sections:[{...card,partnerTarget}]}).sections[0];
    assert.equal(save(undefined).partnerTarget,"");
    assert.equal(save("/about/contact").partnerTarget,"/about/contact");
    assert.throws(()=>save("https://example.com"),{status:400});
  }
});
