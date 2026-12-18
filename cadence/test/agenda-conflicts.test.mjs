import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crossEventConflicts } from '../src/agenda-conflicts.js';
const row=(key,eventId,date,start,end)=>({key,eventId,date,start,end});
test('overlap across midnight, excluding adjacent and same-event moments',()=>{
 const a=row('a','one','2027-06-26',1380,1500);
 const b=row('b','two','2027-06-27',30,90);
 const c=row('c','one','2027-06-26',1400,1480);
 const d=row('d','three','2027-06-27',90,120);
 assert.deepEqual([...crossEventConflicts([a,b,c,d])].sort(),['a','b','c']);
 assert.equal(crossEventConflicts([a,c]).size,0);
 assert.equal(crossEventConflicts([b,d]).size,0);
 const early=row('early','one','2027-06-26',1400,1450); // 23:20–00:10; b starts at 00:30.
 assert.deepEqual([...crossEventConflicts([a,b,early,d])].sort(),['a','b']);
 assert.equal(crossEventConflicts([early,b]).size,0);
});
