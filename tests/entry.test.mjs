import test from 'node:test';
import assert from 'node:assert/strict';
import {showLanding,modes} from '../src/utils/entry.mjs';
test('Desktop guest landing does not intercept shopping, mobile, session or checkout',()=>{
  const root={pathname:'/',key:'default'};
  assert.equal(showLanding(root,true,false),true);
  assert.equal(showLanding(root,false,false),false);
  assert.equal(showLanding(root,true,true),false);
  for(const patch of [{pathname:'/cart'},{pathname:'/checkout'},{pathname:'/account'},{key:'returned'},{hash:'#invite'},{state:{openAccountDrawer:true}},...modes.map(m=>({search:m.to.slice(1)}))])
    assert.equal(showLanding({...root,...patch},true,false),false);
});
