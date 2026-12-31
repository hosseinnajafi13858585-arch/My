import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'};
const server=http.createServer((req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const relative=pathname.replace(/^\/+/,'')||'index.html';
  const file=path.resolve(root,relative);
  if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);return res.end('Forbidden');}
  fs.stat(file,(err,stat)=>{
    if(err||!stat.isFile()){res.writeHead(404);return res.end('Not found');}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
    fs.createReadStream(file).pipe(res);
  });
});
await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2});
  const page=await context.newPage();
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  await page.goto('http://127.0.0.1:4173/index.html',{waitUntil:'domcontentloaded'});
  await page.locator('#email').waitFor({state:'visible',timeout:15000});
  const cloudMergeChecks=await page.evaluate(()=>{
    const merge=window.MizanMergeStartupKeys;
    const eq=(a,b)=>{const sort=o=>Object.fromEntries(Object.keys(o).sort().map(k=>[k,o[k]]));return JSON.stringify(sort(a))===JSON.stringify(sort(b));};
    const localWins=merge({a:'base-a',b:'base-b',c:'remote-c'},{a:'offline-a'},{a:'base-a',b:'base-b'},true);
    const remoteWinsUnchanged=merge({a:'remote-a',c:'remote-c'},{a:'base-a',b:'offline-b'},{a:'base-a'},true);
    const missingRemoteRow=merge({}, {a:'base-a',b:'base-b'}, {a:'base-a',b:'base-b'}, false);
    const noSnapshot=merge({a:'remote-a'},{a:'legacy-a',b:'legacy-b'},null,true);
    const emptyLocalExisting=merge({a:'remote-a'}, {}, {a:'base-a'}, true);
    const emptyLocalMissing=merge({}, {}, {a:'base-a'}, false);
    return{localEditsAndDeletions:eq(localWins,{a:'offline-a',c:'remote-c'}),remoteUnchangedKeysPreserved:eq(remoteWinsUnchanged,{a:'remote-a',b:'offline-b',c:'remote-c'}),missingRemoteRestoresSnapshot:eq(missingRemoteRow,{a:'base-a',b:'base-b'}),noSnapshotLegacyMerge:eq(noSnapshot,{a:'remote-a',b:'legacy-b'}),emptyLocalDoesNotDeleteRemote:eq(emptyLocalExisting,{a:'remote-a'}),emptyLocalMissingRowRestoresSnapshot:eq(emptyLocalMissing,{a:'base-a'})};
  });
  if(Object.values(cloudMergeChecks).some(value=>!value))throw new Error('Offline/cloud merge regression: '+JSON.stringify(cloudMergeChecks));
  await page.locator('#password').waitFor({state:'visible'});
  if(await page.title()!=='Mizan') throw new Error('Login page title did not load');
  const iconLink=await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
  const iconResponse=await page.request.get('http://127.0.0.1:4173/'+iconLink.replace(/^\.\//,''));
  if(!iconResponse.ok()) throw new Error('Apple touch icon is not reachable');
  const manifestLink=await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifestResponse=await page.request.get('http://127.0.0.1:4173/'+manifestLink.replace(/^\.\//,''));
  if(!manifestResponse.ok()) throw new Error('PWA manifest is not reachable');
  const manifest=await manifestResponse.json();
  if(manifest.display!=='standalone'||!manifest.icons?.length) throw new Error('PWA manifest is incomplete');
  const motionName=await page.locator('.panel').evaluate(el=>getComputedStyle(el).animationName);
  if(motionName!=='mznLoginIn') throw new Error('Login motion layer did not activate');
  await page.evaluate(()=>{
    const event=new Event('beforeinstallprompt',{cancelable:true});
    event.preventDefault=()=>{};
    event.prompt=async()=>{window.__mizanInstallPrompted=true;};
    event.userChoice=Promise.resolve({outcome:'accepted'});
    window.dispatchEvent(event);
  });
  if(!(await page.locator('#install-app').isVisible())) throw new Error('Android install affordance did not appear');
  await page.locator('#install-app').click();
  await page.waitForFunction(()=>window.__mizanInstallPrompted===true);
  const iosContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'});
  const iosPage=await iosContext.newPage();
  await iosPage.goto('http://127.0.0.1:4173/index.html',{waitUntil:'domcontentloaded'});
  await iosPage.locator('#install-app').waitFor({state:'visible',timeout:10000});
  let iosInstallMessage='';
  iosPage.on('dialog',async dialog=>{iosInstallMessage=dialog.message();await dialog.dismiss();});
  await iosPage.locator('#install-app').click();
  if(!iosInstallMessage.includes('Add to Home Screen')) throw new Error('iOS Add to Home Screen instructions did not appear');
  await iosContext.close();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
  if(overflow) throw new Error('Horizontal overflow on 390px mobile viewport');
  await page.locator('#toggle-password').click();
  if(await page.locator('#password').getAttribute('type')!=='text') throw new Error('Password reveal control failed');
  await page.locator('#toggle-password').click();
  if(await page.locator('#password').getAttribute('type')!=='password') throw new Error('Password hide control failed');
  await page.locator('#forgot').click();
  if(!(await page.locator('#heading').textContent()).includes('بازیابی')) throw new Error('Password recovery mode did not open');
  await page.locator('#submit').waitFor({state:'visible'});
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#email').waitFor({state:'visible',timeout:15000});
  const controlled=await page.evaluate(()=>!!navigator.serviceWorker.controller);
  if(!controlled) throw new Error('Service worker did not take control after reload');
  const cacheState=await page.evaluate(async()=>{
    const names=await caches.keys();let found=false;
    for(const name of names){const c=await caches.open(name);const keys=await c.keys();if(keys.some(k=>k.url.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js')))found=true;}
    return {names,criticalLibraryCached:found};
  });
  if(!cacheState.criticalLibraryCached) throw new Error('Supabase client was not cached for offline startup');
  await context.setOffline(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#email').waitFor({state:'visible',timeout:15000});
  const offlineGate=await page.locator('#gate').isVisible();
  if(!offlineGate) throw new Error('Offline unauthenticated visit should stay on the login gate');
  await page.evaluate(()=>{
    const uid='00000000-0000-4000-8000-000000000001';
    const now=Math.floor(Date.now()/1000);
    const session={access_token:'eyJhbGciOiJub25lIn0.eyJleHAiOjQxMDAwMDAwMDB9.',token_type:'bearer',expires_in:86400,expires_at:now+86400,refresh_token:'offline-smoke-test-token',user:{id:uid,aud:'authenticated',role:'authenticated',email:'offline-smoke@example.invalid',app_metadata:{provider:'email',providers:['email']},user_metadata:{username:'owner',full_name:'آزمایش'},created_at:new Date().toISOString()}};
    localStorage.setItem('sb-jrhihuaswonlcdkhoabf-auth-token',JSON.stringify(session));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#email').waitFor({state:'visible',timeout:15000});
  if(!(await page.locator('#gate').isVisible()))throw new Error('Offline session without a local snapshot must not unlock the app');
  await page.evaluate(()=>{
    const uid='00000000-0000-4000-8000-000000000001';
    localStorage.setItem('mizan-cloud-snapshot-'+uid,JSON.stringify({schema:1,ownerUsername:'owner',keys:{}}));
  });
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#workspace').waitFor({state:'visible',timeout:20000});
  const gateAfterSession=await page.locator('#gate').isVisible();
  if(gateAfterSession) throw new Error('Offline authenticated session unexpectedly returned to login gate');
  const appFrame=page.frameLocator('#appframe');
  await appFrame.locator('#page-content').waitFor({state:'attached',timeout:20000});
  await appFrame.locator('#app').waitFor({state:'visible',timeout:20000});
  const offlineAppText=await appFrame.locator('#app').innerText();
  if(!offlineAppText.trim()) throw new Error('Authenticated offline app shell did not render');
  const modalGuardInstalled=await appFrame.locator('#app').evaluate(()=>window.__mizanModalLayerSyncInstalled===true);
  if(!modalGuardInstalled)throw new Error('Modal layer synchronization did not initialize');
  const appOverflow=await appFrame.locator('html').evaluate(el=>el.scrollWidth>window.innerWidth);
  if(appOverflow)throw new Error('Horizontal overflow in the authenticated app at iPhone width');
  const visibleButtons=await appFrame.locator('#app button').count();
  if(visibleButtons<5)throw new Error('Core dashboard controls did not render');
  const pageSections=await appFrame.locator('#page-content > *').count();
  if(pageSections<1) throw new Error('Offline dashboard content did not render');
  const routes=['weather','today','months','month-detail','reminders','records','finance','achievements','settings','users','audit','dashboard','market','documents','reminders-db','calendar','compare','behavior','more','amir-hours'];
  for(const route of routes){
    await appFrame.locator('#app').evaluate((el,name)=>window.App.navigate(name),route);
    const sectionCount=await appFrame.locator('#page-content').evaluate(el=>el.children.length);
    if(sectionCount<1)throw new Error('App route did not render: '+route);
    const routeText=await appFrame.locator('#page-content').innerText();
    if(routeText.includes('خطا در بارگذاری صفحه'))throw new Error('App route threw a render error: '+route);
    const mobileRouteOverflow=await appFrame.locator('html').evaluate(el=>el.scrollWidth>el.clientWidth+1);
    if(mobileRouteOverflow)throw new Error('Horizontal overflow on mobile route: '+route);
  }
  await appFrame.locator('#app').evaluate(()=>{
    Object.keys(localStorage).filter(k=>k.startsWith('mizan-amir-time-v1:')).forEach(k=>localStorage.removeItem(k));
    window.App.navigate('amir-hours');
  });
  await appFrame.locator('.mzn-amir-hours').waitFor({state:'visible',timeout:10000});
  await appFrame.locator('#app').evaluate(()=>{if(document.querySelector('.modal-back')&&window.Modal)window.Modal.close();});
  const amrMonthDays=await appFrame.locator('.amr-day').count();
  const amrDefaultExit=await appFrame.locator('input[data-amr-field="exitHour"]').inputValue();
  const amrDefaultExitMinute=await appFrame.locator('input[data-amr-field="exitMinute"]').inputValue();
  if(amrMonthDays!==await appFrame.locator('#app').evaluate(()=>Jalali.daysInMonth(...Jalali.today().slice(0,2)))||amrDefaultExit!=='۲۱'||amrDefaultExitMinute!=='۰۰')throw new Error('AMIR TIME Jalali day count or default exit 21:00 is incorrect');
  const amrEntryHour=appFrame.locator('input[data-amr-field="entryHour"]'),amrEntryMinute=appFrame.locator('input[data-amr-field="entryMinute"]');
  for(const sample of [['09','15','۰ ساعت و ۰ دقیقه'],['09','16','۰ ساعت و ۳۲ دقیقه'],['09','30','۱ ساعت و ۰ دقیقه'],['10','00','۲ ساعت و ۰ دقیقه']]){
    await amrEntryHour.fill(sample[0]);await amrEntryMinute.fill(sample[1]);
    const deficit=await appFrame.locator('.amr-daily-stat.red strong').innerText();
    if(deficit!==sample[2])throw new Error('AMIR TIME late deduction mismatch for '+sample[0]+':'+sample[1]+' => '+deficit);
  }
  await appFrame.locator('input[data-amr-field="exitHour"]').fill('20');
  await appFrame.locator('input[data-amr-field="exitMinute"]').fill('30');
  await appFrame.locator('[data-amr-day="2"]').click();
  if(await appFrame.locator('input[data-amr-field="exitHour"]').inputValue()!=='۲۱'||await appFrame.locator('input[data-amr-field="exitMinute"]').inputValue()!=='۰۰')throw new Error('AMIR TIME exit time was not independent between days');
  await appFrame.locator('input[data-amr-field="entryHour"]').fill('09');
  await appFrame.locator('input[data-amr-field="entryMinute"]').fill('30');
  const amrLateToggle=appFrame.locator('input[data-amr-late]');
  if(!(await amrLateToggle.isChecked()))throw new Error('AMIR TIME late deduction must default to Yes');
  await amrLateToggle.uncheck();
  if(await appFrame.locator('.amr-daily-stat.red strong').innerText()!=='۰ ساعت و ۰ دقیقه')throw new Error('AMIR TIME disabled late deduction was not zero');
  await amrLateToggle.check();
  await appFrame.locator('input[data-amr-field="exitHour"]').fill('08');
  if(!(await appFrame.locator('#amr-validation').innerText()).includes('ساعت خروج باید بعد از ساعت ورود'))throw new Error('AMIR TIME accepted exit before entry');
  await appFrame.locator('input[data-amr-field="exitHour"]').fill('21');
  const amrMonthTotals=await appFrame.locator('#app').evaluate(()=>Object.fromEntries(['gross','deficit','net'].map(k=>[k,document.querySelector('[data-amr-total="'+k+'"]').textContent])));
  if(amrMonthTotals.gross!=='۲۲ ساعت و ۰ دقیقه'||amrMonthTotals.deficit!=='۳ ساعت و ۰ دقیقه'||amrMonthTotals.net!=='۱۹ ساعت و ۰ دقیقه')throw new Error('AMIR TIME monthly totals do not reconcile: '+JSON.stringify(amrMonthTotals));
  await appFrame.locator('#app').evaluate(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__amrCopiedReport=text;}}});
  });
  await appFrame.locator('#amr-copy').click();
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,80)));
  const amrReport=await appFrame.locator('#app').evaluate(()=>window.__amrCopiedReport||'');
  const amrLastDay=await appFrame.locator('#app').evaluate(()=>Jalali.faDigits(Jalali.daysInMonth(...Jalali.today().slice(0,2))));
  if(!amrReport.includes('روز ۱ |')||!amrReport.includes('روز '+amrLastDay+' |')||!amrReport.includes('مجموع کارکرد قبل از کسری')||!amrReport.includes('مجموع کارکرد بعد از کسری'))throw new Error('AMIR TIME copied report did not include every day and monthly totals');
  await appFrame.locator('[data-amr-day="1"]').click();
  await appFrame.locator('input[data-amr-field="entryHour"]').fill('10');
  await appFrame.locator('input[data-amr-field="entryMinute"]').fill('00');
  const amrValidation=await appFrame.locator('#app').evaluate(()=>{
    const z=window.document.querySelector('.amr-validation');
    return z&&z.textContent;
  });
  if(!amrValidation.includes('معتبر'))throw new Error('AMIR TIME valid-day status was not updated');
  const amrSavedLocal=await appFrame.locator('#app').evaluate(()=>{
    const t=Jalali.today(),k=t[0]+'-'+String(t[1]).padStart(2,'0'),state=JSON.parse(localStorage.getItem('mizan-amir-time-v1')||'{}'),d=state.months&&state.months[k]&&state.months[k].days&&state.months[k].days[String(t[2])];
    return d?{entry:d.entryHour,exit:d.exitHour,minute:d.exitMinute}:null;
  });
  if(!amrSavedLocal||amrSavedLocal.entry!=='10'||amrSavedLocal.exit!=='20'||amrSavedLocal.minute!=='30')throw new Error('AMIR TIME did not persist its daily record in local storage: '+JSON.stringify(amrSavedLocal));
  await appFrame.locator('#app').evaluate(()=>{window.App.navigate('today');window.App.navigate('amir-hours');});
  const reloadedApp=appFrame;
  await reloadedApp.locator('.mzn-amir-hours').waitFor({state:'visible',timeout:10000});
  await reloadedApp.locator('#app').evaluate(()=>{if(document.querySelector('.modal-back')&&window.Modal)window.Modal.close();});
  const amrReloadValues={entry:await reloadedApp.locator('input[data-amr-field="entryHour"]').inputValue(),exit:await reloadedApp.locator('input[data-amr-field="exitHour"]').inputValue(),minute:await reloadedApp.locator('input[data-amr-field="exitMinute"]').inputValue()};
  if(amrReloadValues.entry!=='۱۰'||amrReloadValues.exit!=='۲۰'||amrReloadValues.minute!=='۳۰')throw new Error('AMIR TIME data did not persist after page refresh: '+JSON.stringify(amrReloadValues));
  page.once('dialog',dialog=>dialog.accept());
  await reloadedApp.locator('#amr-finalize').click();
  await reloadedApp.locator('.amr-archive-row').waitFor({state:'visible',timeout:10000});
  if(await reloadedApp.locator('#amr-finalize').count()!==0||await reloadedApp.locator('input[data-amr-field="entryHour"]').isEnabled())throw new Error('AMIR TIME finalized month was not locked as read-only');
  const unpaidPayrollSeed=await appFrame.locator('#app').evaluate(()=>{
    const now=Jalali.today();
    const previous=(y,m)=>m===1?{y:y-1,m:12}:{y:y,m:m-1};
    const openMonth=previous(now[0],now[1]),settledMonth=previous(openMonth.y,openMonth.m);
    const openData=Store.blank();openData.fixedSalary=1234567;openData.hourlyRate=0;openData.hours.push({date:Jalali.fmt(openMonth.y,openMonth.m,1),hours:1});
    const settledData=Store.blank();settledData.fixedSalary=7654321;settledData.hourlyRate=0;settledData.hours.push({date:Jalali.fmt(settledMonth.y,settledMonth.m,1),hours:1});
    const openSaved=Store.saveMonth(openMonth.y,openMonth.m-1,openData),settledSaved=Store.saveMonth(settledMonth.y,settledMonth.m-1,settledData),settled=Store.settleMonth(settledMonth.y,settledMonth.m-1);
    App.navigate('dashboard');
    return{openSaved,settledSaved,settled,openMonth};
  });
  if(!unpaidPayrollSeed.openSaved||!unpaidPayrollSeed.settledSaved||!unpaidPayrollSeed.settled)throw new Error('Unsettled payroll test data could not be prepared');
  await appFrame.locator('#mzn-unpaid-payroll').waitFor({state:'visible',timeout:10000});
  const unpaidRows=appFrame.locator('#mzn-unpaid-payroll [data-unpaid-month]');
  if(await unpaidRows.count()!==1)throw new Error('Home should show only the previous month that is not settled');
  const unpaidRow=unpaidRows.first();
  if(await unpaidRow.getAttribute('data-unpaid-year')!==String(unpaidPayrollSeed.openMonth.y)||await unpaidRow.getAttribute('data-unpaid-month')!==String(unpaidPayrollSeed.openMonth.m-1))throw new Error('Unsettled payroll month was not identified correctly');
  if(!(await appFrame.locator('#mzn-unpaid-payroll').innerText()).includes('۱٬۲۳۴٬۵۶۷'))throw new Error('Final net salary was not rendered in the unsettled payroll card');
  await appFrame.locator('#app').evaluate(()=>window.Modal.close());
  await unpaidRow.click();
  await appFrame.locator('#page-content').getByText('حقوق خالص نهایی',{exact:true}).first().waitFor({state:'visible',timeout:10000});
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('dashboard'));
  const weatherClassification=await appFrame.locator('#app').evaluate(()=>{const f=window.MizanWeatherPrecipitation;if(typeof f!=='function')return null;return{snow:f(71,0,2,5,80),rain:f(61,1.2,0,1,70),mixed:f(61,1,.2,7,60),none:f(0,0,0,0,0)};});
  if(!weatherClassification||weatherClassification.snow.kind!=='snow'||weatherClassification.rain.kind!=='rain'||weatherClassification.mixed.kind!=='mixed'||weatherClassification.none.kind!=='none')throw new Error('Weather precipitation classifier misidentified rain, snow, mixed precipitation or dry weather');
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('today'));
  const salaryForecast=await appFrame.locator('#app').evaluate(()=>{
    const year=1405,mi=8,month=Store.blank(),date=d=>Jalali.fmt(year,mi+1,d);
    for(let d=1;d<=15;d++){
      month.hours.push({date:date(d),hours:d%2?7:8});
      month.websiteSales.push({date:date(d),amount:100000+d*1000});
    }
    month.storeSales.push({date:date(5),amount:250000});
    month.expenses.push({date:date(7),amount:20000});
    month.deductions.push({date:date(8),amount:10000});
    month.benefits.push({date:date(9),amount:15000});
    const cfg={fixedSalary:1000000,hourlyRate:10000,commissionTiers:[{minSales:0,maxSales:null,pct:5}]};
    const p=Analytics.predict(month,15,year,mi,cfg);
    const deductionChanged=JSON.parse(JSON.stringify(month));deductionChanged.deductions=[{date:date(8),amount:999999999}];const noDeductionImpact=Analytics.predict(deductionChanged,15,year,mi,cfg);const fridayLogged=month.hours.some(h=>Jalali.weekday(year,mi+1,Number(h.date.split('/')[2]))===6);return{valid:p.projectedSalary>0&&p.projectedHours>=Payroll.compute(month,cfg).totalHours,commissionRate:p.commissionPct,low:p.projectedSalaryLow,base:p.projectedSalary,high:p.projectedSalaryHigh,remaining:p.remainingWorkDays,dim:Jalali.daysInMonth(year,mi+1),elapsed:p.elapsedWorkDays,finite:[p.projectedSalary,p.projectedHours,p.projectedSales,p.commissionSharePct].every(Number.isFinite),deductionsIgnored:p.projectedSalary===noDeductionImpact.projectedSalary&&p.projectedSalaryLow===noDeductionImpact.projectedSalaryLow&&p.projectedSalaryHigh===noDeductionImpact.projectedSalaryHigh,fridayLogged:fridayLogged};
  });
  if(!salaryForecast.valid||salaryForecast.commissionRate!==5||salaryForecast.low>salaryForecast.base||salaryForecast.base>salaryForecast.high||!salaryForecast.finite||!salaryForecast.deductionsIgnored||!salaryForecast.fridayLogged||salaryForecast.remaining!==salaryForecast.dim-15||salaryForecast.elapsed!==15)throw new Error('Salary forecast calculation failed: '+JSON.stringify(salaryForecast));
  const sparseAttendance=await appFrame.locator('#app').evaluate(()=>{const year=1405,mi=8,month=Store.blank(),date=d=>Jalali.fmt(year,mi+1,d);for(let d=1;d<=15;d++)if(d<=5)month.hours.push({date:date(d),hours:8});const cfg={fixedSalary:1000000,hourlyRate:10000,commissionTiers:[{minSales:0,maxSales:null,pct:5}]},p=Analytics.predict(month,15,year,mi,cfg),expectedRate=(5/15)*.7,expectedHours=40+8*expectedRate*p.remainingWorkDays;return{hours:p.projectedHours,expectedHours,attendance:p.attendanceRate,expectedRate,projectedRemainingWorkDays:p.projectedRemainingWorkDays};});
  if(Math.abs(sparseAttendance.hours-sparseAttendance.expectedHours)>.001||Math.abs(sparseAttendance.attendance-sparseAttendance.expectedRate)>.001)throw new Error('Sparse-attendance forecast should estimate hours from attended-day hours and weighted attendance: '+JSON.stringify(sparseAttendance));
  const forecastUi=await appFrame.locator('#salary-forecast-card').innerText();
  if(!forecastUi.includes('پورسانت')||forecastUi.includes('هزینه')||!forecastUi.includes('ساعت کار پیش‌بینی‌شده')||!forecastUi.includes('فروش پیش‌بینی‌شده وب‌سایت')||!forecastUi.includes('فروش پیش‌بینی‌شده حضوری')||!forecastUi.includes('حقوق پیش‌بینی‌شده بدون کسورات')||forecastUi.includes('کسورات پیش‌بینی‌شده'))throw new Error('Monthly salary forecast breakdown is incomplete or includes deductions: '+forecastUi);
  const forecastBoxes=await appFrame.locator('#salary-forecast-card .forecast-metric').count();
  if(forecastBoxes<10)throw new Error('Salary forecast metrics are not displayed in separate bordered boxes: '+forecastBoxes);
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('dashboard'));
  await appFrame.locator('#mzn-salary-forecast').waitFor({state:'visible',timeout:10000});
  const dashboardForecast=await appFrame.locator('#mzn-salary-forecast').innerText();
  if(!dashboardForecast.includes('پیش‌بینی حقوق این ماه')||!dashboardForecast.includes('حقوق پیش‌بینی‌شده بدون کسورات')||!dashboardForecast.includes('ساعت کار پیش‌بینی‌شده')||!dashboardForecast.includes('سهم از حقوق پیش‌بینی‌شده')||dashboardForecast.includes('کسورات پیش‌بینی‌شده')||!dashboardForecast.includes('فروش پیش‌بینی‌شده وب‌سایت')||!dashboardForecast.includes('فروش پیش‌بینی‌شده حضوری')||dashboardForecast.includes('هزینه'))throw new Error('Actual home dashboard salary forecast is missing required details: '+dashboardForecast);
  await appFrame.locator('#app').evaluate(()=>{if(window.Modal&&Modal.isOpen())Modal.close();document.querySelectorAll('.dp-back,.dp-popup').forEach(n=>n.remove());});
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('calendar'));
  const solarCalendarText=await appFrame.locator('#page-content').innerText();
  if(!solarCalendarText.includes('تقویم شمسی و مناسبت‌ها')||!solarCalendarText.includes('مناسبت ایرانی')||!solarCalendarText.includes('مناسبت جهانی')||!solarCalendarText.includes('مناسبت قمری'))throw new Error('Solar calendar does not display Iranian, international and lunar observances');
  const globalDay=appFrame.locator('.mzn-cal-day[title*="روز جهانی"]').first();
  await globalDay.waitFor({state:'visible',timeout:10000});
  await globalDay.click();
  const selectedObservance=await appFrame.locator('#mzn-cal-events').innerText();
  if(!selectedObservance.includes('روز جهانی'))throw new Error('Selecting a Solar Hijri calendar date did not show its international observance');
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('dashboard'));
  const dashboardLastCard=await appFrame.locator('#app .mzn-dashboard').evaluate(node=>node.lastElementChild&&node.lastElementChild.id);
  if(dashboardLastCard!=='mzn-salary-forecast')throw new Error('Salary forecast must be the final item on the home dashboard; last item is '+dashboardLastCard);
  const attendancePromptCount=await appFrame.locator('#mzn-att-hours').count();
  if(attendancePromptCount){
    const attendanceOriginal=await appFrame.locator('#app').evaluate(()=>{
      const t=Jalali.today(),date=Jalali.fmt(t[0],t[1],t[2]),key=Store.mkey(t[0],t[1]-1);
      window.__mznAttendanceSmoke={date,key,previous:localStorage.getItem(key)};
      return window.__mznAttendanceSmoke;
    });
    await appFrame.locator('#mzn-att-hours').click();
    await appFrame.locator('#hf-sv').waitFor({state:'visible',timeout:10000});
    const attendanceDateLabel=await appFrame.locator('#hf-d').innerText();
    if(!attendanceDateLabel.includes(attendanceOriginal.date))throw new Error('Attendance shortcut did not open the form for today');
    await appFrame.locator('#hf-c').click();
    await appFrame.locator('#app').evaluate(()=>{window.__mznAttendancePromptedDate=null;window.__mznAttendancePromptOpen=false;App.navigate('dashboard');});
    await appFrame.locator('#mzn-att-leave').waitFor({state:'visible',timeout:10000});
    await appFrame.locator('#mzn-att-leave').click();
    await appFrame.locator('#mzn-att-reason').waitFor({state:'visible',timeout:10000});
    await appFrame.locator('#mzn-att-reason').fill('کار شخصی - تست خودکار');
    await appFrame.locator('#mzn-att-reason-save').click();
    const automaticLeave=await appFrame.locator('#app').evaluate(()=>{
      const fixture=window.__mznAttendanceSmoke,p=Jalali.parse(fixture.date),m=Store.loadMonth(p[0],p[1]-1);
      const row=(m.leaves||[]).find(x=>x.date===fixture.date&&x.type==='full'&&x.reason==='کار شخصی - تست خودکار');
      if(fixture.previous===null)localStorage.removeItem(fixture.key);else localStorage.setItem(fixture.key,fixture.previous);
      return !!row;
    });
    if(!automaticLeave)throw new Error('Attendance prompt did not register a full-day leave automatically');
  }
  const monthFixture=await appFrame.locator('#app').evaluate(()=>{
    const year=1405,mi=8,month=mi+1,key=Store.mkey(year,mi),previous=localStorage.getItem(key),prevY=year,prevMi=mi-1,prevKey=Store.mkey(prevY,prevMi),prevOriginal=localStorage.getItem(prevKey);window.__mznMonthFixture={key,previous,prevKey,prevOriginal};
    const early=Jalali.fmt(year,month,1),late=Jalali.fmt(year,month,2),data=Store.blank();
    function pair(extra){return [{date:late,amount:200,notes:'late',hours:8,startTime:'10:00',endTime:'18:00',type:'full',reason:'late',...extra},{date:early,amount:100,notes:'early',hours:7,startTime:'09:00',endTime:'16:00',type:'full',reason:'early',...extra}];}
    data.hours=pair();data.websiteSales=pair();data.storeSales=pair();data.leaves=pair();data.expenses=pair();data.deductions=pair();data.benefits=pair();
    const previousData=Store.blank(),previousDate=Jalali.fmt(prevY,prevMi+1,1);
    previousData.hours=[{date:previousDate,hours:9,startTime:'09:00',endTime:'18:00'}];
    previousData.websiteSales=[{date:previousDate,amount:100,notes:'previous website'}];
    previousData.storeSales=[{date:previousDate,amount:100,notes:'previous store'}];
    previousData.expenses=[{date:previousDate,amount:50,notes:'previous expense'}];
    const previousSaved=Store.saveMonth(prevY,prevMi,previousData);
    const saved=Store.saveMonth(year,mi,data);
    window.__mznSettleListenerReady=false;window.__mznNativeAddEventListener=EventTarget.prototype.addEventListener;EventTarget.prototype.addEventListener=function(type,listener,options){if(this&&this.id==='md-settle'&&type==='click')window.__mznSettleListenerReady=true;return window.__mznNativeAddEventListener.call(this,type,listener,options);};
    App.openMonth(year,mi);
    return{year,mi,key,previous,prevKey,prevOriginal,previousSaved,early,late,earlyLabel:Fmt.fullDate(early),lateLabel:Fmt.fullDate(late),saved};
  });
  if(!monthFixture.saved||!monthFixture.previousSaved)throw new Error('Could not seed isolated monthly date-order and comparison fixtures');
  await appFrame.locator('#md-settle').waitFor({state:'visible',timeout:10000});
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>{var started=Date.now();function poll(){if(window.__mznSettleListenerReady||Date.now()-started>5000){EventTarget.prototype.addEventListener=window.__mznNativeAddEventListener;delete window.__mznNativeAddEventListener;resolve();}else setTimeout(poll,10);}poll();}));
  const settleListenerReady=await appFrame.locator('#app').evaluate(()=>window.__mznSettleListenerReady===true);
  if(!settleListenerReady)throw new Error('Month settlement button click handler was not attached');
  const monthOrder=await appFrame.locator('#app').evaluate(()=>{
    const tables=[...document.querySelectorAll('#page-content table.dt')];
    return{tables:tables.length,rows:tables.map(table=>[...table.querySelectorAll('tbody tr')].map(row=>row.cells[0]?.textContent?.trim()||'')),editIndices:tables.map(table=>table.querySelector('tbody tr:first-child button.ed')?.getAttribute('data-ei')||null)};
  });
  if(monthOrder.tables!==7||monthOrder.rows.some(rows=>rows.length!==2)||monthOrder.rows.some(rows=>rows[0]!==monthFixture.earlyLabel||rows[1]!==monthFixture.lateLabel)||monthOrder.editIndices.some(index=>index!=='1'))throw new Error('Monthly records are not date-sorted or original edit indices were not preserved: '+JSON.stringify(monthOrder));
  const monthAddCases=[['add-hours','#hf-sv','#hf-c'],['add-websiteSales','#sf-sv','#sf-c'],['add-storeSales','#sf-sv','#sf-c'],['add-leaves','#lf-sv','#lf-c'],['add-expenses','#mf-sv','#mf-c'],['add-deductions','#mf-sv','#mf-c'],['add-benefits','#mf-sv','#mf-c']];
  for(const [trigger,save,cancel] of monthAddCases){
    await appFrame.locator('#'+trigger).click();
    await appFrame.locator(save).waitFor({state:'visible',timeout:10000});
    if(trigger==='add-leaves'){const leaveTypes=await appFrame.locator('#lf-tp option').evaluateAll(nodes=>nodes.map(node=>node.value));if(leaveTypes.join(',')!=='full,hourly')throw new Error('New leave form must offer only full-day and hourly leave: '+leaveTypes.join(','));}
    await appFrame.locator(cancel).click();
    await appFrame.locator(save).waitFor({state:'detached',timeout:10000});
  }
  const monthEditCases=[['#hf-sv','#hf-c'],['#sf-sv','#sf-c'],['#sf-sv','#sf-c'],['#lf-sv','#lf-c'],['#mf-sv','#mf-c'],['#mf-sv','#mf-c'],['#mf-sv','#mf-c']];
  for(let i=0;i<monthEditCases.length;i++){
    const [save,cancel]=monthEditCases[i];
    await appFrame.locator('#page-content table.dt').nth(i).locator('tbody tr:first-child button.ed').click();
    await appFrame.locator(save).waitFor({state:'visible',timeout:10000});
    await appFrame.locator(cancel).click();
    await appFrame.locator(save).waitFor({state:'detached',timeout:10000});
  }
  const quotaSafety=await appFrame.locator('#app').evaluate(()=>{
    const year=1405,mi=8,key=Store.mkey(year,mi),before=localStorage.getItem(key),originalSet=Storage.prototype.setItem,originalRemove=Storage.prototype.removeItem;
    let saveResult,settleResult,deleteResult;
    Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('Quota exceeded','QuotaExceededError');return originalSet.call(this,k,v);};
    try{saveResult=Store.saveMonth(year,mi,Object.assign(Store.loadMonth(year,mi),{fixedSalary:999999999}));settleResult=Store.settleMonth(year,mi);}finally{Storage.prototype.setItem=originalSet;}
    Storage.prototype.removeItem=function(k){if(k===key)throw new DOMException('Storage unavailable','QuotaExceededError');return originalRemove.call(this,k);};
    try{deleteResult=Store.deleteMonth(year,mi);}finally{Storage.prototype.removeItem=originalRemove;}
    return{saveRejected:saveResult===false,settlementRejected:settleResult===false,deleteRejected:deleteResult===false,notLocked:!Store.isMonthSettled(year,mi),dataUnchanged:localStorage.getItem(key)===before};
  });
  if(!quotaSafety.saveRejected||!quotaSafety.settlementRejected||!quotaSafety.deleteRejected||!quotaSafety.notLocked||!quotaSafety.dataUnchanged)throw new Error('Storage quota failures were not safely detected: '+JSON.stringify(quotaSafety));
  await appFrame.locator('#app').evaluate(()=>{window.__mznConfirmCalled=false;window.confirm=function(){window.__mznConfirmCalled=true;return true;};});
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  await appFrame.locator('#md-settle').click();
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  const settlementAction=await appFrame.locator('#app').evaluate(()=>({confirmCalled:window.__mznConfirmCalled===true,locked:Store.isMonthSettled(1405,8),modal:!!document.querySelector('#mzn-settlement-report')}));
  if(!settlementAction.confirmCalled||!settlementAction.locked||!settlementAction.modal)throw new Error('Month settlement did not lock and open the comparison popup: '+JSON.stringify(settlementAction));
  const mobilePopupBounds=await appFrame.locator('.modal').evaluate(el=>({width:el.getBoundingClientRect().width,height:el.getBoundingClientRect().height,viewport:window.innerWidth,viewportHeight:window.innerHeight}));
  if(mobilePopupBounds.width>mobilePopupBounds.viewport+1||mobilePopupBounds.height>mobilePopupBounds.viewportHeight+1)throw new Error('Settlement popup overflows mobile viewport: '+JSON.stringify(mobilePopupBounds));
  await page.setViewportSize({width:1365,height:900});
  const desktopPopupBounds=await appFrame.locator('.modal').evaluate(el=>({width:el.getBoundingClientRect().width,viewport:window.innerWidth}));
  if(desktopPopupBounds.width>desktopPopupBounds.viewport+1)throw new Error('Settlement popup overflows desktop viewport: '+JSON.stringify(desktopPopupBounds));
  await page.setViewportSize({width:390,height:844});
  const settlementReport=await appFrame.locator('#mzn-settlement-report').innerText();
  if(!settlementReport.includes('فروش حضوری')||!settlementReport.includes('فروش وب‌سایت')||!settlementReport.includes('ساعت کاری')||!settlementReport.includes('حقوق خالص')||!settlementReport.includes('پورسانت')||!settlementReport.includes('درصد پورسانت')||!settlementReport.includes('هزینه‌ها')||settlementReport.includes('کسورات')||!settlementReport.includes('اهداف این ماه')||!settlementReport.includes('موارد دریافتی و مزایا')||!settlementReport.includes('این ماه داشتی، ماه قبل نداشتی'))throw new Error('Settlement popup is missing metrics, monthly goals or benefit differences, or shows deductions: '+settlementReport);
  await appFrame.locator('#mzn-settlement-close').click();
  await appFrame.locator('#app').evaluate(()=>window.App.openMonth(1405,8));
  await appFrame.locator('#md-settle').waitFor({state:'detached',timeout:10000});
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,100)));
  const settlement=await appFrame.locator('#app').evaluate(()=>{
    const year=1405,mi=8,locked=Store.isMonthSettled(year,mi),saved=Store.loadMonth(year,mi),stats=Payroll.compute(saved),changed=Object.assign({},saved,{fixedSalary:999999999});
    const toolbars=[...document.querySelectorAll('#page-content .collapsible .toolbar')].map(el=>({text:el.innerText,buttons:[...el.querySelectorAll('button')].map(b=>({id:b.id,text:b.innerText,rects:b.getClientRects().length}))})),addButtons=[...document.querySelectorAll('#page-content .collapsible button[id^="add-"]')].map(b=>({id:b.id,text:b.innerText,rects:b.getClientRects().length,display:getComputedStyle(b).display,visibility:getComputedStyle(b).visibility}));return{locked,saveBlocked:Store.saveMonth(year,mi,changed)===false,deleteBlocked:Store.deleteMonth(year,mi)===false,snapshotNet:stats.netSalary,toolbarHidden:!addButtons.some(b=>b.rects>0)&&!toolbars.some(t=>t.buttons.some(b=>b.rects>0)),editHidden:!document.querySelector('table.dt button.ed'),settleHidden:!document.getElementById('md-settle')};
  });
  if(!settlement.locked||!settlement.saveBlocked||!settlement.deleteBlocked||!settlement.toolbarHidden||!settlement.editHidden||!settlement.settleHidden)throw new Error('Month settlement lock failed: '+JSON.stringify(settlement));
  await appFrame.locator('#app').evaluate(()=>{const f=window.__mznMonthFixture;if(f){if(f.previous===null)localStorage.removeItem(f.key);else localStorage.setItem(f.key,f.previous);if(f.prevOriginal===null)localStorage.removeItem(f.prevKey);else localStorage.setItem(f.prevKey,f.prevOriginal);delete window.__mznMonthFixture;}window.App.navigate('today');});
  const marketFixture={meta:{unit:'toman',stale:false,updated_at:'2026-11-25T08:00:00.000Z'},data:[
    {symbol:'USD_IRR_FREE',name_fa:'دلار آمریکا',currency:'IRT',price:285000,change_pct:1,timestamp:'2026-11-25T08:00:00.000Z',timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
    {symbol:'EUR_IRR_FREE',name_fa:'یورو',currency:'IRT',price:313000,change_pct:.5,timestamp:'2026-11-25T08:00:00.000Z',timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
    {symbol:'GBP_IRR_FREE',name_fa:'پوند انگلیس',currency:'IRT',price:374000,change_pct:.4,timestamp:'2026-11-25T08:00:00.000Z',timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
    {symbol:'GOLD_18K_IRR',name_fa:'طلای ۱۸ عیار',currency:'IRT',price:25200000,change_pct:-.5,timestamp:'2026-11-25T08:00:00.000Z',timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
    {symbol:'COIN_EMAMI_IRR',name_fa:'سکه امامی',currency:'IRT',price:264000000,change_pct:.7,timestamp:'2026-11-25T08:00:00.000Z',timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
    {symbol:'USDT_IRR',name_fa:'تتر',currency:'IRT',price:291000,change_pct:1.8,timestamp:'2026-11-25T08:00:00.000Z',timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'nobitex'}
  ]};
  const marketResponse={status:200,contentType:'application/json',body:JSON.stringify(marketFixture)};
  await page.route('https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json',route=>route.fulfill(marketResponse));
  await page.route('https://cdn.jsdelivr.net/gh/iran-market/iran-market.github.io@main/data/popular.json',route=>route.fulfill(marketResponse));
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('market'));
  await appFrame.locator('.mzn-market-status').waitFor({state:'visible',timeout:10000});
  await appFrame.locator('.mzn-market-card').first().waitFor({state:'visible',timeout:10000}).catch(()=>{});
  const marketState=await appFrame.locator('.mzn-market').evaluate(el=>({cards:el.querySelectorAll('.mzn-market-card').length,status:(el.querySelector('#mzn-market-status')||{}).textContent||'',text:el.innerText.slice(0,900)}));
  if(marketState.cards!==6)throw new Error('Market feed did not render six fixture symbols: '+JSON.stringify(marketState));
  const marketText=await appFrame.locator('.mzn-market').innerText();
  if(!marketText.includes('طلای ۱۸ عیار')||!marketText.includes('سکه امامی')||!marketText.includes('تتر'))throw new Error('Market symbols did not render correctly');
  if(marketText.includes('منبع رایگان'))throw new Error('Market page still exposes the forbidden source label');
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('achievements'));
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,80)));
  const monthlyGoalsSmoke=await appFrame.locator('#app').evaluate(()=>{
    const m=Achievements.monthInfo(),data=Store.blank(),d1=Jalali.fmt(m.year,m.month,1),d2=Jalali.fmt(m.year,m.month,2),previousYear=m.month===1?m.year-1:m.year,previousMonth=(m.month+10)%12,previous=Store.blank(),originalLoadMonth=Store.loadMonth;
    previous.commissionPct=3;
    previous.hours=[{date:Jalali.fmt(previousYear,previousMonth+1,1),hours:10,startTime:'09:00',endTime:'19:00'}];
    previous.websiteSales=[{date:Jalali.fmt(previousYear,previousMonth+1,1),amount:10000000}];
    previous.storeSales=[{date:Jalali.fmt(previousYear,previousMonth+1,1),amount:10000000}];
    Store.loadMonth=function(y,mi,u){return Number(y)===previousYear&&Number(mi)===previousMonth?previous:originalLoadMonth.call(Store,y,mi,u);};
    try{
      data.commissionPct=3;
      data.hours=[{date:d1,hours:8,startTime:'09:00',endTime:'17:00'}];
      data.websiteSales=[{date:d1,amount:10000000}];
      data.storeSales=[{date:d2,amount:20000000}];
      const stats=Payroll.compute(data,Store.loadSettings()),goals=Achievements.getProgressForMonth(m.year,m.mi,data,Store.loadSettings());
      Store.loadMonth=function(y,mi,u){return Number(y)===previousYear&&Number(mi)===previousMonth?Store.blank():originalLoadMonth.call(Store,y,mi,u);};
      const unavailable=Achievements.getProgressForMonth(m.year,m.mi,data,Store.loadSettings()).filter(g=>['store_sales_growth','sales_hour_productivity','commission_growth'].includes(g.id)).every(g=>g.available===false&&g.target===0);
      return{month:m,stats:{sales:stats.totalSales,commissionPct:stats.commissionPct},goals:goals.map(g=>({id:g.id,progress:g.progress,done:g.done,target:g.target,available:g.available})),snapshot:Achievements.snapshot(null,m,data,Store.loadSettings()),unavailableWithoutBaseline:unavailable};
    }finally{Store.loadMonth=originalLoadMonth;}
  });
  const monthlyGoalText=await appFrame.locator('#page-content').innerText();
  const goalById=Object.fromEntries(monthlyGoalsSmoke.goals.map(g=>[g.id,g]));
  if(monthlyGoalsSmoke.goals.length!==9||!goalById.commission_3pct?.done||!goalById.store_sales_growth?.done||goalById.store_sales_growth.target!==10500000||!goalById.sales_hour_productivity?.done||goalById.sales_hour_productivity.target!==2100000||!goalById.commission_growth?.done||goalById.commission_growth.target!==630000||!monthlyGoalsSmoke.unavailableWithoutBaseline||monthlyGoalsSmoke.snapshot.sales!==30000000||!monthlyGoalText.includes('رسیدن به پورسانت ۳٪')||!monthlyGoalText.includes('ثبت منظم ورود و خروج')||!monthlyGoalText.includes('رشد فروش فروشگاه')||!monthlyGoalText.includes('افزایش بهره‌وری فروش به‌ازای هر ساعت')||!monthlyGoalText.includes('رشد مبلغ پورسانت')||monthlyGoalText.includes('مدیریت هزینه'))throw new Error('Automatic monthly goals are not calculated from prior-month baselines or safely disabled without baseline data: '+JSON.stringify(monthlyGoalsSmoke));

  await appFrame.locator('#add-goal').click();
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,80)));
  const navState=await appFrame.locator('#app').evaluate(()=>{
    const nav=window.parent.document.querySelector('.global-nav');
    return {guard:window.__mizanModalGuardInstalled,modal:!!document.querySelector('.modal-back'),iframeBody:document.body.className,parentBody:window.parent.document.body.className,navFound:!!nav,navPointer:nav?window.parent.getComputedStyle(nav).pointerEvents:'missing',modalApi:!!window.Modal,modalApiGuard:!!(window.Modal&&window.Modal.__mizanGuardInstalled)};
  });
  const navSuppressed=!!navState.navFound&&navState.iframeBody.includes('mzn-modal-open')&&navState.parentBody.includes('mzn-modal-open')&&navState.navPointer==='none';
  if(!navSuppressed)throw new Error('Floating navigation should hide while a modal is open: '+JSON.stringify(navState));
  await appFrame.locator('#gf-t').fill('تست آفلاین هدف');
  await appFrame.locator('#gf-target').fill('100000');
  await appFrame.locator('#gf-current').fill('25000');
  await appFrame.locator('#gf-sv').click();
  await appFrame.locator('#goal-list').getByText('تست آفلاین هدف').waitFor({state:'visible',timeout:10000});
  const navRestored=await appFrame.locator('#app').evaluate(()=>{const nav=window.parent.document.querySelector('.global-nav');return !!nav&&!document.body.classList.contains('mzn-modal-open')&&!window.parent.document.body.classList.contains('mzn-modal-open')&&window.parent.getComputedStyle(nav).pointerEvents!=='none';});
  if(!navRestored)throw new Error('Floating navigation did not return after modal close');
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('reminders'));
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,80)));
  await appFrame.locator('#add-rem').click();
  await appFrame.locator('#rf-t').fill('تست ساعت تهران');
  await appFrame.locator('#rf-d').waitFor({state:'visible'});
  await appFrame.locator('#rf-time').fill('09:30');
  const expectedReminder=await appFrame.locator('#app').evaluate(()=>{const t=Jalali.today(),g=Jalali.toGregorian(t[0],t[1],t[2]),utc=Date.UTC(g[0],g[1]-1,g[2],9,30)-210*60000;return new Date(utc).toISOString();});
  await appFrame.locator('#rf-sv').click();
  await appFrame.locator('#app').evaluate(()=>new Promise(resolve=>setTimeout(resolve,150)));
  const savedReminder=await appFrame.locator('#app').evaluate(()=>window.Reminders.load().find(x=>x.title==='تست ساعت تهران')?.dateTime||null);
  if(savedReminder!==expectedReminder)throw new Error('Reminder time was not saved as Jalali date and Tehran time: '+savedReminder+' expected '+expectedReminder);
  const reminderStages=await appFrame.locator('#app').evaluate(()=>({cloud:window.MizanNotificationDates&&[window.MizanNotificationDates.stage('2026-11-26','2026-11-25'),window.MizanNotificationDates.stage('2026-11-25','2026-11-25'),window.MizanNotificationDates.stage('2026-11-24','2026-11-25'),window.MizanNotificationDates.stage('2026-11-17','2026-11-25'),window.MizanNotificationDates.stage('2026-11-27','2026-11-25')],local:window.MizanReminderNotificationDates&&[window.MizanReminderNotificationDates.stage('2026-11-26','2026-11-25'),window.MizanReminderNotificationDates.stage('2026-11-25','2026-11-25'),window.MizanReminderNotificationDates.stage('2026-11-24','2026-11-25'),window.MizanReminderNotificationDates.stage('2026-11-17','2026-11-25'),window.MizanReminderNotificationDates.stage('2026-11-27','2026-11-25')],leap:window.MizanNotificationDates&&window.MizanNotificationDates.addDays('2026-03-01',-1)}));
  if(!reminderStages.cloud||reminderStages.cloud.join(',')!=='day_before,due,overdue,,'||!reminderStages.local||reminderStages.local.join(',')!=='day_before,due,overdue,,'||reminderStages.leap!=='2026-02-28')throw new Error('Reminder notification day-before, due-date and overdue scheduling failed: '+JSON.stringify(reminderStages));
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('reminders'));
  await appFrame.locator('.reminder-item').waitFor({state:'visible',timeout:10000});
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('settings'));
  await appFrame.locator('#stor-body').waitFor({state:'visible'});
  await appFrame.locator('#stor-body').getByText('داده‌های محلی میزان',{exact:true}).waitFor({state:'visible',timeout:10000});
  const paletteBefore=await appFrame.locator('#app').evaluate(()=>window.Store.getPalette());
  for(const palette of ['emerald','purple','gold','gray','brown','blue','red','cream']){
    const choice=appFrame.locator('.mzn-palette-choice[data-color-palette="'+palette+'"]');
    await choice.click();
    const active=await appFrame.locator('#app').evaluate((el,key)=>document.documentElement.getAttribute('data-palette')===key&&window.Store.getPalette()===key,palette);
    if(!active)throw new Error('Palette did not apply or persist: '+palette);
    await page.waitForFunction(key=>document.documentElement.getAttribute('data-palette')===key,palette,{timeout:5000});
    if(await choice.getAttribute('aria-pressed')!=='true')throw new Error('Palette selection state did not update: '+palette);
  }
  await appFrame.locator('.mzn-palette-choice[data-color-palette="'+paletteBefore+'"]').click();
  await page.waitForFunction(key=>document.documentElement.getAttribute('data-palette')===key,paletteBefore,{timeout:5000});
  await appFrame.locator('#stor-ref').click();
  await appFrame.locator('#stor-body').getByText('کش‌های برنامه',{exact:true}).waitFor({state:'visible',timeout:10000});
  await page.locator('.global-nav .nav-tab[data-page="more"]').click();
  const moreActive=await page.locator('.global-nav .nav-tab[data-page="more"]').getAttribute('class');
  if(!moreActive.includes('active'))throw new Error('Floating navigation did not switch pages');
  const themeBefore=await appFrame.locator('#app').evaluate(()=>document.documentElement.getAttribute('data-theme'));
  await appFrame.locator('#tb-theme').click();
  const themeAfter=await appFrame.locator('#app').evaluate(()=>document.documentElement.getAttribute('data-theme'));
  if(themeBefore===themeAfter)throw new Error('Theme toggle did not change the app theme');
  await appFrame.locator('#tb-theme').click();

  await page.setViewportSize({width:1365,height:900});
  const desktopOverflowRoutes=[];
  for(const route of routes){
    await appFrame.locator('#app').evaluate((el,name)=>window.App.navigate(name),route);
    const overflow=await appFrame.locator('html').evaluate(el=>el.scrollWidth>el.clientWidth+1);
    if(overflow)desktopOverflowRoutes.push(route);
  }
  if(desktopOverflowRoutes.length)throw new Error('Horizontal overflow on desktop routes: '+desktopOverflowRoutes.join(', '));
  await page.setViewportSize({width:390,height:844});
  await appFrame.locator('#app').evaluate(()=>window.App.navigate('today'));
  if(pageErrors.length) throw new Error('Browser runtime errors: '+pageErrors.join(' | '));
  console.log(JSON.stringify({result:'passed',viewport:'390x844',desktopViewport:'1365x900',mobileRouteOverflow:false,desktopRouteOverflow:false,manifest:true,appleTouchIcon:true,passwordToggle:true,recoveryMode:true,loginMotion:motionName,androidInstallPrompt:true,iosAddToHomeScreen:true,serviceWorkerControlled:controlled,criticalLibraryCached:cacheState.criticalLibraryCached,offlineUnauthenticatedGate:true,offlineAuthenticatedSession:true,missingSnapshotBlocked:true,authenticatedOfflineDashboard:true,modalGuardInstalled,appOverflow:false,visibleButtons,pageSections,routeCount:routes.length,monthlyDateOrder:true,monthlyEditIndexPreserved:true,monthSettlementLock:true,monthSettlementComparison:true,salaryForecastBoxes:true,monthStorageFailureSafety:true,goalCreate:true,reminderTehranTime:true,reminderDayBeforeAndDueDate:true,storageMonitor:true,navInteraction:true,themeToggle:true,pageErrors},null,2));
} finally {
  if(browser) await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
