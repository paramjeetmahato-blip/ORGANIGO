require("dotenv").config({quiet:true,path:require("node:path").join(__dirname,"../.env")})
const m=require("mongoose"),assert=require("node:assert/strict")
const names=["Banana (half dozen)","Tomato","Sabzi combo","Banana","Apple","Spinach","Okra","Bottle Gourd","Red Onion","Carrot","Potato","Pineapple","Papaya","Mixed fruit bowl","Watermelon cubes","Radish & beetroot","Cauliflower & carrots","Orange & lime pack","Strawberries & blueberries"]
;(async()=>{
 const url="https://organigo-backend-testing.onrender.com/api/products?browse=chaibasa"
 const rows=(await (await fetch(url,{signal:AbortSignal.timeout(30000)})).json()).products.filter(p=>names.includes(p.name)&&["Fruits","Vegetables","Fresh Cut"].includes(p.category))
 assert.equal(new Set(rows.map(p=>p.name)).size,19)
 assert.equal(rows.length,19)
 assert(rows.every(p=>typeof p._id==="string" && /^[a-f0-9]{24}$/i.test(p._id)))
 const filters=rows.map(p=>({_id:new m.Types.ObjectId(p._id),name:p.name,category:p.category,isActive:true}))
 await m.connect(process.env.MONGO_URI,{dbName:"organigo_testing",serverSelectionTimeoutMS:10000})
 const c=m.connection.collection("products")
 assert.equal(await c.countDocuments({$or:filters}),19)
 if(!process.argv.includes("--apply")) return console.log("19 products matched. Use --apply to mark unlabelled products Veg.")
 const result=await c.updateMany({$or:filters,foodType:{$in:["",null]}},{$set:{foodType:"VEG"},$currentDate:{updatedAt:true}})
 console.log("Changed",result.modifiedCount,"verified",await c.countDocuments({$or:filters,foodType:"VEG"}))
})().catch(e=>{process.exitCode=1;console.error("Update failed:",e.name,e.code || e.cause?.code || "",e.actual ?? "",e.expected ?? "")}).finally(()=>m.disconnect())
