import test from 'node:test';
import assert from 'node:assert/strict';
import {PUBLISHED_MEDIA} from '../src/utils/publishedMedia.mjs';
import {photoChoices,prepPhoto} from '../src/utils/prepPhotos.mjs';
test('potato photos select the right pack price and preserve whole weights',()=>{
 const listing={name:'Potato',image:'/whole.jpg',packs:['Whole / 500 g','Whole / 1000 g','Peeled / 250 g','Chopped / 250 g','Sliced / 250 g'].map((unit,id)=>({unit,id,price:20+id}))};
 const photos=photoChoices(listing);
 assert.deepEqual(photos.map(p=>[p.id,p.price]),[[0,20],[2,22],[3,23],[4,24]]);
 assert.equal(new Set(photos.map(p=>p.image)).size,4);
 assert.equal(prepPhoto(listing,listing.packs[1]),listing.image);
 const urls = new Set();
 for(let i=0;i<28;i++){
   const source = PUBLISHED_MEDIA['/prep/'+i+'.jpg'];
   assert.ok(source, 'Missing preparation photo '+i);
   const url = new URL(source);
   assert.equal(url.protocol,'https:');
   assert.equal(url.hostname,'res.cloudinary.com');
   assert.match(url.pathname,/organigo\/production\/preparation\//);
   urls.add(source);
 }
 assert.equal(urls.size,28);
});
