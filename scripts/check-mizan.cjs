'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index-1.html','utf8');
const entryHtml=fs.readFileSync('index.html','utf8');
const ext=fs.readFileSync('mizan-enhancements.js','utf8');
const sw=fs.readFileSync('sw.js','utf8');
const manifest=JSON.parse(fs.readFileSync('manifest.webmanifest','utf8'));
const dbSecurityMigration=fs.readFileSync('supabase/migrations/20261128082344_secure_mizan_notifications_and_owner_claim.sql','utf8');
if(!dbSecurityMigration.includes('REVOKE ALL PRIVILEGES ON TABLE public.mizan_notifications FROM anon')||!dbSecurityMigration.includes('REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE public.mizan_notifications FROM authenticated')||!dbSecurityMigration.includes('GRANT SELECT (singleton_id) ON TABLE public.app_owner TO anon'))throw Error('Database notification and owner-claim security migration missing');
let inlineCount=0;
for(const [file,source] of [['index.html',entryHtml],['index-1.html',html]]){
  for(const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    const attrs=match[1],code=match[2];
    if(/\bsrc\s*=/.test(attrs))continue;
    const type=(attrs.match(/\btype\s*=\s*["']([^"']+)/i)||[])[1]||'text/javascript';
    if(!/javascript|ecmascript|module/i.test(type)||!code.trim())continue;
    new vm.Script(code,{filename:file+':inline-'+(++inlineCount)});
  }
}
new vm.Script(ext,{filename:'mizan-enhancements.js'});
new vm.Script(sw,{filename:'sw.js'});
if(!html.includes('viewport-fit=cover')||!entryHtml.includes('viewport-fit=cover'))throw Error('Missing mobile viewport');
for(const page of ['compare','behavior','weather'])if(!html.includes("case'"+page+"'")||!ext.includes(page+': render'))throw Error('Missing route '+page);
if(/function renderAssistant|function assistantReply|function forecast\(/.test(ext)||/case'assistant'|پیش‌بینی شفاف پایان ماه/.test(html))throw Error('Removed feature still referenced');
if(!ext.includes('function weatherSeason')||!ext.includes('weatherSeason(d.timezone)'))throw Error('Weather season mapping missing');
if(!ext.includes('window.MizanWeatherPrecipitation=weatherPrecipitation')||!ext.includes('precipitation_type')||!ext.includes('snowfall_sum')||!ext.includes('بارش روزهای آینده')||!ext.includes('نوع بارش:')||!ext.includes('بارش برف')||!ext.includes('بارشی پیش‌بینی نشده'))throw Error('Weather forecast must distinguish rain, snow, and no precipitation with matching icons and a multi-day outlook');
if(!ext.includes('weatherDataCache')||!ext.includes('Date.now()-cached.savedAt<10*60*1000')||!ext.includes('cacheDistance<.35')||!ext.includes('fetchWeather(last.lat,last.lon,true)'))throw Error('Weather refresh must reuse recent nearby data and keep manual refresh available');
if(!html.includes('previousAttendance>0?previousAttendance:.75')||!html.includes("key==='hours'?Math.max(1,actualWorked)")||!html.includes('attendanceRate*attendanceMultiplier*remaining.length')||!html.includes('projectedRemainingWorkDays')||!html.includes('recentWorkedCount===0?wholeRate'))throw Error('Salary forecast must project hours by attendance and average hours per attended day');
const qfn=ext.match(/function dailyQuote\(\)\{([\s\S]*?)\n  \}/);if(!qfn)throw Error('Motivation bank missing');
const starts=qfn[1].match(/var starts=\[([\s\S]*?)\];/),ends=qfn[1].match(/var ends=\[([\s\S]*?)\];/);if(!starts||!ends)throw Error('Motivation lists missing');
const count=(starts[1].match(/,/g)||[]).length+1;const endCount=(ends[1].match(/,/g)||[]).length+1;if(count*endCount<200)throw Error('Motivation bank must contain at least 200 unique combinations');
if(!ext.includes('weatherLastCoords.accuracy')||!ext.includes('navigator.geolocation.watchPosition')||!ext.includes('weatherRefreshTimer=window.setInterval')||!ext.includes('api.bigdatacloud.net/data/reverse-geocode-client'))throw Error('Live GPS weather missing');
if(!ext.includes('api.coingecko.com/api/v3/simple/price')||!ext.includes("if(bitcoin)items.push(bitcoin)"))throw Error('Bitcoin market quote missing');
if(!html.includes('mzn-home-weather-wrap')||!ext.includes('homeWeather.appendChild(weatherCard)'))throw Error('Home weather placement missing');
if(!html.includes('window.__mizanModalGuardInstalled=true')||!html.includes('api.__mizanGuardInstalled=true')||!html.includes('mzn-parent-modal-guard-style')||!html.includes('body.mzn-modal-open .global-nav'))throw Error('Modal navigation guard missing');
if(!html.includes("Toast.success('تسویه ماه ثبت و اطلاعات قفل شد');App.openMonth(state.year,state.mi);")||html.includes("Toast.success('تسویه ماه ثبت و اطلاعات قفل شد');refresh();"))throw Error('Month settlement must rerender through the App API without an undefined refresh call');
if(!entryHtml.includes('@supabase/supabase-js@2.119.2')||!html.includes('@supabase/supabase-js@2.119.2')||!sw.includes('@supabase/supabase-js@2.119.2'))throw Error('Supabase browser SDK must stay pinned to a tested version');
if(!html.includes('function predict(month,dayOfMonth,year,monthIndex,settings)')||!html.includes('پیش‌بینی حقوق این ماه')||!html.includes('projectedSalaryLow')||!html.includes('projectedSalaryHigh')||!html.includes('projectedSalary')||!html.includes('commissionSharePct')||html.includes('projectedDeductions')||html.includes('expenseSharePct')||html.includes('projectedExpenses')||!html.includes('projectedWebsiteSales')||!html.includes('projectedStoreSales'))throw Error('Salary forecast must exclude deductions and expose the before-deduction salary estimate');
if(html.includes('confidence:Math.min(95,Math.round(dayOfMonth/dim*100))'))throw Error('Old linear forecast confidence must not return');
if(!entryHtml.includes('function mergeStartupKeys(')||!entryHtml.includes('mergeStartupKeys(remoteKeys,localKeys,baseKeys,remoteRowExists)')||!entryHtml.includes('window.MizanMergeStartupKeys=mergeStartupKeys'))throw Error('Offline/cloud startup merge protection missing');
if(!entryHtml.includes('Object.keys(remoteKeys).length===0)remoteExists=false'))throw Error('Empty remote snapshots must not erase a populated local backup');
if(!entryHtml.includes('if(!result.data){var recoveryKeys=safeKeys()'))throw Error('Missing cloud row must recover from local data instead of failing sync');
if(!entryHtml.includes('mzn-theme-christmas')||!entryHtml.includes('mzn-theme-nowruz'))throw Error('Login seasonal theme missing');
if(!ext.includes('function installSeasonalDecorations()')||!ext.includes('کریسمس مبارک')||!ext.includes('نوروز پیروز')||!ext.includes('سبزه')||!ext.includes('prefers-reduced-motion:reduce')||!ext.includes('mznTreeSway')||!ext.includes('mznBloom'))throw Error('Seasonal greetings, Haft-Seen decorations or reduced-motion support missing');
if(!html.includes('settleMonth:settleMonth')||!html.includes('md-settle')||!html.includes('isMonthSettled')||!html.includes('localeCompare(String(b.item.date'))throw Error('Monthly settlement lock or date sorting missing');
if(!html.includes("makeDpf('rf-d'")||!html.includes('jalaliDateTimeInputToISO')||!html.includes('jalaliTodayString')||!html.includes('function formatJalaliReminderDateTime(value)')||html.includes('type="datetime-local" id="rf-dt"'))throw Error('Legacy reminder form must use Jalali dates');
if(!html.includes('function markFullLeave(dateStr,reason)')||!html.includes('reason:reason')||!html.includes('markFullLeave:markFullLeave'))throw Error('Automatic full-day leave registration missing');
if(!html.includes('function buildSettlementComparisonHtml')||!html.includes('mzn-settlement-report')||!html.includes('فروش حضوری')||!html.includes('فروش وب‌سایت'))throw Error('Monthly settlement comparison popup missing');
const achievementStart=html.indexOf('var Achievements=(function(){'),achievementEnd=html.indexOf('\n</script>',achievementStart),achievementCode=achievementStart>=0&&achievementEnd>achievementStart?html.slice(achievementStart,achievementEnd):'';
if(!achievementCode.includes("id:'commission_3pct'")||achievementCode.includes("id:'expense_control'")||!achievementCode.includes("id:'attendance_90'")||!achievementCode.includes("id:'sales_days_12'")||!achievementCode.includes("id:'online_share_10'")||!achievementCode.includes("id:'store_sales_growth'")||!achievementCode.includes("id:'sales_hour_productivity'")||!achievementCode.includes("id:'commission_growth'"))throw Error('Monthly goals must include the approved automatic store sales, sales-per-hour and commission growth targets');
if(!achievementCode.includes("mi:v.month-1")||!achievementCode.includes('Store.loadMonth(year,mi,u)')||!achievementCode.includes('getProgressForMonth')||!achievementCode.includes('storeSalesTarget=previousStats.storeSales>0?previousStats.storeSales*1.05:0')||!achievementCode.includes('salesPerHourTarget=previousSalesPerHour>0?previousSalesPerHour*1.05:0')||!achievementCode.includes('commissionTarget=previousStats.commission>0?previousStats.commission*1.05:0')||!achievementCode.includes('برای تعیین هدف، اطلاعات ماه قبل کافی نیست'))throw Error('Monthly goals must use actual prior-month baselines, disable unavailable comparisons, and reset by Jalali month');
if(!html.includes('اهداف این ماه')||!html.includes('موارد دریافتی و مزایا')||!html.includes('این ماه داشتی، ماه قبل نداشتی')||!html.includes('ماه قبل داشتی، این ماه نداشتی'))throw Error('Settlement popup must include monthly goals and benefit differences');
if(!html.includes('مبلغ مزایای مشترک تغییر کرده')||!html.includes('changedBenefits'))throw Error('Settlement popup must report changed amounts for benefits present in both months');
if(!html.includes('h.startTime&&h.endTime')||!html.includes('attendanceRate')||!html.includes('websiteSharePct'))throw Error('Attendance and sales goal metrics must use actual clock records and sales channels');

const forecastStart=html.indexOf('id="salary-forecast-card"'),forecastEnd=html.indexOf('frag.appendChild(ac)',forecastStart),forecastSection=forecastStart>=0&&forecastEnd>forecastStart?html.slice(forecastStart,forecastEnd):'';
const predictStart=html.indexOf('function predict(month,dayOfMonth,year,monthIndex,settings)'),predictEnd=html.indexOf('\n  return{bestDayAnalysis',predictStart),predictCode=predictStart>=0&&predictEnd>predictStart?html.slice(predictStart,predictEnd):'';
if(!predictCode||predictCode.includes('deductions')||predictCode.includes('weekday(y,mi+1,d)===6'))throw Error('Forecast must not subtract deductions or automatically exclude weekly/official holidays');
if(!ext.includes('function calendarObservances(year, month)')||!ext.includes('مناسبت ایرانی')||!ext.includes('مناسبت جهانی')||!ext.includes('مناسبت قمری · تقریبی')||!ext.includes('islamic-umalqura'))throw Error('Solar calendar must show Iranian, international and lunar observances');
if(!forecastSection.includes('forecast-metric')||!forecastSection.includes('projectedWebsiteSales')||!forecastSection.includes('projectedStoreSales')||!forecastSection.includes('projectedSalary')||!forecastSection.includes('بدون کسورات')||forecastSection.includes('کسورات پیش‌بینی‌شده'))throw Error('Salary forecast cards must show the before-deduction estimate without a deduction line');
if(!ext.includes('function notificationStage(dueDate,todayDate)')||!ext.includes("stage==='day_before'?'فردا':stage==='overdue'?'عقب‌افتاده':'امروز'")||!html.includes('function localReminderStage(dueDate,todayDate)'))throw Error('Day-before and due-date notifications missing');

if(!ext.includes('function promptMissingAttendance(today)')||!ext.includes('mzn-att-hours')||!ext.includes('mzn-att-leave')||!ext.includes('mzn-att-reason')||!ext.includes('لطفاً علت مرخصی را وارد کنید'))throw Error('Daily attendance reminder prompt missing');
if(!html.includes('brand-date{display:none!important}')||!html.includes('topbar-in{display:flex!important'))throw Error('Compact header styles missing');
for(const icon of manifest.icons||[])if(!fs.existsSync(icon.src.replace(/^\.\//,'')))throw Error('Missing manifest icon '+icon.src);
const shell=(sw.match(/const SHELL_FILES=\[([\s\S]*?)\];/)||[])[1];
if(!shell)throw Error('Missing service worker shell list');
for(const item of shell.matchAll(/["'](\.\/[^"']+)["']/g)){const file=item[1].split('?')[0].replace(/^\.\//,'');if(!fs.existsSync(file))throw Error('Missing shell asset '+file);}
for(const [file,source] of [['index.html',entryHtml],['index-1.html',html]]){
  for(const m of source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)){
    const css=m[1];if((css.match(/{/g)||[]).length!==(css.match(/}/g)||[]).length)throw Error('Unbalanced CSS braces in '+file);
  }
}
if(!html.includes('window.MizanNormalizeDigits=normalizeDigits')||!html.includes('input[type="number"]')||!html.includes('data-mizan-numeric')||!html.includes('inputmode')||!html.includes('MutationObserver'))throw Error('All dynamically rendered numeric inputs must accept Persian and Arabic numerals');
const digitHelper=html.match(/function normalizeDigits\(value\)\{[\\s\\S]*?\n  \}/);
if(!digitHelper)throw Error('Persian/Arabic digit normalization helper missing');
const normalizeDigits=new Function(digitHelper[0]+';return normalizeDigits;')();
for(const [raw,expected] of [['۱۲۳۴۵۶۷۸۹۰','1234567890'],['١٢٣٤٥٦٧٨٩٠','1234567890'],['۱٬۲۳۴٬۵۶۷٫۸۹','1234567.89'],['−۱۲٫۵','-12.5'],[' ۹۰،۰۰۰ ','90000']])if(normalizeDigits(raw)!==expected)throw Error('Digit normalization failed for '+raw+': '+normalizeDigits(raw));
console.log('Mizan static checks passed. Inline scripts:',inlineCount,'; HTML, CSS, PWA assets, weather seasons, routes and service worker checks passed.');
