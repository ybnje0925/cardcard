import test from 'node:test';
import assert from 'node:assert/strict';
import {seedData} from '../src/data/cards.js';
import {previousMonth} from '../src/utils/benefits.js';
import {change,canUndo} from '../src/utils/spending.js';
import {validateData} from '../src/utils/storage.js';

test('spending log protects later changes and restores unknown previous spend',()=>{
 const a=change(seedData(),'kb','add',18500,' coffee ','agent');
 const b=change(a,'kb','set',20000);
 assert.equal(canUndo(b,a.logs[0]),false);
 assert.equal(b.logs[1].memo,'coffee');
 assert.equal(b.logs[1].source,'agent');
 const c=validateData(change(b,'kb','previous',0));
 assert.equal(canUndo(c,b.logs[0]),true);
 const d=change(c,'kb','undo',null,'','agent',c.logs[0]);
 assert.equal(d.cards.find(c=>c.id==='kb').history[previousMonth()],undefined);
 assert.equal(canUndo(d,c.logs[0]),false);
 assert.equal(canUndo(d,d.logs[0]),false);
});
test('invalid or overflowing additions are rejected',()=>{
 const a=change(seedData(),'nh','set',999999999999);
 for(const v of [1,-1,0,0.5,NaN])assert.throws(()=>change(a,'nh','add',v));
});
