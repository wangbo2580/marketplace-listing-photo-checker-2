// Run after npm run build with playwright-core installed for QA.
// Optional PLAYWRIGHT_CORE and CHROME_PATH select a local test installation.
// Only served build files and fixtures are allowed. Never touch a live login or provider.
const {chromium}=require(process.env.PLAYWRIGHT_CORE || "playwright-core")
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const root='https://marketplacelistingphotochecker.com'
async function test(browser,width) {
 const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width,height:860}}),page=await ctx.newPage()
 let signed=false,active=false,post=0,logins=0,errors=[],origins=[]
 ctx.setDefaultTimeout(24000)
 const setup=p=>p.on("pageerror",e=>errors.push(e.message.slice(0,100)))
 setup(page)
 ctx.on('page',setup)
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),u=url.pathname
  if(url.origin==='https://checkout.example.invalid')return r.fulfill({contentType:"text/html",body:"<h1>Offline fixture</h1>"})
  if(url.origin!==root)return r.abort()
  if(u==='/api/auth/google/start'){
    logins++;signed=true
    const next=url.searchParams.get('next')
    if(!next.startsWith('/batch/checkout/#'))errors.push('wrong resume')
    return r.fulfill({contentType:"text/html",body:"<script>location.replace("+JSON.stringify(next)+")</script>"})
  }
  if(u==='/api/pay/plan')return r.fulfill({json:{sales_open:true,batch_pass:{priceUsd:3.99,hours:168,autoRenews:false,available:true},access:{signedIn:signed,active,expires:active?Date.now()+3600000:null}}})
  if(u==='/api/pay/checkout'){
    const headers=req.headers()
    post++;origins.push(headers.origin)
    if(req.method()!=='POST'||req.postData()!=='plan=batch-pass'||headers.origin!==root||!signed||active){errors.push('invalid submission');return r.fulfill({status:403})}
    return r.fulfill({contentType:"text/html",body:"<script>location.replace(\u0027https://checkout.example.invalid/offline-test\u0027)</script>"})
  }
  if(u.startsWith('/api/'))return r.fulfill({json:{account:null,ok:true}})
  const file=path.resolve("dist","."+u+(u.endsWith("/")?"index.html":""))
  if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file))return r.fulfill({status:404})
  return r.fulfill({path:file,headers:{'Content-Security-Policy':"form-action 'self' https://accounts.google.com https://*.waffo.ai",'Referrer-Policy':'strict-origin-when-cross-origin'}})
 })
 const nav=async (s)=>page.goto(root+s,{waitUntil:'domcontentloaded'})
 const go=()=>page.getByRole("button",{name:/Buy 7-Day Pass/}).first().click()
 const reach=async p=>p.waitForURL('https://checkout.example.invalid/offline-test')
 try{
  for(const guest of [true,false]){
    await nav('/pricing/')
    await page.getByText('Try one SKU free',{exact:true}).waitFor()
    await page.waitForSelector('form button:not([disabled])')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    await go();await reach(page)
    assert.equal(logins,1);assert.equal(post,guest?1:2)
  }
  await nav('/batch/checkout/')
  await page.getByText(/Confirm to continue/).waitFor()
  assert.equal(post,2)
  active=true
  await nav('/pricing/')
  await page.getByText('Open my Batch Pass').click()
  await page.getByText(/Active until/).waitFor()
  assert.equal(post,2)
  active=false
  await nav('/batch/')
  await page.locator("#buy:visible").waitFor()
  assert.equal(await page.locator("#refresh").isVisible(),false)
  await go();await reach(page);assert.equal(post,3)
  signed=false
  await nav('/batch/')
  await page.locator("#signin:visible").waitFor()
  await page.locator("#files").setInputFiles(["dist/images/hero-seller-photo.png"])
  await page.locator(".row").waitFor()
  const opened=ctx.waitForEvent("page")
  await go()
  const tab=await opened
  await reach(tab)
  assert.equal(logins,2);assert.equal(post,4)
  active=true
  await tab.close()
  await page.bringToFront()
  await page.getByText(/Active until/).waitFor()
  assert.equal(await page.locator('.row').count(),1)
  assert.deepEqual(errors,[])
  assert.ok(origins.every(s=>s===root))
  console.log(width,"OK, 4 same-origin form POSTs, 2 login continuations, active pass and selected files preserved (mock provider)")
 }catch(e){console.log((await page.locator("body").innerText()).slice(0,365)); console.error(width,errors,post,logins,origins,new URL(page.url()).pathname,String(e).slice(0,400));throw e}
 finally{await ctx.close()}
}
;(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:["--disable-gpu","--renderer-process-limit=2"]});try{for(const width of [390,1366])await test(browser,width)}finally{await browser.close()}})().catch(()=>process.exitCode=1)
