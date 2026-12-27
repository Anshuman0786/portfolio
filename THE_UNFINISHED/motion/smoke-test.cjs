const {chromium}=require('playwright');
const cp=require('child_process');
const path=require('path');
const os=require('os');
(async()=>{
const host=cp.spawn('python3',['-m','http.server','8767','--bind','127.0.0.1'],{cwd:path.resolve(__dirname,'..'),stdio:'ignore'});
await new Promise(r=>setTimeout(r,550));
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true});
const errors=[]; const p=await browser.newPage({viewport:{width:1440,height:900}});
p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
try{
await p.goto('http://127.0.0.1:8767/motion/');
await p.locator('#silent').click();await p.waitForTimeout(400);await p.screenshot({path:path.join(os.tmpdir(),'unfinished-leader.png')});await p.waitForTimeout(3250);
if(await p.locator('#intro').evaluate(e=>e.open))throw Error('intro not closed');
await p.screenshot({path:path.join(os.tmpdir(),'unfinished-hero.png')});
await p.locator('#scarf').click();if(!(await p.locator('#desertToast').isVisible()))throw Error('egg missing');
await p.locator('nav a[href="#origins"]').click();await p.locator('#openJournal').click();await p.waitForTimeout(500);
const c=await p.locator('#journalCanvas').boundingBox();
await p.mouse.move(c.x+40,c.y+40);await p.mouse.down();await p.mouse.move(c.x+150,c.y+80,{steps:8});await p.mouse.up();
const pixels=await p.locator('#journalCanvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x!==0));if(!pixels)throw Error('ink not drawn');
await p.locator('#undo').click();const undo=await p.locator('#journalCanvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.every(x=>x===0));if(!undo)throw Error('undo failed');
await p.locator('#turnPage').click();if(await p.locator('#pageTitle').textContent()!=='Page two')throw Error('page turn failed');
await p.screenshot({path:path.join(os.tmpdir(),'unfinished-journal.png')});
await p.locator('#closeJournal').click();await p.locator('nav a[href="#workshop"]').click();await p.locator('#power').click();await p.locator('[data-cmd="whoami"]').click();if(!(await p.locator('#terminalOut').textContent()).includes('Anshuman Nigam'))throw Error('terminal failed');
await p.locator('#cmd').fill('<img src=x onerror=alert(1)>');await p.locator('#terminalForm button').click();if(!(await p.locator('#terminalOut').textContent()).includes('Unknown command'))throw Error('unsafe terminal validation failed');
await p.locator('#powerOff').click();await p.locator('nav a[href="#archives"]').click();await p.locator('[data-dossier="Problem"]').click();if(!(await p.locator('#fileDialog').evaluate(x=>x.open)))throw Error('file dialog failed');await p.keyboard.press('Escape');
await p.locator('#boxSecret').click();await p.locator('nav a[href="#cinema"]').click();await p.locator('#reel').click();
await p.locator('#arcade').click();await p.locator('#gameStart').click();await p.waitForTimeout(350);await p.keyboard.press('ArrowUp');await p.locator('#gamePause').click();await p.locator('#gameClose').click();
if(await p.locator('#ending').evaluate(e=>e.hidden))throw Error('alternate ending failed');
await p.locator('#reduce').click();if(!(await p.locator('html').evaluate(e=>e.classList.contains('reduced'))))throw Error('reduced mode failed');
const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,reducedMotion:'reduce'});
mobile.on('pageerror',e=>errors.push(String(e))); await mobile.goto('http://127.0.0.1:8767/motion/');await mobile.locator('#skipIntro').click();await mobile.screenshot({path:path.join(os.tmpdir(),'unfinished-mobile.png')});
const overflow=await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);if(overflow)throw Error('mobile horizontal overflow');
await mobile.locator('#openJournal').click();if(!(await mobile.locator('#journalCanvas').isVisible()))throw Error('mobile journal missing');
if(errors.length)throw Error(errors.join('\n'));
console.log('PASS: desktop countdown, artwork, eggs, journal ink/undo/page turn, terminal commands/input safety, dossiers, Snake, alternate ending, reduced motion, mobile width + journal; no page errors or HTTP errors.');
}finally{await browser.close();host.kill();}
})().catch(e=>{console.error(e);process.exit(1)})
