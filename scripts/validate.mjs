import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const files = ['index.html','index-1.html','mizan-enhancements.js','sw.js','manifest.webmanifest','icon.svg','apple-touch-icon.png'];
for (const p of files) assert.ok(fs.existsSync(new URL('../' + p, import.meta.url)), 'Missing required file: ' + p);
for (const p of ['mizan-enhancements.js','sw.js']) new vm.Script(read(p), { filename: p });
for (const p of ['index.html','index-1.html']) {
  const html = read(p);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  let count = 0;
  for (let i=0; i<scripts.length; i++) {
    const attrs=scripts[i][1]||'', body=scripts[i][2]||'';
    if (/\bsrc\s*=/.test(attrs) || !body.trim() || /type\s*=\s*["']application\/json["']/i.test(attrs)) continue;
    new vm.Script(body, { filename: p + ':inline-' + (i+1) });
    count++;
  }
  assert.ok(count > 0, 'No inline scripts validated in ' + p);
  const staticMarkup=html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'');
  const ids=[...staticMarkup.matchAll(/\bid=["']([^"']+)["']/g)].map(m=>m[1]);
  const duplicates=ids.filter((id,i)=>ids.indexOf(id)!==i);
  assert.deepEqual([...new Set(duplicates)], [], 'Duplicate static HTML ids in ' + p);
  for (const m of staticMarkup.matchAll(/(?:src|href)=["'](\.\/[^"'?#]+)(?:\?[^"']*)?["']/g)) {
    const local=m[1].replace(/^\.\//,'');
    assert.ok(fs.existsSync(new URL('../'+local,import.meta.url)), p+' references missing local asset '+local);
  }
  console.log(p+': '+count+' inline scripts; static IDs and local assets OK');
}
const manifest=JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.display,'standalone');
assert.ok(manifest.start_url && manifest.scope && manifest.icons?.length);
assert.ok(manifest.icons.some(icon=>String(icon.sizes).includes('192x192')),'192px install icon missing');
assert.ok(manifest.icons.some(icon=>String(icon.sizes).includes('512x512')),'512px install icon missing');
const appleIcon=fs.readFileSync(new URL('../apple-touch-icon.png',import.meta.url));
assert.deepEqual([...appleIcon.subarray(0,8)],[137,80,78,71,13,10,26,10],'Apple touch icon is not a valid PNG');
assert.equal(appleIcon.readUInt32BE(16),180,'Apple touch icon width must be 180px');
assert.equal(appleIcon.readUInt32BE(20),180,'Apple touch icon height must be 180px');
for (const icon of manifest.icons) if (icon.src.startsWith('./')) assert.ok(fs.existsSync(new URL('../'+icon.src.slice(2),import.meta.url)), 'Missing manifest icon '+icon.src);
const sw=read('sw.js');
const shell=sw.match(/const SHELL_FILES=\[([\s\S]*?)\];/);
assert.ok(shell,'Service worker shell list missing');
for (const item of [...shell[1].matchAll(/'([^']+)'/g)].map(m=>m[1])) {
  const path=item.split('?')[0].replace(/^\.\//,'');
  assert.ok(fs.existsSync(new URL('../'+path,import.meta.url)), 'Service worker precache file missing: '+path);
}
assert.match(sw,/supabase\.co/,'Service worker must never cache Supabase API/auth responses');
assert.match(sw,/CRITICAL_CDN_FILES=.*supabase-js/,'Critical Supabase client must be precached for offline startup');
assert.match(read('index.html'),/mizan-cloud-snapshot-/,'Offline snapshot key missing');
assert.match(read('index.html'),/auth\.getSession\(\)/,'Offline entry must require an existing Supabase session');
assert.match(read('index.html'),/beforeinstallprompt/,'Android install prompt handler missing');
assert.match(read('index.html'),/apple-mobile-web-app-capable/,'iOS web app metadata missing');
assert.match(read('index-1.html'),/mizan-premium-motion-v1/,'App motion layer missing');
assert.match(read('index-1.html'),/mizan-enhancements\.js\?v=64/,'Enhancement cache version mismatch');
const appHtml=read('index-1.html');
const ext=read('mizan-enhancements.js');
assert.ok(ext.includes('window.MizanWeatherPrecipitation=weatherPrecipitation')&&ext.includes('precipitation_type')&&ext.includes('snowfall_sum')&&ext.includes('بارش روزهای آینده'),'Weather must render explicit rain/snow forecast');
assert.ok(ext.includes('weatherDataCache')&&ext.includes('Date.now()-cached.savedAt<10*60*1000'),'Weather should reuse recent cached forecast data');
assert.ok(appHtml.includes('attendanceRate*attendanceMultiplier*remaining.length')&&appHtml.includes('projectedRemainingWorkDays'),'Forecast must account for attendance rate and actual workday hours');
assert.ok(appHtml.includes('projectedWebsiteSales')&&appHtml.includes('projectedStoreSales'),'Separate website and in-person sales forecast fields missing');
const forecastStart=appHtml.indexOf('id="salary-forecast-card"'),forecastEnd=appHtml.indexOf('frag.appendChild(ac)',forecastStart),forecastSection=forecastStart>=0&&forecastEnd>forecastStart?appHtml.slice(forecastStart,forecastEnd):'';
assert.ok(forecastSection&&forecastSection.includes('forecast-metric')&&forecastSection.includes('فروش پیش‌بینی‌شده وب‌سایت')&&forecastSection.includes('فروش پیش‌بینی‌شده حضوری'),'Salary forecast must use separate bordered metric cards');
assert.doesNotMatch(forecastSection,/هزینه|projectedExpenses|expenseSharePct|کسورات پیش‌بینی‌شده|projectedDeductions/,'Salary forecast must exclude expenses and deduction lines');
assert.ok(forecastSection.includes('projectedSalary')&&forecastSection.includes('بدون کسورات'),'Salary forecast must display the estimated salary before deductions');
assert.ok(appHtml.includes('function buildSettlementComparisonHtml')&&appHtml.includes('mzn-settlement-report')&&appHtml.includes('فروش حضوری')&&appHtml.includes('فروش وب‌سایت'),'Monthly settlement comparison popup is missing');
const comparisonStart=appHtml.indexOf('function buildSettlementComparisonHtml'),comparisonEnd=appHtml.indexOf('function renderMonthDetail',comparisonStart),comparisonHelper=comparisonStart>=0&&comparisonEnd>comparisonStart?appHtml.slice(comparisonStart,comparisonEnd):'';
assert.ok(comparisonHelper,'Settlement comparison helper extraction failed');
const achievementStart=appHtml.indexOf('var Achievements=(function(){'),achievementEnd=appHtml.indexOf('\n</script>',achievementStart),achievementCode=achievementStart>=0&&achievementEnd>achievementStart?appHtml.slice(achievementStart,achievementEnd):'';
assert.ok(achievementCode.includes("id:'commission_3pct'")&&!achievementCode.includes("id:'expense_control'")&&achievementCode.includes("id:'attendance_90'")&&achievementCode.includes("id:'sales_days_12'")&&achievementCode.includes("id:'online_share_10'")&&achievementCode.includes('mi:v.month-1'),'Monthly goals must use the current Jalali month and real sales, attendance and commission metrics');
assert.ok(comparisonHelper.includes('اهداف این ماه')&&comparisonHelper.includes('موارد دریافتی و مزایا')&&comparisonHelper.includes('این ماه داشتی، ماه قبل نداشتی')&&comparisonHelper.includes("key:'commissionPct'"),'Settlement report must show monthly goals, benefit changes and commission rate');
const comparisonTest=new Function("var Fmt={money:function(v){return String(v);},hours:function(v){return String(v);},pct:function(v){return String(v);}};var Achievements={snapshot:function(){return{attendanceRate:0,salesDays:0,websiteSharePct:0};},getProgressForMonth:function(){return[];}};var Goals={load:function(){return[];}};var Jalali={parse:function(){return null;}};var escH=function(v){return String(v);};"+comparisonHelper+"return {better:buildSettlementComparisonHtml({storeSales:200,websiteSales:300,totalHours:20,netSalary:500,commission:50,totalExpenses:40},{storeSales:100,websiteSales:100,totalHours:10,netSalary:400,commission:20,totalExpenses:60},'ماه جاری','ماه قبل',true),worse:buildSettlementComparisonHtml({storeSales:100,websiteSales:100,totalHours:10,netSalary:400,commission:20,totalExpenses:80},{storeSales:200,websiteSales:300,totalHours:20,netSalary:500,commission:50,totalExpenses:40},'ماه جاری','ماه قبل',true),missing:buildSettlementComparisonHtml({storeSales:0,websiteSales:0,totalHours:0,netSalary:0,commission:0,totalExpenses:0},{},'ماه جاری','ماه قبل',false)};")();
assert.ok(comparisonTest.better.includes('پیشرفت کردی')&&comparisonTest.worse.includes('پسرفت')&&comparisonTest.missing.includes('اطلاعات کافی')&&!comparisonTest.better.includes('کسورات'),'Settlement comparison must handle progress, regression and missing prior-month data without showing deductions');

assert.ok(ext.includes('function checkCloudReminderNotifications()')&&ext.includes('checkCloudReminderNotifications();')&&ext.includes('function notificationStage(dueDate,todayDate)')&&ext.includes("stage==='day_before'?'فردا':stage==='overdue'?'عقب‌افتاده':'امروز'")&&ext.includes("'reminder:'+x.id+':'+x.due_date+':'+stage"),'Cloud reminders must notify one day before and on the due date');
assert.ok(appHtml.includes('function localReminderStage(dueDate,todayDate)')&&appHtml.includes("stage==='day_before'?'فردا':stage==='overdue'?'عقب‌افتاده':'امروز'")&&appHtml.includes(":'+stage"),'Local reminders must notify one day before and on the due date');
const notificationHelperStart=ext.indexOf('function addGregorianDays'),notificationHelperEnd=ext.indexOf('function renderReminders',notificationHelperStart),notificationDateHelpers=notificationHelperStart>=0&&notificationHelperEnd>notificationHelperStart?ext.slice(notificationHelperStart,notificationHelperEnd):'';
assert.ok(notificationDateHelpers,'Cloud notification date helper extraction failed');
const notificationDateTest=new Function('var window={};'+notificationDateHelpers+"return [notificationStage('2026-11-26','2026-11-25'),notificationStage('2026-11-25','2026-11-25'),notificationStage('2026-11-24','2026-11-25'),notificationStage('2026-11-17','2026-11-25'),addGregorianDays('2026-03-01',-1)];")();
assert.deepEqual(notificationDateTest,['day_before','due','overdue',null,'2026-02-28']);

assert.ok(appHtml.includes("makeDpf('rf-d'")&&appHtml.includes('jalaliDateTimeInputToISO')&&appHtml.includes('jalaliTodayString')&&!appHtml.includes('type="datetime-local" id="rf-dt"'),'Legacy reminders must use a Jalali date picker');
assert.ok(appHtml.includes('function markFullLeave(dateStr,reason)')&&appHtml.includes('reason:reason'),'Automatic full-day leave must require and persist its reason');
assert.ok(read('index.html').includes('@supabase/supabase-js@2.119.2')&&appHtml.includes('@supabase/supabase-js@2.119.2')&&read('sw.js').includes('@supabase/supabase-js@2.119.2'),'Supabase browser SDK version must be pinned consistently');
assert.ok(read('index.html').includes('function mergeStartupKeys(')&&read('index.html').includes('mergeStartupKeys(remoteKeys,localKeys,baseKeys,remoteRowExists)'),'Offline startup must merge local changes against the last synced snapshot');
assert.ok(read('index.html').includes('Object.keys(remoteKeys).length===0)remoteExists=false'),'Empty cloud snapshots must not overwrite a populated local snapshot');
assert.ok(read('index.html').includes('if(!Object.keys(localKeys).length&&Object.keys(baseKeys).length)'),'Empty local storage must not be interpreted as deleting all cloud data');
assert.ok(read('index.html').includes('if(!result.data){var recoveryKeys=safeKeys()'),'Missing cloud row must be recovered from local data');
assert.match(appHtml,/function syncParentModalLayer\(open\)/,'Modal layer synchronization missing');
assert.match(appHtml,/syncParentModalLayer\(true\)/,'Opening a modal must suppress floating navigation');
assert.match(appHtml,/syncParentModalLayer\(false\)/,'Closing a modal must restore floating navigation');
assert.ok(appHtml.includes('LS.get(key,null)===expected'),'Month writes must be read-back verified');
assert.ok(appHtml.includes('return LS.get(key,null)===null'),'Month deletion must be read-back verified');
assert.match(appHtml,/window\.__mizanModalGuardInstalled=true/,'Modal guard initialization missing');
assert.match(appHtml,/api\.__mizanGuardInstalled=true/,'Modal API guard marker missing');
assert.ok(appHtml.includes("Toast.success('تسویه ماه ثبت و اطلاعات قفل شد');App.openMonth(state.year,state.mi);"),'Settlement must rerender the month through the App API');
assert.ok(!appHtml.includes("Toast.success('تسویه ماه ثبت و اطلاعات قفل شد');refresh();"),'Settlement must not call an undefined refresh function');
assert.match(appHtml,/body\.mzn-modal-open \.global-nav/,'Parent floating navigation must be hidden while a modal is open');
const dateHelpers=appHtml.match(/function isoToTehranDateTimeInput[\s\S]*?(?=function openReminderForm)/)?.[0];
assert.ok(dateHelpers,'Tehran datetime helpers are missing');
const dateTest=new Function(dateHelpers+"return {iso:tehranDateTimeInputToISO('2026-11-25T09:30'),local:isoToTehranDateTimeInput('2026-11-25T06:00:00.000Z')};")();
assert.equal(dateTest.iso,'2026-11-25T06:00:00.000Z');
assert.equal(dateTest.local,'2026-11-25T09:30');
assert.match(read('mizan-enhancements.js'),/toLocaleDateString\('fa-IR-u-ca-persian',\{timeZone:'Asia\/Tehran'\}\)/,'Document dates must use Tehran timezone');
assert.match(appHtml,/table==='personal_debt'\?'updated_at':'created_at'/,'Personal debt queries must sort by the existing updated_at column');
assert.match(appHtml,/payload\.updated_at=new Date\(\)\.toISOString\(\)/,'Personal debt updates must refresh updated_at');
assert.match(appHtml,/parentPatch\.updated_at=new Date\(\)\.toISOString\(\)/,'Debt payments must refresh updated_at');
const enhancementHtml=read('mizan-enhancements.js');
assert.ok(enhancementHtml.includes('function installSeasonalDecorations()'),'Seasonal greeting and decoration installer missing');
assert.match(enhancementHtml,/کریسمس مبارک/,'Christmas greeting missing');
assert.match(enhancementHtml,/نوروز پیروز/,'Nowruz greeting missing');
assert.match(enhancementHtml,/سبزه/,'Nowruz Haft-Seen details missing');
assert.match(enhancementHtml,/prefers-reduced-motion:reduce/,'Seasonal animations must respect reduced-motion preference');
assert.match(appHtml,/function scheduleRowsHtml\(count,total,firstDate\)/,'Custom installment schedule generator missing');
assert.match(appHtml,/fip-amount-/,'Per-installment amount input missing');
assert.match(appHtml,/fip-due-/,'Per-installment Jalali due date input missing');
assert.match(appHtml,/syncInstallmentReminder\(plan,x\)/,'Installment reminder sync missing');
assert.match(appHtml,/Reminders\.add\(payload\)/,'New installment must create an app reminder');
assert.match(appHtml,/requestInstallmentNotificationPermission/,'Installment notification permission flow missing');
assert.match(appHtml,/checkInstallmentNotifications/,'Installment notification scheduler missing');
assert.match(appHtml,/startLocalReminderNotifications/,'Global local reminder notification scheduler missing');
assert.match(appHtml,/id="fin-notify"/,'Dedicated installment notification permission control missing');
assert.match(appHtml,/financeDueDate:x\.due_date/,'Installment due date must be stored with the local reminder');
assert.match(appHtml,/جمع اقساط/,'Installment total display missing');
const scheduleHelpers=appHtml.match(/function scheduleRowsHtml\(count,total,firstDate\)[\s\S]*?(?=function requestInstallmentNotificationPermission)/)?.[0];
assert.ok(scheduleHelpers,'Installment schedule HTML helper extraction failed');
const scheduleHtml=new Function("var window={Icons:null};function addMonthsDbDate(d,n){return d+'-'+n;}function dbDateToJalali(d){return d;}function esc(v){return String(v);}" + scheduleHelpers + "return scheduleRowsHtml(3,100,'1405-09-04');")();
assert.match(scheduleHtml,/id="fip-amount-1"[^>]*value="33"/);
assert.match(scheduleHtml,/id="fip-amount-2"[^>]*value="33"/);
assert.match(scheduleHtml,/id="fip-amount-3"[^>]*value="34"/);
assert.match(scheduleHtml,/id="fip-due-3"/);
const reminderDateHelper=appHtml.match(/function reminderDateTime\(dueDate\)[\s\S]*?(?=function syncInstallmentReminder)/)?.[0];
assert.ok(reminderDateHelper,'Installment reminder Tehran date helper missing');
assert.equal(new Function(reminderDateHelper+"return reminderDateTime('2026-11-25');")(),'2026-11-25T05:30:00.000Z');

assert.match(appHtml,/oldRows\[n\]/,'Rebuilding installment count must preserve existing custom values');
assert.match(enhancementHtml,/function normalizeMarketPayload\(payload\)/,'Market payload normalizer missing');
assert.match(enhancementHtml,/USD_IRR_FREE/,'Market feed must map USD symbol');
assert.match(enhancementHtml,/EUR_IRR_FREE/,'Market feed must map EUR symbol');
assert.match(enhancementHtml,/GBP_IRR_FREE/,'Market feed must map GBP symbol');
assert.match(enhancementHtml,/GOLD_18K_IRR/,'Market feed must map 18K gold symbol');
assert.match(enhancementHtml,/COIN_EMAMI_IRR/,'Market feed must map Emami coin symbol');
assert.match(enhancementHtml,/USDT_IRR/,'Market feed must map Tether symbol');
assert.match(enhancementHtml,/raw\.githubusercontent\.com\/iran-market/,'Market must use the public JSON feed');
assert.match(enhancementHtml,/setTimeout\(refresh,0\)/,'Market initial fetch must wait until the page is attached');
assert.match(enhancementHtml,/mizan-market-cache-v2/,'Market offline cache missing');
assert.doesNotMatch(enhancementHtml,/منبع رایگان/,'Market UI must not display the phrase منبع رایگان');
const marketHelpers=enhancementHtml.match(/function normalizeMarketPayload\(payload\)[\s\S]*?(?=function renderMarket)/)?.[0];
assert.ok(marketHelpers,'Market normalization helper extraction failed');
const marketFixture={meta:{published_at:'2026-11-25T08:00:00.000Z'},data:[
  {symbol:'USD_IRR_FREE',name_fa:'دلار',currency:'IRR',price:2584650,change_pct:1,timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
  {symbol:'EUR_IRR_FREE',name_fa:'یورو',currency:'IRT',price:300000,change_pct:0.2,timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
  {symbol:'GOLD_18K_IRR',name_fa:'طلای ۱۸',currency:'IRT',price:26500000,change_pct:-0.5,timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
  {symbol:'COIN_EMAMI_IRR',name_fa:'سکه امامی',currency:'IRT',price:290000000,change_pct:0,timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'tgju'},
  {symbol:'USDT_IRR',name_fa:'تتر',currency:'IRT',price:260000,change_pct:null,timestamp_tehran:'2026-11-25T11:30:00+03:30',source:'nobitex'}
]};
const normalized=new Function(marketHelpers+'return normalizeMarketPayload('+JSON.stringify(marketFixture)+');')();
assert.equal(normalized.length,5);
assert.equal(normalized[0].id,'usd');
assert.equal(normalized[0].price,258465);
assert.equal(normalized[0].currency,'IRT');
assert.equal(normalized[2].price,26500000);
const enhancementHelpers=enhancementHtml.match(/function tehranDateTimeParts[\s\S]*?(?=function getClient)/)?.[0];
assert.ok(enhancementHelpers,'Cloud reminder timezone helpers are missing');
const enhancementDateTest=new Function(enhancementHelpers+"return {iso:tehranDateTimeToISO('2026-11-26','09:30'),parts:tehranDateTimeParts('2026-11-26T06:00:00.000Z'),weekly:shiftGregorianDate('2026-11-26','weekly'),monthly:shiftGregorianDate('2026-01-31','monthly'),yearly:shiftGregorianDate('2024-02-29','yearly')};")();
assert.equal(enhancementDateTest.iso,'2026-11-26T06:00:00.000Z');
assert.equal(enhancementDateTest.parts.hour,'09');
assert.equal(enhancementDateTest.parts.minute,'30');
assert.equal(enhancementDateTest.weekly,'2026-12-03');
assert.equal(enhancementDateTest.monthly,'2026-02-28');
assert.equal(enhancementDateTest.yearly,'2025-02-28');
assert.match(enhancementHtml,/formatTehranTime\(x\.due_at\)/,'Cloud reminder display must use Tehran time');
assert.doesNotMatch(enhancementHtml,/new Date\(iso \+ 'T' \+ time/,'Cloud reminder must not parse Tehran time in device timezone');
assert.doesNotMatch(['index.html','index-1.html','mizan-enhancements.js','sw.js'].map(read).join('\n'),/sb_secret_[A-Za-z0-9_-]+|service_role/i,'Privileged Supabase secret detected in public client code');
assert.match(appHtml,/window\.MizanNormalizeDigits=normalizeDigits/,'Persian and Arabic numeral input normalization must be available');
assert.match(appHtml,/input\[type="number"\]/,'All number inputs must be converted to text-based numeric fields');
assert.match(appHtml,/MutationObserver/,'Dynamically added numeric fields must receive localized input support');
console.log('PWA manifest, install hooks, offline auth guard, precache assets, and public-key safety checks passed.');
