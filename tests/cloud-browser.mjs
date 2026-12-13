import {chromium} from '@playwright/test';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
import handler from '../api/cardcard.js';
const proxy=process.argv.includes('--proxy');
const origin='https://cardcard-test.supabase.co';
const server=await createServer({server:{host:'127.0.0.1',port:0},define:{
 'import.meta.env.VITE_CARDCARD_PROXY':JSON.stringify(proxy),
 'import.meta.env.VITE_SUPABASE_URL':JSON.stringify(origin),
 'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify('test-key'),
 'import.meta.env.VITE_OWNER_EMAIL':JSON.stringify('test@example.invalid')
}});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(8000);
 let row=null,conflict=false,failed=false;
 const user={id:crypto.randomUUID(),email:'test@example.invalid'};
 if(proxy){
  process.env.CARDCARD_SUPABASE_URL=origin;
  process.env.CARDCARD_SUPABASE_ANON_KEY='sb_publishable_fixture';
  process.env.CARDCARD_OWNER_EMAIL=user.email;
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (url,opts)=>{
   if(!String(url).startsWith(origin))return originalFetch(url,opts);
   assert.equal(opts.headers.apikey,'sb_publishable_fixture');
   if(url.endsWith('grant_type=password')){
    assert.deepEqual(JSON.parse(opts.body),{email:user.email,password:'test'});
    return Response.json({access_token:'test',refresh_token:'test',expires_in:3600,token_type:'bearer',user});
   }
   assert.equal(opts.headers.Authorization,'Bearer test');
   if(url.endsWith('cardcard_state?select=data,revision')){
    if(failed)throw Error('offline');
    return Response.json(row?[row]:[]);
   }
   assert.ok(url.endsWith('/rpc/cardcard_save'));
   const {expected,payload,event_id}=JSON.parse(opts.body);
   assert.equal(expected,row?.revision??0);
   if(conflict){row.revision++;return Response.json({message:'revision_conflict'},{status:400});}
   if(row)assert.equal(event_id,payload.logs[0].id);
   row={data:payload,revision:expected+1};
   return Response.json(row.revision);
  };
  await page.route('**/api/cardcard',async route=>{
   const req=route.request();
   await handler({method:req.method(),headers:req.headers(),body:req.postDataJSON()},{
    setHeader(){},status(status){return {json:json=>route.fulfill({status,json}),end:body=>route.fulfill({status,body,contentType:'application/json'})};}
   });
  });
 }
 await page.routeWebSocket('wss://cardcard-test.supabase.co/**',()=>{});
 await page.route(origin+'/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path==='/auth/v1/token')return route.fulfill({json:{access_token:'test',refresh_token:'test',expires_in:3600,token_type:'bearer',user}});
  if(path==='/rest/v1/cardcard_state'){
   if(failed)return route.abort();
   return route.fulfill({json:row?[row]:[]});
  }
  if(path==='/rest/v1/rpc/cardcard_save'){
   const {expected,payload,event_id}=req.postDataJSON();
   assert.equal(expected,row?.revision??0);
   if(conflict){row.revision++;return route.fulfill({status:400,json:{message:'revision_conflict'}});}
   if(row)assert.equal(event_id,payload.logs[0].id);
   row={data:payload,revision:expected+1};
   return route.fulfill({json:row.revision});
  }
  return route.fulfill({json:{}});
 });
 await page.goto(server.resolvedUrls.local[0]+'#/agent');
 await page.getByLabel('비밀번호').waitFor();
 const {seedData}=await import('../src/data/cards.js');
 const local=seedData();local.cards[0].currentSpentKRW=2000;
 await page.evaluate(data=>localStorage.setItem('my-cards-v1',JSON.stringify(data)),local);
 assert.equal(await page.getByTestId('card-samsung').count(),0);
 await page.getByLabel('비밀번호').fill('test');
 await page.getByText('로그인',{exact:true}).click();
 await page.getByText('이 기기의 기록 업로드').click();
 const form=page.getByTestId('spending-samsung');
 await form.locator('input').first().fill('1500');
 await form.locator('button').click();
 await page.getByText('실적을 저장했어요').waitFor();
 assert.equal(row.data.cards[0].currentSpentKRW,3500);
 conflict=true;
 await form.locator('input').first().fill('1000');
 await form.locator('button').click();
 await page.getByText(/다른 기기가 먼저/).waitFor();
 assert.equal(row.data.cards[0].currentSpentKRW,3500);
 failed=true;
 await page.reload();
 await page.getByText(/오프라인 사본 · 읽기 전용/).waitFor();
 assert.equal(await form.locator('button').isDisabled(),true);
 console.log('PASS simulated sign-in, initialization, revision conflict and offline cache');
}finally{await browser.close();await server.close();}
