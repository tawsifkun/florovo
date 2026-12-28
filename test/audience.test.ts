import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {audienceSchema,recordAction} from '../worker/audience.ts'
test('only aggregate country totals are stored and spoofed headers are ignored',async()=>{
 const db=new DatabaseSync(':memory:')
 db.exec(audienceSchema)
 const adapter={prepare:(q:string)=>({bind:(...args:string[])=>({run:()=>db.prepare(q).run(...args)})})}
 for(const country of ['BD','BD','BR','XX',undefined]){
 const req=Object.assign(new Request('https://example.com',{headers:{'CF-IPCountry':'US'}}),{cf:{country}})
 await recordAction(adapter as any,req as any,'town')
 }
 assert.deepEqual(db.prepare('SELECT * FROM audience_daily ORDER BY country').all().map(r=>[r.country,r.total,Object.keys(r).length]),[['BD',2,4],['BR',1,4],['ZZ',2,4]])
 db.close()
})
