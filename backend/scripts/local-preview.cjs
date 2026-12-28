// Standalone preview. Use only a fresh disposable database, never the normal .env connection.
const {MongoMemoryReplSet}=require("mongodb-memory-server");
const mongoose=require("mongoose");
const {randomBytes}=require("node:crypto");
async function main(){
 const db=await MongoMemoryReplSet.create({replSet:{count:1,ip:"127.0.0.1"}});
 Object.assign(process.env,{MONGO_URI:db.getUri("organigo_preview"),JWT_SECRET:randomBytes(48).toString("hex"),NODE_ENV:"test",PORT:"5018",LOCAL_SANDBOX:"true",COMMERCE_BRANCH_ID:"",PUSH_ENABLED:"false",PUSH_CAMPAIGNS_ENABLED:"false",PUSH_GUESTS_ENABLED:"false"});
 await mongoose.connect(process.env.MONGO_URI);
 const Settings=require("../models/DeliverySettings"),Product=require("../models/Product");
 await Settings.create({isDeliveryActive:true,city:"Chaibasa",state:"Jharkhand",pincode:"833201"});
 const rows=await Product.create([["Box",250,79,"box"],["Cup",150,49,"cups"]].map(([pack,g,price,img])=>({
   name:"Mixed fruit "+pack,unit:g+" g",category:"Cut Fruits",price,stock:10,isActive:true,image:"/categories/harvest-"+img+".jpg"
 })));
 const commerce=require("../config/commerce"),shop=await commerce.store();
 for(const latitude of [22.5504,23.3441]){
   try{
     await commerce.quote([{productId:String(rows[0]._id),quantity:1}],shop,{latitude,longitude:85.8025},{});
     console.log("Quote accepted",latitude);
   }catch(e){console.log("Quote rejected",latitude,e.message)}
 }
 console.log("Isolated replica",db.getUri());
 await mongoose.disconnect();
 require("../server");
}
main().catch(e=>{console.error(e.message);process.exit(1)});
