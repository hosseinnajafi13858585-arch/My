(function () {
  'use strict';
  var SUPABASE_URL = 'https://jrhihuaswonlcdkhoabf.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_48l_e94YWetezy99KDGqWQ_uGj7sf9i';
  var BUCKET = 'mizan-private-documents';
  var dbClient = null;
  var marketTimer = null;
  var reminderTimer = null;
  var marketCache = null;
  var weatherWatchId = null;
  var weatherLastCoords = null;
  var weatherLastRefresh = 0;
  var weatherLastPlace = '';
  var weatherDataCache = null;
  var weatherWatchError = null;
  var weatherRefreshTimer = null;
  var weatherListeners = [];
  if (window.Icons) {
    var iconAliases = { sparkles: 'star', fileText: 'info', image: 'activity', externalLink: 'upload', bellRing: 'bell', send: 'check', trendingUp: 'activity', arrowDownLeft: 'chevR', arrowUpRight: 'chevL', chevronRight: 'chevR', chevronLeft: 'chevL', users: 'user', shield: 'lock' };
    Object.keys(iconAliases).forEach(function (name) { if (!Icons[name]) Icons[name] = Icons[iconAliases[name]] || ''; });
  }

  function h(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function money(v) {
    return Math.round(Number(v) || 0).toLocaleString('fa-IR') + ' تومان';
  }
  function num(v) { return Number(v) || 0; }
  function el(cls, html) {
    var x = document.createElement('section');
    x.className = cls || '';
    x.innerHTML = html || '';
    return x;
  }
  function head(title, subtitle, action) {
    return '<div class="mzn-head"><div><h2>' + h(title) + '</h2><p>' + h(subtitle || '') + '</p></div>' + (action || '') + '</div>';
  }
  function card(title, value, sub, icon, cls) {
    return '<div class="mzn-card ' + (cls || '') + '"><div class="mzn-card-top"><span>' + (icon || '') + '</span><small>' + h(title) + '</small></div><strong>' + value + '</strong>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>';
  }
  function button(id, label, icon, cls) {
    return '<button type="button" id="' + id + '" class="btn ' + (cls || 'btn-primary') + '">' + (icon || '') + '<span>' + h(label) + '</span></button>';
  }
  function todayJ() {
    var t = Jalali.today();
    return Jalali.fmt(t[0], t[1], t[2]);
  }
  function jToISO(s) {
    var p = Jalali.parse(s);
    if (!p) return '';
    var g = Jalali.toGregorian(p[0], p[1], p[2]);
    return String(g[0]).padStart(4, '0') + '-' + String(g[1]).padStart(2, '0') + '-' + String(g[2]).padStart(2, '0');
  }
  function isoToJ(s) {
    if (!s) return '—';
    var m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '—';
    var j = Jalali.toJalali(+m[1], +m[2], +m[3]);
    return Jalali.faDigits(Jalali.fmt(j[0], j[1], j[2]));
  }
  function jAddDays(s, amount) {
    var p = Jalali.parse(s);
    if (!p) return todayJ();
    var g = Jalali.toGregorian(p[0], p[1], p[2]);
    var d = new Date(g[0], g[1] - 1, g[2] + amount);
    var j = Jalali.toJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return Jalali.fmt(j[0], j[1], j[2]);
  }
  function tehranDateTimeParts(value) {
    var date = new Date(value);
    if (!Number.isFinite(date.getTime())) return null;
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
    var out = {};
    parts.forEach(function (part) { if (part.type !== 'literal') out[part.type] = part.value; });
    return out;
  }
  function tehranDateTimeToISO(dateISO, time) {
    var date = String(dateISO || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    var clock = String(time || '').match(/^(\d{2}):(\d{2})$/);
    if (!date || !clock) return '';
    var utc = Date.UTC(+date[1], +date[2] - 1, +date[3], +clock[1], +clock[2]) - 210 * 60000;
    return new Date(utc).toISOString();
  }
  function formatJalaliReminderDateTime(value) { var date=new Date(value); return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date) : '—'; }
  function formatTehranTime(value) {
    var date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date) : '—';
  }
  function shiftGregorianDate(dateISO, rule) {
    var match = String(dateISO || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return '';
    var year = +match[1], month = +match[2], day = +match[3], date;
    if (rule === 'daily' || rule === 'weekly') {
      date = new Date(Date.UTC(year, month - 1, day));
      date.setUTCDate(date.getUTCDate() + (rule === 'daily' ? 1 : 7));
    } else if (rule === 'monthly') {
      var targetMonth = new Date(Date.UTC(year, month, 1));
      var lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth() + 1, 0)).getUTCDate();
      date = new Date(Date.UTC(targetMonth.getUTCFullYear(), targetMonth.getUTCMonth(), Math.min(day, lastDay)));
    } else if (rule === 'yearly') {
      var targetYear = year + 1;
      var yearLastDay = new Date(Date.UTC(targetYear, month, 0)).getUTCDate();
      date = new Date(Date.UTC(targetYear, month - 1, Math.min(day, yearLastDay)));
    } else return '';
    return date.toISOString().slice(0, 10);
  }
  function getClient() {
    if (!dbClient) {
      if (!window.supabase || !window.supabase.createClient) throw new Error('کتابخانه اتصال دیتابیس بارگذاری نشده است.');
      dbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, experimental: { passkey: true } }
      });
    }
    return dbClient;
  }
  async function session() {
    var c = getClient();
    var r = await c.auth.getSession();
    if (r.error) throw r.error;
    return { client: c, user: r.data && r.data.session ? r.data.session.user : null };
  }
  function notify(msg) {
    if (window.Toast && Toast.success) Toast.success(msg);
    else if (window.alert) alert(msg);
  }
  function errorMsg(err) {
    return h(err && err.message ? err.message : 'خطای نامشخص');
  }
  function greeting() {
    var hr = Number(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Tehran',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
    var choices=hr<11?['صبح بخیر','صبح قشنگت بخیر','روزت پر از اتفاق‌های خوب']:hr<16?['ظهر بخیر','امیدوارم روزت عالی پیش بره','وقتشه یه نفس تازه کنی']:hr<20?['عصر بخیر','خسته نباشی، عصر خوبی داشته باشی','امیدوارم روزت به خوبی پیش رفته باشه']:['شب بخیر','شبت آروم و پربرکت','وقتشه با خیال راحت روزت رو مرور کنی'];return choices[Math.floor(Math.random()*choices.length)];
  }
  function payrollData() {
    var t = Jalali.today();
    var month = Store.loadMonth(t[0], t[1] - 1);
    var cfg = Store.loadSettings();
    return { today: t, month: month, cfg: cfg, stats: Payroll.compute(month, cfg) };
  }
  function weeklyData() {
    var out = [];
    var today = todayJ();
    for (var i = 6; i >= 0; i--) {
      var ds = jAddDays(today, -i);
      var p = Jalali.parse(ds);
      var m = Store.loadMonth(p[0], p[1] - 1);
      var ev = Payroll.dayEvents(m, ds);
      out.push({ date: ds, label: Jalali.faDigits(ds.slice(8)), sales: num(ev.websiteSales) + num(ev.storeSales), expenses: num(ev.expenses) });
    }
    return out;
  }
  function promptMissingAttendance(today){
    if(!window.App||!window.Modal||window.__mznAttendancePromptOpen)return;
    var date=Jalali.fmt(today[0],today[1],today[2]);
    if(window.__mznAttendancePromptedDate===date||Jalali.weekday(today[0],today[1],today[2])===6)return;
    var month=Store.loadMonth(today[0],today[1]-1),events=Payroll.dayEvents(month,date);
    if(events.hours>0||events.fullLeave||events.hourlyLeave||events.storeClosed)return;
    window.__mznAttendancePromptedDate=date;window.__mznAttendancePromptOpen=true;
    Modal.open({
      title:'ثبت کارکرد امروز',
      body:'<div style="text-align:center;padding:8px 4px;line-height:1.9"><div style="font-size:30px;margin-bottom:8px">⏰</div><b>برای امروز هنوز ساعت ورود و خروج ثبت نشده.</b><p style="color:var(--txs);font-size:12px;margin-top:6px">اگر امروز سر کار هستی، ساعت‌ها را ثبت کن؛ اگر مغازه نیستی، مرخصی کامل ثبت می‌شود.</p></div>',
      footer:'<button type="button" class="btn btn-ghost" id="mzn-att-leave">امروز مغازه نیستم</button><button type="button" class="btn btn-primary" id="mzn-att-hours">ثبت ورود و خروج</button>',
      onMount:function(){
        var leave=document.getElementById('mzn-att-leave'),hours=document.getElementById('mzn-att-hours');
        if(leave)leave.onclick=function(){
          window.__mznAttendancePromptOpen=false;Modal.close();
          Modal.open({
            title:'علت مرخصی امروز',
            body:'<div style="padding:8px 2px;line-height:1.9"><p style="margin:0 0 8px;color:var(--txs)">لطفاً علت اینکه امروز مغازه نیستی را بنویس تا همراه مرخصی کامل ثبت شود.</p><div class="field field-full"><label for="mzn-att-reason">علت مرخصی</label><textarea id="mzn-att-reason" rows="3" maxlength="240" placeholder="مثلاً کار شخصی، بیماری، امور ضروری..."></textarea></div></div>',
            footer:'<button type="button" class="btn btn-ghost" id="mzn-att-reason-cancel">انصراف</button><button type="button" class="btn btn-primary" id="mzn-att-reason-save">ثبت مرخصی</button>',
            onMount:function(){
              var cancel=document.getElementById('mzn-att-reason-cancel'),save=document.getElementById('mzn-att-reason-save'),field=document.getElementById('mzn-att-reason');
              if(cancel)cancel.onclick=function(){Modal.close();};
              if(save)save.onclick=function(){var reason=String(field&&field.value||'').trim();if(!reason){Toast.error('لطفاً علت مرخصی را وارد کنید');if(field)field.focus();return;}if(App.markFullLeave(date,reason))Modal.close();};
              if(field)field.focus();
            }
          });
        };
        if(hours)hours.onclick=function(){window.__mznAttendancePromptOpen=false;Modal.close();App.openHourForm(date);};
      }
    });
  }

  function renderDashboard() {
    var d = payrollData();
    var t = d.today;
    var week = weeklyData();
    var max = Math.max(1, ...week.map(function (x) { return Math.max(x.sales, x.expenses); }));
    var quote = dailyQuote();
    var rems = Reminders.load().filter(function (r) { return !r.completed; }).sort(function (a, b) { return new Date(a.dateTime || 0) - new Date(b.dateTime || 0); }).slice(0, 3);
    var forecast = Analytics.predict(d.month, t[2], t[0], t[1] - 1, d.cfg);
    var unpaidPayroll = [];
    try {
      unpaidPayroll = (Records.getAll() || []).filter(function (r) {
        var beforeCurrent = Number(r.year) < Number(t[0]) || (Number(r.year) === Number(t[0]) && Number(r.mi) < Number(t[1]) - 1);
        var data = r.data || {};
        var settled = !!(data._settlement && data._settlement.locked);
        var hasEntries = ['hours', 'websiteSales', 'storeSales', 'expenses', 'deductions', 'leaves', 'benefits', 'sales'].some(function (key) { return Array.isArray(data[key]) && data[key].length > 0; });
        return beforeCurrent && !settled && hasEntries;
      });
    } catch (e) { console.warn('Unsettled payroll summary could not be read', e); }
    var unpaidPayrollTotal = unpaidPayroll.reduce(function (sum, r) { return sum + num(r.stats && r.stats.netSalary); }, 0);
    var unpaidPayrollHtml = '<section class="mzn-panel mzn-unpaid-payroll" id="mzn-unpaid-payroll" aria-label="حقوق ماه‌های تسویه‌نشده">' +
      '<div class="mzn-panel-head"><div><h3>حقوق ماه‌های تسویه‌نشده</h3><p>مبلغ نهایی و خالص ماه‌های گذشته که هنوز تسویه نشده‌اند</p></div><span class="mzn-unpaid-count">' + unpaidPayroll.length.toLocaleString('fa-IR') + ' ماه</span></div>' +
      (unpaidPayroll.length ?
        '<div class="mzn-unpaid-summary"><div><small>مجموع حقوق خالص باقی‌مانده</small><strong>' + money(unpaidPayrollTotal) + '</strong></div><span>' + Icons.wallet + '</span></div>' +
        '<div class="mzn-unpaid-list">' + unpaidPayroll.map(function (r) {
          var monthLabel = (Jalali.MONTHS[r.mi] && Jalali.MONTHS[r.mi].fa || r.monthName || 'ماه') + ' ' + Jalali.faDigits(r.year);
          return '<button type="button" class="mzn-unpaid-row" data-unpaid-year="' + Number(r.year) + '" data-unpaid-month="' + Number(r.mi) + '" aria-label="مشاهده جزئیات حقوق ' + h(monthLabel) + '">' +
            '<span class="mzn-unpaid-icon">' + Icons.calendar + '</span><span class="mzn-unpaid-copy"><b>' + h(monthLabel) + '</b><small>حقوق نهایی خالص</small></span>' +
            '<strong>' + money(r.stats && r.stats.netSalary) + '</strong><span class="mzn-unpaid-arrow">' + Icons.chevronLeft + '</span></button>';
        }).join('') + '</div>' +
        '<p class="mzn-unpaid-note">برای دیدن ریز محاسبات و جزئیات هر ماه، روی همان ماه بزن.</p>' :
        '<div class="mzn-unpaid-empty">' + Icons.check + '<div><b>ماه تسویه‌نشده‌ای در سوابق ثبت‌شده وجود ندارد.</b><small>اگر ماهی باقی مانده باشد، مبلغ خالص نهایی آن اینجا نمایش داده می‌شود.</small></div></div>') +
      '</section>';
    function sharePct(v) { return num(v).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + '٪'; }
    var forecastHtml = '<div class="mzn-panel" id="mzn-salary-forecast" style="border:1px solid var(--mzn-border,var(--bd,rgba(0,0,0,.1)));background:var(--mzn-surface,var(--surf,rgba(255,255,255,.8)))">' +
      '<div class="mzn-panel-head"><div><h3>پیش‌بینی حقوق این ماه</h3><p>برآورد تا پایان ماه بر اساس ثبت‌ها؛ بدون کسر کسورات و با امکان کار در روزهای تعطیل</p></div><span class="mzn-pill">تخمینی</span></div>' +
      '<div style="display:flex;flex-direction:column;gap:4px;padding:13px 15px;border-radius:14px;background:var(--mzn-soft,var(--pris,rgba(35,107,77,.09)));margin-bottom:12px"><small style="font-size:11px;color:var(--mzn-muted,var(--txs,#64748b))">حقوق پیش‌بینی‌شده بدون کسورات</small><strong style="font-size:clamp(20px,4vw,27px);font-weight:900;color:var(--mzn-primary,var(--pri,#236b4d))">' + money(forecast.projectedSalary) + '</strong><span style="font-size:11px;color:var(--mzn-muted,var(--txs,#64748b))">بازه تخمینی: ' + money(forecast.projectedSalaryLow) + ' تا ' + money(forecast.projectedSalaryHigh) + '</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px">' +
      '<div><small>حقوق پایه</small><b style="display:block">' + money(forecast.fixedSalary) + '</b></div>' +
      '<div><small>فروش پیش‌بینی‌شده وب‌سایت</small><b style="display:block">' + money(forecast.projectedWebsiteSales) + '</b></div>' +
      '<div><small>فروش پیش‌بینی‌شده حضوری</small><b style="display:block">' + money(forecast.projectedStoreSales) + '</b></div>' +
      '<div><small>پورسانت پیش‌بینی‌شده</small><b style="display:block">' + money(forecast.projectedCommission) + '</b><small>نرخ از فروش: ' + sharePct(forecast.commissionPct) + ' · سهم از حقوق پیش‌بینی‌شده: ' + sharePct(forecast.commissionSharePct) + '</small></div>' +
      
      '<div><small>ساعت کار پیش‌بینی‌شده</small><b style="display:block">' + num(forecast.projectedHours).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' ساعت</b><small>حقوق ساعتی: ' + money(forecast.projectedHourlySalary) + '</small></div>' +
      '' +
      '<div><small>روزهای تقویمی باقی‌مانده</small><b style="display:block">' + num(forecast.remainingWorkDays).toLocaleString('fa-IR') + ' روز</b></div>' + '<div><small>روزهای کاری برآوردی تا پایان ماه</small><b style="display:block">' + num(forecast.projectedWorkDays).toLocaleString('fa-IR',{maximumFractionDigits:1}) + ' روز</b><small>حضور برآوردی: ' + Math.round(num(forecast.attendanceRate)*100).toLocaleString('fa-IR') + '٪</small></div></div>' +
      '<p style="margin-top:11px;font-size:10px;line-height:1.8;color:var(--mzn-muted,var(--txs,#64748b))">فروش و مزایا بر اساس روزهای تقویمی و روند ۷ روز اخیر برآورد می‌شوند؛ ساعت کار بر پایه میانگین ساعت روزهای حضور و نرخ حضور تخمینی (با استفاده از کارکرد ماه جاری و سابقه ماه قبل) محاسبه شده است. روزهای تعطیل از تقویم حذف نشده‌اند. ' + (forecast.recentTrendUsed ? 'روند اخیر نیز لحاظ شده.' : 'برای تحلیل روند اخیر داده کافی وجود ندارد.') + ' مبلغ نهایی ممکن است با ثبت‌های بعدی تغییر کند.</p></div>';
    var root = el('mzn-page mzn-dashboard',
      '<div class="mzn-welcome"><div><span class="mzn-eyebrow">MIZAN · PERSONAL FINANCE</span><h2>' + greeting() + '، ' + h((Auth.getUser() && (Auth.getUser().name || Auth.getUser().username)) || 'خوش آمدی') + '</h2><p>امروز ' + h(Jalali.faDigits(Jalali.fmt(t[0], t[1], t[2]))) + ' است؛ وضعیت مالی‌ات را یک‌جا ببین.</p><p class="mzn-daily-quote">' + h(quote) + '</p></div><div class="mzn-date-chip">' + h(Jalali.MONTHS[t[1] - 1].fa + ' ' + Jalali.faDigits(t[0])) + '</div></div>' +
      '<div class="mzn-hero-balance"><div class="mzn-hero-label">حقوق خالص این ماه</div><div class="mzn-hero-value">' + money(d.stats.netSalary) + '</div><div class="mzn-hero-foot"><span>حقوق ناخالص: ' + money(d.stats.grossSalary) + '</span><span>پورسانت: ' + money(d.stats.commission) + '</span></div><div class="mzn-orb mzn-orb-a"></div><div class="mzn-orb mzn-orb-b"></div></div>' +
      unpaidPayrollHtml +
      '<div class="mzn-grid">' +
      card('فروش این ماه', money(d.stats.totalSales), 'وب‌سایت و فروشگاه', Icons.bag, 'mzn-green') +
      card('هزینه‌های ثبت‌شده', money(d.stats.totalExpenses), 'هزینه‌های ماه جاری', Icons.receipt, 'mzn-olive') +
      card('ساعت کار', num(d.stats.totalHours).toLocaleString('fa-IR') + ' ساعت', 'روزهای کاری: ' + num(d.stats.workDays).toLocaleString('fa-IR'), Icons.clock, 'mzn-sage') +
      card('پورسانت', money(d.stats.commission), Number(d.stats.commissionPct || 0).toLocaleString('fa-IR') + '٪', Icons.percent, 'mzn-gold') +
      '</div>' +
      '<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>این هفته چه خبر؟</h3><p>مجموع ثبت‌های هفت روز اخیر</p></div><span class="mzn-pill">۷ روز</span></div><div class="mzn-week-bars">' +
      week.map(function (x) {
        var sh = Math.max(4, Math.round(x.sales / max * 100));
        var eh = Math.max(4, Math.round(x.expenses / max * 100));
        return '<div class="mzn-week-col" data-week-date="' + x.date + '"><div class="mzn-bars"><i style="height:' + sh + '%" title="فروش"></i><b style="height:' + eh + '%" title="هزینه"></b></div><small>' + x.label + '</small></div>';
      }).join('') +
      '</div><div class="mzn-week-legend"><span><i class="mzn-dot-sale"></i>فروش</span><span><i class="mzn-dot-exp"></i>هزینه</span><strong>فروش: ' + money(week.reduce(function (a, x) { return a + x.sales; }, 0)) + '</strong></div></div>' +
      '<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>یادآوری‌های نزدیک</h3><p>مواردی که نباید فراموش شوند</p></div><button class="mzn-text-btn" id="mzn-go-reminders">همه یادآورها</button></div>' +
      (rems.length ? rems.map(function (r) { return '<div class="mzn-list-row"><span class="mzn-list-icon">' + Icons.bell + '</span><div><b>' + h(r.title) + '</b><small>' + h(r.dateTime ? formatJalaliReminderDateTime(r.dateTime) : 'بدون زمان') + '</small></div></div>'; }).join('') : '<p class="mzn-muted">یادآوری فعالی نداری.</p>') +
      '</div><div class="mzn-actions">' +
      button('mzn-go-calendar', 'تقویم مالی', Icons.calendar, 'btn btn-primary') +
      button('mzn-go-market', 'قیمت بازار', Icons.activity, 'btn btn-ghost') +
      '</div><div id="mzn-fin-overview" class="mzn-panel mzn-fin-overview"><div class="mzn-muted">در حال دریافت خلاصه تعهدات مالی...</div></div><div class="mzn-panel mzn-home-weather-wrap"><div class="mzn-panel-head"><div><h3>آب‌وهوای منطقه من</h3><p>شرایط زنده محل فعلی و پیش‌بینی ساعتی</p></div><span class="mzn-pill">LIVE</span></div><div id="mzn-home-weather"></div></div>' + forecastHtml
    );
    root.querySelectorAll('[data-unpaid-month]').forEach(function (row) { row.onclick = function () { App.openMonth(Number(row.dataset.unpaidYear), Number(row.dataset.unpaidMonth)); }; });
    root.querySelector('#mzn-go-reminders').onclick = function () { App.navigate('reminders-db'); };
    root.querySelector('#mzn-go-calendar').onclick = function () { App.navigate('calendar'); };
    root.querySelector('#mzn-go-market').onclick = function () { App.navigate('market'); };
    root.querySelectorAll('[data-week-date]').forEach(function (bar) { bar.addEventListener('click', function () { App.openDayDetail(bar.dataset.weekDate); }); });
    loadFinanceOverview(root);
    var homeWeather=root.querySelector('#mzn-home-weather');if(homeWeather){var weatherPage=renderWeather(),weatherCard=weatherPage.querySelector('#mzn-weather-card');if(weatherCard)homeWeather.appendChild(weatherCard);}
    window.setTimeout(function(){promptMissingAttendance(t);},350);
    return root;
  }
  function dailyQuote(){
    var starts=['هر قدم کوچک در مسیر نظم مالی','ثبت دقیق درآمد و هزینه','صبوری در تصمیم‌های مالی','برنامه‌ریزی واقع‌بینانه','شناخت عادت‌های خرج‌کردن','پس‌انداز منظم حتی با مبلغ کم','توجه به جزئیات روزمره','پایبندی به هدف‌های روشن','یادگیری از اشتباه‌های گذشته','مقایسه خودت با دیروزت','کنترل خریدهای هیجانی','شفافیت در حساب‌وکتاب','تقسیم درست درآمد','ثبت به‌موقع هر پرداخت','نگاه بلندمدت به پول','پیشرفت آرام و پیوسته','انتخاب آگاهانه پیش از خرید','مرور منظم عملکرد ماهانه','حفظ تعادل میان کار و زندگی','اعتماد به توانایی یادگیری','شروع دوباره پس از یک روز سخت','تبدیل هدف‌های بزرگ به کارهای کوچک'];
    var ends=['می‌تواند آینده‌ای آرام‌تر برایت بسازد.','به تو کمک می‌کند انتخاب بعدی را آگاهانه‌تر انجام بدهی.','ارزشمندتر از یک تصمیم بزرگ و عجولانه است.','وقتی تکرار شود، به عادتی قدرتمند تبدیل می‌شود.','نشانه احترام به زمان و زحمتی است که می‌کشی.','راه را روشن‌تر می‌کند، حتی اگر مقصد هنوز دور باشد.','به جای نگرانی، فرصتی برای بهتر عمل کردن می‌دهد.','به تو یادآوری می‌کند که کنترل از آگاهی شروع می‌شود.','می‌تواند فاصله میان خواسته و واقعیت را کمتر کند.','به مرور نتیجه‌ای می‌سازد که امروز شاید دیده نشود.','قرار نیست کامل باشد؛ کافی است آگاهانه و پیوسته باشد.','به تو قدرت می‌دهد برای اولویت‌های مهم‌تر جا باز کنی.','وقتی با آرامش همراه شود، تصمیم‌های بهتری می‌سازد.','بهتر از حدس زدن است و پایه اعتماد به خودت می‌شود.','تو را یک قدم به استقلال و آسودگی بیشتر نزدیک می‌کند.','یادآور این است که مسیر موفقیت با استمرار ساخته می‌شود.','می‌تواند از یک انتخاب کوچک، تغییری ماندگار بسازد.','کمک می‌کند انرژی‌ات را روی چیزهایی بگذاری که اهمیت دارند.','به تو اجازه می‌دهد اشتباه را به تجربه‌ای مفید تبدیل کنی.','ثابت می‌کند که پیشرفت، بیشتر از سرعت به استمرار نیاز دارد.'];
    var all=[];starts.forEach(function(s){ends.forEach(function(t){all.push(s+' '+t);});});
    var key='mizan-motivation-bag-v2',bag=[];try{bag=JSON.parse(localStorage.getItem(key)||'[]');}catch(err){}
    if(!Array.isArray(bag)||!bag.length||bag.some(function(x){return !Number.isInteger(x)||x<0||x>=all.length;})){bag=Array.from({length:all.length},function(_,i){return i;});for(var i=bag.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),tmp=bag[i];bag[i]=bag[j];bag[j]=tmp;}}
    var index=bag.pop();try{localStorage.setItem(key,JSON.stringify(bag));localStorage.setItem('mizan-motivation-last-v2',all[index]);}catch(err){}return all[index];
  }
  async function loadFinanceOverview(root) {
    var box = root.querySelector('#mzn-fin-overview');
    if (!box) return;
    try {
      var s = await session();
      if (!s.user) { box.innerHTML = '<h3>خلاصه تعهدات مالی</h3><p class="mzn-muted">برای مشاهده مطالبات و بدهی‌ها وارد حساب مالی شو.</p>'; return; }
      var names = ['receivables', 'personal_debt', 'installments'];
      var results = await Promise.all(names.map(function (n) { return s.client.from(n).select('amount,paid_amount,due_date'); }));
      results.forEach(function (r) { if (r.error) throw r.error; });
      function balance(rows) { return (rows || []).reduce(function (a, x) { return a + Math.max(0, num(x.amount) - num(x.paid_amount)); }, 0); }
      var rec = balance(results[0].data), debt = balance(results[1].data), inst = balance(results[2].data);
      box.innerHTML = '<div class="mzn-panel-head"><div><h3>خلاصه تعهدات مالی</h3><p>از دیتابیس امور مالی میزان</p></div>' + Icons.wallet + '</div><div class="mzn-grid mzn-grid-three">' +
        card('مطالبات باقی‌مانده', money(rec), 'قابل دریافت', Icons.arrowDownLeft, '') +
        card('بدهی باقی‌مانده', money(debt), 'قابل پرداخت', Icons.arrowUpRight, '') +
        card('اقساط باقی‌مانده', money(inst), 'سررسید اقساط', Icons.calendar, '') +
        '</div>';
    } catch (e) {
      box.innerHTML = '<h3>خلاصه تعهدات مالی</h3><p class="mzn-muted">دریافت اطلاعات ممکن نشد: ' + errorMsg(e) + '</p>';
    }
  }

  function marketTime(v) {
    if (!v) return 'زمان منبع اعلام نشده';
    var x = String(v);
    if (!/[zZ]|[+-]\d\d:\d\d$/.test(x)) x += 'Z';
    var d = new Date(x);
    if (isNaN(d.getTime())) return 'زمان نامعتبر';
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' }).format(d);
  }
  async function saveMarketHistory(items, user, c) {
    if (!user || !c) return;
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if(item.id==='bitcoin')continue;
      try {
        var last = await c.from('mizan_market_snapshots').select('captured_at').eq('user_id', user.id).eq('symbol', item.id).order('captured_at', { ascending: false }).limit(1).maybeSingle();
        if (last.error) continue;
        var lastAt = last.data && last.data.captured_at ? new Date(last.data.captured_at).getTime() : 0;
        if (Date.now() - lastAt < 25 * 60 * 1000) continue;
        var inserted = await c.from('mizan_market_snapshots').insert({
          user_id: user.id, symbol: item.id, price_toman: item.price,
          change_pct: item.change_pct == null ? null : item.change_pct,
          source: item.source || 'Iran Market Data',
          source_updated_at: item.updated_utc ? (/[zZ]|[+-]\\d\\d:\\d\\d$/.test(item.updated_utc) ? item.updated_utc : item.updated_utc + 'Z') : null
        });
        if (inserted.error) console.warn('market history save failed', inserted.error);
      } catch (e) { console.warn('market history save failed', e); }
    }
  }
  function normalizeMarketPayload(payload) {
    if (!payload || !payload.data) throw new Error('ساختار اطلاعات بازار معتبر نیست.');
    var definitions = [
      ['USD_IRR_FREE','usd','دلار آمریکا'],['CAD_IRR_FREE','cad','دلار کانادا'],['EUR_IRR_FREE','eur','یورو'],['GBP_IRR_FREE','gbp','پوند انگلیس'],
      ['GOLD_18K_IRR','gold-18k','طلای ۱۸ عیار · هر گرم'],['COIN_EMAMI_IRR','coin-emami','سکه امامی'],['USDT_IRR','usdt','تتر']
    ];
    var rows=Array.isArray(payload.data)?payload.data:[];
    if(!rows.length&&payload.data&&payload.data.categories){rows=Object.keys(payload.data.categories).reduce(function(all,key){return all.concat(Array.isArray(payload.data.categories[key])?payload.data.categories[key]:[]);},[]);}
    var published=(payload.meta&&payload.meta.published_at)||(payload.data&&payload.data.generated_at)||null;
    var out = [];
    definitions.forEach(function (def) {
      var raw = rows.find(function (x) { return x && x.symbol === def[0]; });
      if (!raw || raw.price == null || !Number.isFinite(Number(raw.price)) || Number(raw.price) <= 0) return;
      var currency=String(raw.currency || payload.meta && payload.meta.currency || '').toUpperCase();
      var price=Number(raw.price);
      if(currency==='IRR')price=price/10;
      else if(currency!=='IRT'&&currency!=='TOMAN'&&currency!=='')return;
      var stamp=raw.timestamp_tehran||raw.timestamp||raw.checked_at||published||null;
      var stampMs=stamp?new Date(stamp).getTime():0;
      out.push({
        id:def[1],symbol:raw.symbol,name:raw.name_fa||def[2],price:price,currency:'IRT',
        change_pct:raw.change_pct==null?null:Number(raw.change_pct),
        updated_utc:raw.timestamp||raw.checked_at||null,updated_display:stamp,
        stale:!!raw.stale||!!(payload.meta&&payload.meta.stale)||!stampMs||Date.now()-stampMs>45*60*1000,
        source:raw.source||'Iran Market Data'
      });
    });
    if(!out.length)throw new Error('هیچ‌کدام از نمادهای اصلی بازار در پاسخ موجود نیست.');
    return out;
  }
  async function fetchBitcoin(items){
    try{var response=await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true',{cache:'no-store'});if(!response.ok)throw new Error('CoinGecko HTTP '+response.status);var payload=await response.json(),btc=payload&&payload.bitcoin;if(!btc||!Number.isFinite(Number(btc.usd))||Number(btc.usd)<=0)throw new Error('قیمت بیت‌کوین معتبر نیست');var dollar=(items||[]).find(function(x){return x.id==='usd';}),rate=dollar&&Number(dollar.price)>0?Number(dollar.price):null;return{id:'bitcoin',symbol:'BTC',name:'بیت‌کوین · BTC',price:rate?Number(btc.usd)*rate:Number(btc.usd),currency:rate?'IRT':'USD',usd:Number(btc.usd),change_pct:Number.isFinite(Number(btc.usd_24h_change))?Number(btc.usd_24h_change):null,updated_utc:btc.last_updated_at?new Date(Number(btc.last_updated_at)*1000).toISOString():null,updated_display:btc.last_updated_at?new Date(Number(btc.last_updated_at)*1000).toISOString():null,stale:!btc.last_updated_at||Date.now()-Number(btc.last_updated_at)*1000>10*60*1000,source:'CoinGecko'};}catch(err){console.warn('Mizan Bitcoin price unavailable',err);return null;}
  }
  function renderMarket() {
    if (marketTimer) clearInterval(marketTimer);
    var root = el('mzn-page mzn-market',
      head('بازار و قیمت‌ها', 'نرخ‌های بازار آزاد ایران · نمایش قیمت‌ها به تومان') +
      '<div class="mzn-market-status" id="mzn-market-status">در حال دریافت آخرین قیمت‌ها...</div>' +
      '<div class="mzn-market-grid" id="mzn-market-grid"><div class="mzn-panel">در حال بارگذاری...</div></div>' +
      '<div class="mzn-panel mzn-market-note"><b>زمان و اعتبار داده‌ها</b><p>قیمت‌ها بر اساس آخرین زمان ثبت‌شده از بازار نمایش داده می‌شوند. انتشار داده‌ها ممکن است با تأخیر انجام شود؛ زمان آخرین دریافت هر قیمت و هشدار کهنگی کنار آن آمده است.</p><p>داده‌ها از مجموعهٔ عمومی <a href="https://github.com/iran-market/iran-market.github.io" target="_blank" rel="noopener">Iran Market Data</a> دریافت می‌شوند. ارزیابی زیر هر قیمت فقط بر پایهٔ تغییر روزانه است و توصیهٔ سرمایه‌گذاری نیست؛ پیش از خرید یا فروش، روند چندروزه و شرایط خودت را هم بررسی کن.</p></div>' +
      button('mzn-market-refresh', 'به‌روزرسانی', Icons.refresh, 'btn btn-ghost')
    );
    var labels = {
      usd:'دلار آمریکا', cad:'دلار کانادا', eur:'یورو', gbp:'پوند انگلیس',
      'gold-18k':'طلای ۱۸ عیار · هر گرم', 'coin-emami':'سکه امامی',
      usdt:'تتر', bitcoin:'بیت‌کوین · BTC'
    };
    function renderItems(items,fromCache,publishedAt){
      var grid=root.querySelector('#mzn-market-grid'),status=root.querySelector('#mzn-market-status');
      if(!grid||!status)return;
      grid.innerHTML=items.map(function(x){
        var pct=x.change_pct==null?'تغییر روزانه ثبت نشده':((x.change_pct>0?'+':'')+Number(x.change_pct).toLocaleString('fa-IR',{maximumFractionDigits:2})+'٪');
        var trend=x.change_pct>0?'up':x.change_pct<0?'down':'flat';
        var advice=x.stale||x.change_pct==null?{text:'داده کافی یا تازه برای ارزیابی وجود ندارد؛ فعلاً تصمیم نگیر.',cls:'stale'}:x.change_pct<=-1.5?{text:'افت روزانه؛ فقط بررسی خرید پله‌ای پس از بررسی روند بلندمدت.',cls:'buy'}:x.change_pct>=1.5?{text:'رشد روزانه؛ اگر از قبل داری، بررسی فروش بخشی و ذخیره سود.',cls:'sell'}:{text:'تغییر محدود؛ فعلاً صبر و نگهداری، بدون سیگنال قوی.',cls:'wait'};
        var priceText=x.id==='bitcoin'?(x.currency==='IRT'?money(x.price):'$'+Number(x.price).toLocaleString('en-US',{maximumFractionDigits:2})):money(x.price);
        var btcSub=x.id==='bitcoin'?'<small>قیمت جهانی: $'+Number(x.usd||0).toLocaleString('en-US',{maximumFractionDigits:2})+(x.currency==='IRT'?' · تبدیل تقریبی با نرخ دلار بازار':' · تبدیل تومانی در دسترس نیست')+'</small>':'';
        return '<article class="mzn-market-card mzn-bitcoin-card"><div class="mzn-market-card-head"><span>'+(x.id==='bitcoin'?'₿ ':'')+h(labels[x.id]||x.name||x.id)+'</span><span class="mzn-trend '+trend+'">'+pct+'</span></div><strong>'+priceText+'</strong>'+btcSub+'<small>آخرین به‌روزرسانی: '+h(marketTime(x.updated_display||x.updated_utc||publishedAt))+'</small><em class="mzn-market-advice '+advice.cls+'">'+advice.text+'</em>'+(fromCache||x.stale?'<em class="mzn-stale">دادهٔ ذخیره‌شده یا قدیمی است.</em>':'')+'</article>';
      }).join('');
      var time=marketTime(publishedAt||items[0].updated_utc);
      status.innerHTML=(fromCache?'<span class="mzn-error-dot"></span>':'<span class="mzn-live-dot"></span>')+(fromCache?'نمایش آخرین دادهٔ ذخیره‌شده':'داده‌ها با موفقیت دریافت شدند')+' · زمان انتشار: '+h(time);
    }
    async function refresh(){
      var status=root.querySelector('#mzn-market-status'),grid=root.querySelector('#mzn-market-grid');
      if(!status||!grid||!root.isConnected)return;
      status.textContent='در حال دریافت قیمت‌ها...';
      var urls=[
        'https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/latest-toman.json',
        'https://raw.githubusercontent.com/iran-market/iran-market.github.io/main/data/popular.json',
        'https://cdn.jsdelivr.net/gh/iran-market/iran-market.github.io@main/data/latest-toman.json'
      ],lastError=null;
      for(var n=0;n<urls.length;n++){
        try{
          var response=await fetch(urls[n],{cache:'no-store'});
          if(!response.ok)throw new Error('پاسخ سرویس بازار: '+response.status);
          var payload=await response.json(),items=normalizeMarketPayload(payload),bitcoin=await fetchBitcoin(items);
          if(bitcoin)items.push(bitcoin);
          marketCache=items;
          try{localStorage.setItem('mizan-market-cache-v2',JSON.stringify({items:items,publishedAt:payload.meta&&payload.meta.published_at,savedAt:new Date().toISOString()}));}catch(e){}
          renderItems(items,false,(payload.meta&&payload.meta.published_at)||(payload.data&&payload.data.generated_at));
          try{var s=await session();if(s.user)await saveMarketHistory(items,s.user,s.client);}catch(e){console.warn('market history save failed',e);}
          return;
        }catch(e){lastError=e;}
      }
      if(!marketCache){
        try{var cached=JSON.parse(localStorage.getItem('mizan-market-cache-v2')||'null');if(cached&&Array.isArray(cached.items)&&cached.items.length)marketCache=cached.items;}catch(e){}
      }
      if(marketCache&&marketCache.length)renderItems(marketCache,true,null);
      else{status.innerHTML='<span class="mzn-error-dot"></span> دریافت قیمت‌ها ممکن نشد: '+errorMsg(lastError);grid.innerHTML='<div class="mzn-panel">در حال حاضر دادهٔ معتبر بازار در دسترس نیست. اتصال اینترنت را بررسی و دوباره تلاش کن.</div>';}
    }
    root.querySelector('#mzn-market-refresh').onclick=refresh;
    setTimeout(refresh,0);
    marketTimer=setInterval(function(){if(!root.isConnected){clearInterval(marketTimer);marketTimer=null;return;}refresh();},30*60*1000);
    return root;
  }

  function renderDocuments() {
    var root = el('mzn-page mzn-documents',
      head('مدیریت مدارک', 'رسیدها، فاکتورها و اسناد مالی در فضای خصوصی') +
      '<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>افزودن مدرک جدید</h3><p>حداکثر ۱۵ مگابایت · PDF و تصویر</p></div>' + Icons.fileText + '</div><div class="mzn-form-grid"><label class="mzn-field">عنوان مدرک<input id="mzn-doc-title" type="text" placeholder="مثلاً فاکتور خرید"></label><label class="mzn-field">دسته‌بندی<select id="mzn-doc-category"><option value="general">عمومی</option><option value="receipt">رسید</option><option value="invoice">فاکتور</option><option value="contract">قرارداد</option><option value="bank">مدرک بانکی</option><option value="other">سایر</option></select></label><label class="mzn-field mzn-full">توضیحات<input id="mzn-doc-note" type="text" placeholder="توضیح اختیاری"></label><label class="mzn-field mzn-full">انتخاب فایل<input id="mzn-doc-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,.docx,.xlsx,.txt"></label></div>' + button('mzn-doc-upload', 'بارگذاری امن مدرک', Icons.upload, 'btn btn-primary') + '<div id="mzn-doc-msg" class="mzn-muted"></div></div>' +
      '<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>آرشیو مدارک</h3><p>فقط فایل‌های متعلق به حساب خودت</p></div><span id="mzn-doc-count" class="mzn-pill">۰</span></div><div id="mzn-doc-list" class="mzn-doc-list">در حال بارگذاری...</div></div>'
    );
    var msg = root.querySelector('#mzn-doc-msg');
    async function load() {
      var list = root.querySelector('#mzn-doc-list');
      try {
        var s = await session();
        if (!s.user) { list.textContent = 'برای استفاده از آرشیو مدارک ابتدا وارد حساب مالی شو.'; return; }
        var r = await s.client.from('mizan_documents').select('*').order('created_at', { ascending: false });
        if (r.error) throw r.error;
        root.querySelector('#mzn-doc-count').textContent = (r.data || []).length.toLocaleString('fa-IR');
        if (!r.data || !r.data.length) { list.innerHTML = '<div class="mzn-empty">هنوز مدرکی بارگذاری نشده است.</div>'; return; }
        list.innerHTML = r.data.map(function (x) {
          return '<div class="mzn-doc-row"><span class="mzn-doc-icon">' + (x.mime_type.indexOf('image/') === 0 ? Icons.image : Icons.fileText) + '</span><div class="mzn-doc-info"><b>' + h(x.file_name) + '</b><small>' + h(x.category) + ' · ' + h(new Date(x.created_at).toLocaleDateString('fa-IR-u-ca-persian',{timeZone:'Asia/Tehran'})) + ' · ' + h((x.file_size / 1024 / 1024).toFixed(2)) + ' MB</small>' + (x.note ? '<small>' + h(x.note) + '</small>' : '') + '</div><div class="mzn-doc-actions"><button type="button" data-open="' + h(x.id) + '" title="مشاهده">' + Icons.externalLink + '</button><button type="button" data-del="' + h(x.id) + '" title="حذف">' + Icons.trash + '</button></div></div>';
        }).join('');
        list.querySelectorAll('[data-open]').forEach(function (b) {
          b.onclick = async function () {
            try {
              var item = r.data.find(function (x) { return x.id === b.dataset.open; });
              var u = await s.client.storage.from(BUCKET).createSignedUrl(item.file_path, 120);
              if (u.error) throw u.error;
              window.open(u.data.signedUrl, '_blank', 'noopener');
            } catch (e) { notify('بازکردن فایل ناموفق بود: ' + (e.message || '')); }
          };
        });
        list.querySelectorAll('[data-del]').forEach(function (b) {
          b.onclick = async function () {
            if (!confirm('این مدرک و فایل خصوصی آن حذف شود؟')) return;
            try {
              var item = r.data.find(function (x) { return x.id === b.dataset.del; });
              var rm = await s.client.storage.from(BUCKET).remove([item.file_path]);
              if (rm.error) throw rm.error;
              var dr = await s.client.from('mizan_documents').delete().eq('id', item.id);
              if (dr.error) throw dr.error;
              notify('مدرک حذف شد.');
              load();
            } catch (e) { notify('حذف انجام نشد: ' + (e.message || '')); }
          };
        });
      } catch (e) { list.innerHTML = '<div class="mzn-empty">خطا در دریافت مدارک: ' + errorMsg(e) + '</div>'; }
    }
    root.querySelector('#mzn-doc-upload').onclick = async function () {
      var file = root.querySelector('#mzn-doc-file').files[0];
      if (!file) { msg.textContent = 'ابتدا یک فایل انتخاب کن.'; return; }
      if (file.size > 15 * 1024 * 1024) { msg.textContent = 'حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.'; return; }
      var allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
      if (allowed.indexOf(file.type) < 0) { msg.textContent = 'نوع این فایل مجاز نیست.'; return; }
      var b = root.querySelector('#mzn-doc-upload');
      b.disabled = true; msg.textContent = 'در حال بارگذاری امن...';
      try {
        var s = await session();
        if (!s.user) throw new Error('ابتدا وارد حساب مالی شو.');
        var clean = file.name.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, '_').slice(0, 100);
        var path = s.user.id + '/' + Date.now() + '_' + clean;
        var up = await s.client.storage.from(BUCKET).upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
        if (up.error) throw up.error;
        var ins = await s.client.from('mizan_documents').insert({
          user_id: s.user.id, file_path: path, file_name: root.querySelector('#mzn-doc-title').value.trim() || file.name,
          mime_type: file.type, file_size: file.size, category: root.querySelector('#mzn-doc-category').value,
          note: root.querySelector('#mzn-doc-note').value.trim()
        });
        if (ins.error) {
          await s.client.storage.from(BUCKET).remove([path]);
          throw ins.error;
        }
        root.querySelector('#mzn-doc-file').value = '';
        root.querySelector('#mzn-doc-title').value = '';
        root.querySelector('#mzn-doc-note').value = '';
        msg.textContent = 'مدرک با موفقیت و به‌صورت خصوصی ذخیره شد.';
        load();
      } catch (e) { msg.textContent = 'بارگذاری ناموفق بود: ' + (e.message || ''); }
      finally { b.disabled = false; }
    };
    setTimeout(load, 0);
    return root;
  }

  function addGregorianDays(date,days){var p=String(date||'').split('-').map(Number);if(p.length!==3||p.some(function(x){return!Number.isFinite(x);}))return'';var d=new Date(Date.UTC(p[0],p[1]-1,p[2]));d.setUTCDate(d.getUTCDate()+days);return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0');}
  function notificationStage(dueDate,todayDate){if(!dueDate||!todayDate)return null;var due=Date.parse(dueDate+'T00:00:00Z'),today=Date.parse(todayDate+'T00:00:00Z');if(!Number.isFinite(due)||!Number.isFinite(today))return null;var diff=Math.round((due-today)/86400000);if(diff===0)return'due';if(diff===1)return'day_before';if(diff<0&&diff>=-7)return'overdue';return null;}
  function tehranGregorianToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
  window.MizanNotificationDates={addDays:addGregorianDays,stage:notificationStage};
  function renderReminders() {
    if (reminderTimer) { clearInterval(reminderTimer); reminderTimer = null; }
    var root = el('mzn-page mzn-reminders',
      head('یادآور هوشمند', 'سررسیدها و کارهای مالی را فراموش نکن') +
      '<div class="mzn-panel"><h3>یادآوری جدید</h3><div class="mzn-form-grid"><label class="mzn-field mzn-full">عنوان<input id="mzn-rem-title" type="text" placeholder="مثلاً پرداخت قسط"></label><div class="mzn-field mzn-full" id="mzn-rem-date-wrap">' + makeDpf('mzn-rem-date', todayJ(), 'تاریخ شمسی') + '</div><label class="mzn-field">ساعت<input id="mzn-rem-time" type="time" value="09:00"></label><label class="mzn-field">اولویت<select id="mzn-rem-priority"><option value="normal">معمولی</option><option value="high">مهم</option><option value="urgent">فوری</option><option value="low">کم</option></select></label><label class="mzn-field">تکرار<select id="mzn-rem-repeat"><option value="none">بدون تکرار</option><option value="daily">روزانه</option><option value="weekly">هفتگی</option><option value="monthly">ماهانه</option><option value="yearly">سالانه</option></select></label><label class="mzn-field mzn-full">توضیحات<input id="mzn-rem-note" type="text" placeholder="اختیاری"></label></div>' + button('mzn-rem-save', 'ثبت یادآوری', Icons.bell, 'btn btn-primary') + ' ' + button('mzn-rem-notify', 'فعال‌سازی اعلان مرورگر', Icons.bellRing, 'btn btn-ghost') + '<div id="mzn-rem-msg" class="mzn-muted"></div></div>' +
      '<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>یادآوری‌ها</h3><p>فعال، انجام‌شده و عقب‌افتاده</p></div></div><div id="mzn-rem-list">در حال بارگذاری...</div></div>'
    );
    var datePicker = null;
    setTimeout(function () { datePicker = bindDp('mzn-rem-date', todayJ()); }, 0);
    async function load() {
      var list = root.querySelector('#mzn-rem-list');
      try {
        var s = await session();
        if (!s.user) { list.textContent = 'برای ذخیره یادآورها در فضای ابری وارد حساب مالی شو.'; return; }
        var r = await s.client.from('mizan_reminders').select('*').order('due_date', { ascending: true });
        if (r.error) throw r.error;
        var rows = r.data || [];
        if (!rows.length) { list.innerHTML = '<div class="mzn-empty">یادآوری‌ای ثبت نشده است.</div>'; return; }
        list.innerHTML = rows.map(function (x) {
          var due = x.due_date ? isoToJ(x.due_date) : 'بدون تاریخ';
          var overdue = !x.completed && x.due_date && x.due_date < jToISO(todayJ());
          return '<div class="mzn-rem-row ' + (x.completed ? 'is-done' : overdue ? 'is-overdue' : '') + '"><div class="mzn-rem-main"><b>' + h(x.title) + '</b><small>' + h(due) + (x.due_at ? ' · ' + h(formatTehranTime(x.due_at)) : '') + ' · ' + h(x.priority) + '</small>' + (x.note ? '<small>' + h(x.note) + '</small>' : '') + '</div><div class="mzn-doc-actions"><button type="button" data-done="' + h(x.id) + '" title="انجام شد">' + Icons.check + '</button><button type="button" data-remove="' + h(x.id) + '" title="حذف">' + Icons.trash + '</button></div></div>';
        }).join('');
        list.querySelectorAll('[data-done]').forEach(function (b) {
          b.onclick = async function () {
            var row = rows.find(function (x) { return x.id === b.dataset.done; });
            if (!row.completed && row.repeat_rule !== 'none' && row.due_at) {
              var parts = tehranDateTimeParts(row.due_at);
              var baseDate = row.due_date || (parts ? parts.year + '-' + parts.month + '-' + parts.day : '');
              var nextDate = shiftGregorianDate(baseDate, row.repeat_rule);
              var nextTime = parts ? parts.hour + ':' + parts.minute : '09:00';
              var nextDueAt = tehranDateTimeToISO(nextDate, nextTime);
              if (!nextDate || !nextDueAt) { notify('زمان تکرار یادآوری معتبر نیست.'); return; }
              var repeatInsert = await s.client.from('mizan_reminders').insert({ user_id: s.user.id, title: row.title, note: row.note, due_at: nextDueAt, due_date: nextDate, priority: row.priority, repeat_rule: row.repeat_rule });
              if (repeatInsert.error) { notify('ساخت یادآوری بعدی انجام نشد: ' + repeatInsert.error.message); return; }
            }
            var up = await s.client.from('mizan_reminders').update({ completed: !row.completed, completed_at: row.completed ? null : new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', row.id);
            if (up.error) notify(up.error.message); else load();
          };
        });
        list.querySelectorAll('[data-remove]').forEach(function (b) {
          b.onclick = async function () {
            if (!confirm('یادآوری حذف شود؟')) return;
            var rm = await s.client.from('mizan_reminders').delete().eq('id', b.dataset.remove);
            if (rm.error) notify(rm.error.message); else load();
          };
        });
      } catch (e) { list.innerHTML = '<div class="mzn-empty">خطا: ' + errorMsg(e) + '</div>'; }
    }
    root.querySelector('#mzn-rem-save').onclick = async function () {
      var title = root.querySelector('#mzn-rem-title').value.trim();
      var date = datePicker ? datePicker.getValue() : todayJ();
      var time = root.querySelector('#mzn-rem-time').value || '09:00';
      var msg = root.querySelector('#mzn-rem-msg');
      if (!title || !date) { msg.textContent = 'عنوان و تاریخ شمسی الزامی است.'; return; }
      try {
        var s = await session();
        if (!s.user) throw new Error('ابتدا وارد حساب مالی شو.');
        var iso = jToISO(date);
        var dueAt = tehranDateTimeToISO(iso, time);
        if (!dueAt) throw new Error('زمان یادآوری معتبر نیست.');
        var ins = await s.client.from('mizan_reminders').insert({
          user_id: s.user.id, title: title, note: root.querySelector('#mzn-rem-note').value.trim(),
          due_date: iso, due_at: dueAt, priority: root.querySelector('#mzn-rem-priority').value,
          repeat_rule: root.querySelector('#mzn-rem-repeat').value
        });
        if (ins.error) throw ins.error;
        root.querySelector('#mzn-rem-title').value = '';
        root.querySelector('#mzn-rem-note').value = '';
        msg.textContent = 'یادآوری ذخیره شد.';
        load();
      } catch (e) { msg.textContent = 'ذخیره انجام نشد: ' + (e.message || ''); }
    };
    root.querySelector('#mzn-rem-notify').onclick = async function () {
      if (!('Notification' in window)) { notify('این مرورگر اعلان وب را پشتیبانی نمی‌کند.'); return; }
      try { var p = await Notification.requestPermission(); notify(p === 'granted' ? 'اجازه اعلان داده شد؛ اعلان‌ها هنگام بازبودن سایت بررسی می‌شوند.' : 'اجازه اعلان داده نشد.'); }
      catch (e) { notify('مرورگر اجازه اعلان نداد: ' + (e.message || '')); }
    };
    setTimeout(load, 0);
    return root;
  }

  function calendarObservances(year, month) {
    var events = [];
    function addJ(m,d,title,type,holiday) {
      if(m!==month)return;
      var date=Jalali.fmt(year,m,d);
      events.push({date:jToISO(date),title:title,type:type,icon:type.indexOf('جهانی')>=0?'world':type.indexOf('قمری')>=0?'lunar':'iran',isHoliday:!!holiday,observance:true});
    }
    var iran=[
      [1,1,'آغاز نوروز باستانی','تعطیل رسمی ایران',true],[1,2,'نوروز باستانی','تعطیل رسمی ایران',true],[1,3,'نوروز باستانی','تعطیل رسمی ایران',true],[1,4,'نوروز باستانی','تعطیل رسمی ایران',true],
      [1,12,'روز جمهوری اسلامی ایران','تعطیل رسمی ایران',true],[1,13,'روز طبیعت','تعطیل رسمی ایران',true],
      [2,1,'روز بزرگداشت سعدی','مناسبت ایرانی',false],[2,10,'روز ملی خلیج فارس','مناسبت ایرانی',false],[2,12,'روز معلم','مناسبت ایرانی',false],[2,25,'روز بزرگداشت فردوسی','مناسبت ایرانی',false],[2,28,'روز بزرگداشت خیام','مناسبت ایرانی',false],
      [3,14,'رحلت امام خمینی','تعطیل رسمی ایران',true],[3,15,'قیام ۱۵ خرداد','تعطیل رسمی ایران',true],
      [4,7,'شهادت آیت‌الله بهشتی','مناسبت ایرانی',false],[4,10,'روز صنعت و معدن','مناسبت ایرانی',false],[4,13,'جشن تیرگان','مناسبت ایرانی',false],
      [5,8,'روز بزرگداشت شیخ شهاب‌الدین سهروردی','مناسبت ایرانی',false],[5,17,'روز خبرنگار','مناسبت ایرانی',false],
      [6,8,'یادبود رجایی و باهنر','مناسبت ایرانی',false],[6,13,'روز بزرگداشت ابوریحان بیرونی','مناسبت ایرانی',false],[6,27,'روز بزرگداشت شهریار و شعر و ادب فارسی','مناسبت ایرانی',false],[6,31,'آغاز هفته دفاع مقدس','مناسبت ایرانی',false],
      [7,1,'آغاز سال تحصیلی','مناسبت ایرانی',false],[7,20,'روز بزرگداشت حافظ','مناسبت ایرانی',false],
      [8,13,'روز ملی مبارزه با استکبار جهانی و روز دانش‌آموز','مناسبت ایرانی',false],[8,16,'روز دانشجو','مناسبت ایرانی',false],[9,25,'روز پژوهش','مناسبت ایرانی',false],[9,26,'روز حمل‌ونقل','مناسبت ایرانی',false],[9,30,'شب یلدا','مناسبت ایرانی',false],
      [11,22,'پیروزی انقلاب اسلامی','تعطیل رسمی ایران',true],[11,29,'قیام مردم تبریز','مناسبت ایرانی',false],
      [12,5,'روز مهندس','مناسبت ایرانی',false],[12,15,'روز درختکاری','مناسبت ایرانی',false],[12,29,'روز ملی شدن صنعت نفت','تعطیل رسمی ایران',true]
    ];
    iran.forEach(function(x){addJ(x[0],x[1],x[2],x[3],x[4]);});
    var world=[
      [1,1,'سال نو میلادی'],[1,4,'روز جهانی خط بریل'],[1,24,'روز جهانی آموزش'],[1,27,'روز یادبود قربانیان هولوکاست'],
      [2,2,'روز جهانی تالاب‌ها'],[2,4,'روز جهانی سرطان'],[2,11,'روز جهانی زنان و دختران در علم'],[2,13,'روز جهانی رادیو'],[2,20,'روز جهانی عدالت اجتماعی'],[2,21,'روز جهانی زبان مادری'],
      [3,8,'روز جهانی زنان'],[3,20,'روز جهانی شادی'],[3,21,'روز جهانی شعر'],[3,22,'روز جهانی آب'],[3,23,'روز جهانی هواشناسی'],[3,24,'روز جهانی مبارزه با سل'],
      [4,2,'روز جهانی آگاهی از اوتیسم'],[4,7,'روز جهانی بهداشت'],[4,22,'روز جهانی زمین'],[4,23,'روز جهانی کتاب و حق مؤلف'],
      [5,1,'روز جهانی کارگر'],[5,3,'روز جهانی آزادی مطبوعات'],[5,15,'روز جهانی خانواده'],[5,20,'روز جهانی زنبور عسل'],[5,21,'روز جهانی تنوع فرهنگی'],[5,22,'روز جهانی تنوع زیستی'],
      [6,5,'روز جهانی محیط زیست'],[6,8,'روز جهانی اقیانوس‌ها'],[6,12,'روز جهانی مبارزه با کار کودکان'],[6,20,'روز جهانی پناهندگان'],[6,21,'روز جهانی یوگا'],[6,26,'روز جهانی مبارزه با مواد مخدر'],
      [7,11,'روز جهانی جمعیت'],[7,18,'روز جهانی نلسون ماندلا'],[8,12,'روز جهانی جوانان'],[8,19,'روز جهانی کمک‌های بشردوستانه'],
      [9,8,'روز جهانی سوادآموزی'],[9,16,'روز جهانی حفاظت از لایه اوزون'],[9,21,'روز جهانی صلح'],[9,27,'روز جهانی گردشگری'],
      [10,1,'روز جهانی سالمندان'],[10,5,'روز جهانی معلم'],[10,10,'روز جهانی سلامت روان'],[10,16,'روز جهانی غذا'],[10,24,'روز سازمان ملل متحد'],
      [11,14,'روز جهانی دیابت'],[11,16,'روز جهانی مدارا'],[11,20,'روز جهانی کودک'],[11,25,'روز جهانی منع خشونت علیه زنان'],
      [12,1,'روز جهانی ایدز'],[12,3,'روز جهانی افراد دارای معلولیت'],[12,5,'روز جهانی داوطلب'],[12,10,'روز جهانی حقوق بشر'],[12,18,'روز جهانی مهاجران'],[12,25,'کریسمس']
    ];
    [year+621,year+622].forEach(function(gy){world.forEach(function(x){var j=Jalali.toJalali(gy,x[0],x[1]);if(j[0]===year&&j[1]===month)addJ(j[1],j[2],x[2],'مناسبت جهانی',false);});});
    var lunarNames={
      '1-1':['آغاز سال قمری',false],'1-9':['تاسوعای حسینی',false],'1-10':['عاشورای حسینی',true],
      '2-20':['اربعین حسینی',false],'2-28':['رحلت پیامبر و شهادت امام حسن مجتبی',true],
      '3-12':['میلاد پیامبر اکرم به روایت اهل سنت',false],'3-17':['میلاد پیامبر اکرم و امام جعفر صادق',true],
      '7-13':['ولادت امام علی و روز پدر',true],'7-27':['مبعث پیامبر اکرم',true],
      '8-15':['ولادت امام مهدی و نیمه شعبان',true],'9-1':['آغاز ماه رمضان',false],
      '9-19':['شب قدر',false],'9-21':['شهادت امام علی و شب قدر',true],'9-23':['شب قدر',false],
      '10-1':['عید سعید فطر',true],'10-2':['تعطیلی عید سعید فطر',true],'10-25':['شهادت امام جعفر صادق',true],
      '12-9':['روز عرفه',false],'12-10':['عید سعید قربان',true],'12-18':['عید غدیر خم',true]
    };
    try{
      var islamic=new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura',{timeZone:'Asia/Tehran',year:'numeric',month:'numeric',day:'numeric'});
      for(var d=1;d<=Jalali.daysInMonth(year,month);d++){
        var g=Jalali.toGregorian(year,month,d),parts={},date=new Date(Date.UTC(g[0],g[1]-1,g[2],12));
        islamic.formatToParts(date).forEach(function(p){if(p.type==='month'||p.type==='day')parts[p.type]=Number(p.value);});
        var x=lunarNames[parts.month+'-'+parts.day];
        if(x)addJ(month,d,x[0]+' (قمری)','مناسبت قمری · تقریبی',x[1]);
      }
    }catch(e){console.warn('Lunar calendar observances unavailable',e);}
    return events;
  }

  function renderCalendar() {
    var now = Jalali.today();
    var state = { y: now[0], m: now[1], selected: todayJ(), events: [], financeEvents: [] };
    var root = el('mzn-page mzn-calendar',
      head('تقویم شمسی و مناسبت‌ها', 'مناسبت‌های ایرانی و جهانی، تعطیلات قمری و رویدادهای مالی') +
      '<div class="mzn-panel"><div class="mzn-cal-head"><button id="mzn-cal-prev" type="button">' + Icons.chevronRight + '</button><strong id="mzn-cal-title"></strong><button id="mzn-cal-next" type="button">' + Icons.chevronLeft + '</button></div><div class="mzn-cal-grid" id="mzn-cal-grid"></div><div class="mzn-cal-legend"><span>● مناسبت ایرانی</span><span>● مناسبت جهانی</span><span>● مناسبت قمری</span><span>● رویداد مالی</span></div><p class="mzn-muted">تاریخ‌ها بر پایه تقویم هجری شمسی ایران هستند. مناسبت‌های قمری با محاسبه تقویم ام‌القری نمایش داده می‌شوند و ممکن است با تقویم رسمی ایران یک روز اختلاف داشته باشند.</p></div>' +
      '<div class="mzn-panel"><div class="mzn-panel-head"><div><h3 id="mzn-cal-selected"></h3><p>رویدادهای انتخاب‌شده</p></div>' + button('mzn-cal-add', 'یادآوری جدید', Icons.plus, 'btn btn-primary') + '</div><div id="mzn-cal-events">در حال دریافت...</div></div>'
    );
    async function loadEvents() {
      try {
        var s = await session();
        if (!s.user) { state.financeEvents = []; state.events=calendarObservances(state.y,state.m); draw(); return; }
        var qs = await Promise.all([
          s.client.from('mizan_reminders').select('id,title,due_date,due_at,completed,priority').eq('completed', false),
          s.client.from('installments').select('id,installment_number,amount,paid_amount,due_date').is('paid_at', null),
          s.client.from('receivables').select('id,person_name,amount,paid_amount,due_date'),
          s.client.from('personal_debt').select('id,creditor_name,amount,paid_amount,due_date')
        ]);
        qs.forEach(function (x) { if (x.error) throw x.error; });
        state.financeEvents = [];
        (qs[0].data || []).forEach(function (x) { if (x.due_date) state.financeEvents.push({ date: x.due_date, title: x.title, type: 'یادآوری', icon: 'rem' }); });
        (qs[1].data || []).forEach(function (x) { if (x.due_date && num(x.amount) > num(x.paid_amount)) state.financeEvents.push({ date: x.due_date, title: 'قسط ' + x.installment_number + ' · ' + money(num(x.amount) - num(x.paid_amount)), type: 'قسط', icon: 'inst' }); });
        (qs[2].data || []).forEach(function (x) { if (x.due_date && num(x.amount) > num(x.paid_amount)) state.financeEvents.push({ date: x.due_date, title: 'طلب از ' + (x.person_name || 'شخص') + ' · ' + money(num(x.amount) - num(x.paid_amount)), type: 'طلب', icon: 'fin' }); });
        (qs[3].data || []).forEach(function (x) { if (x.due_date && num(x.amount) > num(x.paid_amount)) state.financeEvents.push({ date: x.due_date, title: 'بدهی به ' + (x.creditor_name || 'شخص') + ' · ' + money(num(x.amount) - num(x.paid_amount)), type: 'بدهی', icon: 'fin' }); });
      } catch (e) { root.querySelector('#mzn-cal-events').innerHTML = '<div class="mzn-muted">برخی رویدادهای مالی بارگذاری نشدند: ' + errorMsg(e) + '</div>'; }
      state.events=calendarObservances(state.y,state.m).concat(state.financeEvents);
      draw();
    }
    function draw() {
      var title = root.querySelector('#mzn-cal-title'), grid = root.querySelector('#mzn-cal-grid'), evbox = root.querySelector('#mzn-cal-events');
      if (!title || !grid) return;
      title.textContent = Jalali.MONTHS[state.m - 1].fa + ' ' + Jalali.faDigits(state.y);
      var dim = Jalali.daysInMonth(state.y, state.m), first = Jalali.weekday(state.y, state.m, 1), html = '';
      ['ش','ی','د','س','چ','پ','ج'].forEach(function (x) { html += '<span class="mzn-cal-weekday">' + x + '</span>'; });
      for (var z = 0; z < first; z++) html += '<span class="mzn-cal-empty"></span>';
      for (var d = 1; d <= dim; d++) {
        var ds = Jalali.fmt(state.y, state.m, d), dayEvents=state.events.filter(function (x) { return x.date === jToISO(ds); }), n=dayEvents.length,holiday=dayEvents.some(function(x){return x.isHoliday;}),titleText=dayEvents.map(function(x){return x.title;}).join('، ');
        html += '<button type="button" class="mzn-cal-day ' + (ds === state.selected ? 'selected' : '') + (ds === todayJ() ? ' today' : '') + (holiday?' mzn-cal-holiday':'') + (n?' mzn-cal-has-events':'') + '" data-date="' + ds + '" title="' + h(titleText) + '" aria-label="' + h(Jalali.faDigits(d)+' '+Jalali.MONTHS[state.m-1].fa+'؛ '+titleText) + '">' + Jalali.faDigits(d) + (n ? '<i>' + n.toLocaleString('fa-IR') + '</i>' : '') + '</button>';
      }
      grid.innerHTML = html;
      grid.querySelectorAll('[data-date]').forEach(function (b) { b.onclick = function () { state.selected = b.dataset.date; draw(); }; });
      root.querySelector('#mzn-cal-selected').textContent = 'رویدادهای ' + Jalali.faDigits(state.selected);
      var selectedISO = jToISO(state.selected);
      var found = state.events.filter(function (x) { return x.date === selectedISO; });
      evbox.innerHTML = found.length ? found.map(function (x) { return '<div class="mzn-list-row"><span class="mzn-list-icon">' + (x.icon === 'inst' ? Icons.calendar : x.icon === 'fin' ? Icons.wallet : x.icon === 'world' ? Icons.activity : x.icon === 'iran' || x.icon === 'lunar' ? Icons.calendar : Icons.bell) + '</span><div><b>' + h(x.title) + '</b><small>' + h(x.type) + (x.isHoliday?' · تعطیل رسمی':'') + '</small></div></div>'; }).join('') : '<div class="mzn-empty">برای این روز رویدادی ثبت نشده است.</div>';
    }
    root.querySelector('#mzn-cal-prev').onclick = function () { if (state.m === 1) { state.m = 12; state.y--; } else state.m--; state.events=calendarObservances(state.y,state.m).concat(state.financeEvents); draw(); };
    root.querySelector('#mzn-cal-next').onclick = function () { if (state.m === 12) { state.m = 1; state.y++; } else state.m++; state.events=calendarObservances(state.y,state.m).concat(state.financeEvents); draw(); };
    root.querySelector('#mzn-cal-add').onclick = function () { App.navigate('reminders-db'); };
    loadEvents();
    return root;
  }

  function monthStats(y,m){var data=Store.loadMonth(y,m-1)||{},cfg=Store.loadSettings()||{},s=Payroll.compute(data,cfg)||{};return{sales:num(s.totalSales),expenses:num(s.totalExpenses),commission:num(s.commission),netSalary:num(s.netSalary),hours:num(s.totalHours),workDays:num(s.workDays),gross:num(s.grossSalary)};}
  function prevJMonth(y,m){return m===1?{y:y-1,m:12}:{y:y,m:m-1};}
  function renderMonthlyCompare(){var t=Jalali.today(),p=prevJMonth(t[0],t[1]),a=monthStats(t[0],t[1]),b=monthStats(p.y,p.m),labels=[['حقوق خالص','netSalary'],['فروش','sales'],['هزینه‌ها','expenses'],['پورسانت','commission'],['ساعت کار','hours'],['روز کاری','workDays']],root=el('mzn-page mzn-compare',head('مقایسه ماهانه','عملکرد مالی ماه جاری در برابر ماه گذشته')+'<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>'+h(Jalali.MONTHS[t[1]-1].fa+' '+Jalali.faDigits(t[0]))+'</h3><p>در مقایسه با '+h(Jalali.MONTHS[p.m-1].fa+' '+Jalali.faDigits(p.y))+'</p></div><span class="mzn-pill">ماه به ماه</span></div><div class="mzn-compare-grid">'+labels.map(function(x){var av=a[x[1]],bv=b[x[1]],pct=bv?((av-bv)/bv*100):null,unit=x[1]==='hours'?' ساعت':x[1]==='workDays'?' روز':'',val=x[1]==='hours'||x[1]==='workDays'?num(av).toLocaleString('fa-IR')+unit:money(av),old=x[1]==='hours'||x[1]==='workDays'?num(bv).toLocaleString('fa-IR')+unit:money(bv),w=Math.max(3,Math.min(100,bv?av/Math.max(av,bv)*100:av?100:3));return'<article class="mzn-compare-item"><div class="mzn-compare-title">'+x[0]+'</div><strong>'+val+'</strong><small>ماه قبل: '+old+'</small><div class="mzn-compare-track"><i style="width:'+w+'%"></i></div><span class="mzn-compare-delta">'+(pct===null?'داده‌ای از ماه قبل نیست':(pct>0?'+':'')+pct.toFixed(1).replace('.', '٫')+'٪ نسبت به ماه قبل')+'</span></article>';}).join('')+'</div></div><div class="mzn-panel"><h3>جمع‌بندی</h3><p class="mzn-muted">'+(a.sales>b.sales?'فروش نسبت به ماه قبل بیشتر شده است. ':'فروش نسبت به ماه قبل کمتر یا برابر است. ')+(a.expenses>b.expenses?'هزینه‌ها افزایش داشته‌اند. ':'هزینه‌ها افزایش نداشته‌اند. ')+'مقایسه بر اساس داده‌های ثبت‌شده هر ماه است.</p></div>');return root;}
  function renderBehaviorAlerts(){var t=Jalali.today(),p=prevJMonth(t[0],t[1]),cur=monthStats(t[0],t[1]),old=monthStats(p.y,p.m),elapsed=Math.max(1,t[2]),prevDays=Jalali.daysInMonth(p.y,p.m),baseDays=Math.min(elapsed,prevDays),curExpenseRate=cur.expenses/elapsed,oldExpenseRate=old.expenses/Math.max(1,baseDays),curSalesRate=cur.sales/elapsed,oldSalesRate=old.sales/Math.max(1,baseDays),alerts=[];if(oldExpenseRate>0&&curExpenseRate>oldExpenseRate*1.25)alerts.push({type:'warning',title:'افزایش سرعت هزینه‌کرد',body:'میانگین هزینه روزانه '+Math.round((curExpenseRate/oldExpenseRate-1)*100)+'٪ بیشتر از بازه مشابه ماه قبل است.'});if(oldSalesRate>0&&curSalesRate<oldSalesRate*.75)alerts.push({type:'warning',title:'افت سرعت فروش',body:'میانگین فروش روزانه نسبت به بازه مشابه ماه قبل بیش از ۲۵٪ کاهش داشته است.'});if(cur.expenses>cur.sales&&cur.sales>0)alerts.push({type:'danger',title:'هزینه بیشتر از فروش',body:'هزینه ثبت‌شده این ماه از فروش ثبت‌شده بیشتر است؛ جزئیات ثبت‌ها را بررسی کن.'});if(!alerts.length)alerts.push({type:'success',title:'فعلاً رفتار غیرعادی دیده نشد',body:'با داده‌های ثبت‌شده تا امروز، هشدار مهمی شناسایی نشده است.'});var root=el('mzn-page mzn-behavior',head('هشدار رفتار مالی','بررسی خودکار روند هزینه و درآمد با داده‌های ثبت‌شده')+'<div class="mzn-panel"><div class="mzn-panel-head"><div><h3>وضعیت این ماه</h3><p>مقایسه میانگین روزانه با همین تعداد روز از ماه قبل</p></div><span class="mzn-pill">'+Jalali.faDigits(t[2])+' روز گذشته</span></div>'+alerts.map(function(x){return'<div class="mzn-alert mzn-alert-'+x.type+'"><b>'+x.title+'</b><p>'+x.body+'</p></div>';}).join('')+'</div><div class="mzn-panel"><h3>مبنای تحلیل</h3><p class="mzn-muted">هشدارها از فروش و هزینه‌های ثبت‌شده ساخته می‌شوند؛ اگر داده‌ای ثبت نشده باشد، نتیجه قطعی نیست. این بخش توصیه مالی قطعی ارائه نمی‌کند.</p></div>');return root;}
  function weatherSeason(timezone){try{var parts=new Intl.DateTimeFormat('en-US',{timeZone:timezone||'Asia/Tehran',calendar:'persian',month:'numeric'}).formatToParts(new Date()),part=parts.find(function(x){return x.type==='month';}),m=Number(part&&part.value);return m<=3?'spring':m<=6?'summer':m<=9?'autumn':'winter';}catch(err){return'winter';}}
  function weatherInfo(code){code=Number(code);if(code===0)return{kind:'clear',label:'آسمان صاف',icon:'☀️'};if(code<=2)return{kind:'partly',label:'نیمه‌ابری',icon:'🌤️'};if(code===3)return{kind:'cloudy',label:'ابری',icon:'☁️'};if(code===45||code===48)return{kind:'fog',label:'مه‌آلود',icon:'🌫️'};if(code>=51&&code<=57)return{kind:'rain',label:'نم‌نم باران',icon:'🌦️'};if(code>=61&&code<=67)return{kind:'rain',label:'بارندگی',icon:'🌧️'};if(code>=71&&code<=77)return{kind:'snow',label:'بارش برف',icon:'❄️'};if(code>=80&&code<=82)return{kind:'rain',label:'رگبار',icon:'🌧️'};if(code>=85&&code<=86)return{kind:'snow',label:'بارش برف',icon:'🌨️'};if(code>=95)return{kind:'thunder',label:'رعدوبرق',icon:'⛈️'};return{kind:'cloudy',label:'وضعیت متغیر',icon:'☁️'};}
  function weatherPrecipitation(code,rain,snow,type,prob){code=Number(code);rain=Math.max(0,Number(rain)||0);snow=Math.max(0,Number(snow)||0);type=Number(type)||0;prob=Math.max(0,Number(prob)||0);var rainCodes=(code>=51&&code<=67)||(code>=80&&code<=82),snowCodes=(code>=71&&code<=77)||(code>=85&&code<=86);if(type===7||(rain>0&&snow>0))return{kind:'mixed',label:'باران و برف',icon:'🌧️❄️',rainAmount:rain,snowAmount:snow};if(type===3||type===12)return{kind:'freezing',label:'باران یخ‌زن',icon:'🌧️🧊',rainAmount:rain,snowAmount:snow};if(snow>0||type===5||type===6||snowCodes)return{kind:'snow',label:'بارش برف',icon:'❄️',rainAmount:rain,snowAmount:snow};if(rain>0||type===1||rainCodes)return{kind:'rain',label:code>=80&&code<=82?'رگبار باران':'بارش باران',icon:code>=80&&code<=82?'🌦️':'🌧️',rainAmount:rain,snowAmount:snow};if(prob>=20)return{kind:'possible',label:'احتمال بارش',icon:'☔',rainAmount:rain,snowAmount:snow};return{kind:'none',label:'بارشی پیش‌بینی نشده',icon:weatherInfo(code).icon,rainAmount:0,snowAmount:0};}
  window.MizanWeatherPrecipitation=weatherPrecipitation;
  function clothingAdvice(temp,feels,wind,rain){var t=Number(feels);if(!Number.isFinite(t))t=Number(temp)||15;var out=[];if(t>=30)out.push('لباس نخی، خنک و رنگ روشن بپوش؛ در آفتاب کلاه و عینک آفتابی همراه داشته باش.');else if(t>=22)out.push('لباس سبک و تنفس‌پذیر مناسب است؛ یک لایه نازک برای فضای خنک همراه داشته باش.');else if(t>=16)out.push('لباس روزمره با یک سویشرت یا ژاکت سبک انتخاب خوبی است.');else if(t>=10)out.push('ژاکت یا کاپشن متوسط و لباس چندلایه بپوش.');else if(t>=5)out.push('کاپشن گرم و لایه میانی مثل پلیور لازم است.');else out.push('پالتو یا کاپشن ضخیم، لایه گرم و پوشش مناسب سر و گردن بپوش.');if(Number(wind)>=25)out.push('باد نسبتاً شدید است؛ لایه رویی بادگیر و شال سبک همراه داشته باش.');if(Number(rain)>=40)out.push('احتمال بارش قابل توجه است؛ چتر یا بارانی و کفش مقاوم به آب بردار.');else if(Number(rain)>=20)out.push('احتمال بارش کم تا متوسط وجود دارد؛ یک چتر کوچک احتیاطاً همراه داشته باش.');if(t>=27&&Number(rain)<20)out.push('آب آشامیدنی همراه داشته باش و در ساعات آفتابی مستقیم کمتر بمان.');return out;}
  function renderWeather(){var root=el('mzn-page mzn-weather',head('آب‌وهوای منطقه','دمای لحظه‌ای، پیش‌بینی ساعتی و سه‌روزه باران و برف، همراه با پیشنهاد پوشش')+'<div class="mzn-panel mzn-weather-panel" id="mzn-weather-card"><div class="mzn-weather-empty"><span>🌤️</span><h3>آب‌وهوای محل فعلی</h3><p>برای شروع یک‌بار اجازه موقعیت مکانی را بده. مختصات فقط برای دریافت هوا از Open-Meteo و نام منطقه از BigDataCloud به این سرویس‌ها فرستاده می‌شود و در پایگاه داده میزان ذخیره نمی‌شود؛ پس از تأیید، موقعیت و هوا هنگام استفاده از اپ زنده به‌روزرسانی می‌شوند.</p><button class="btn btn-primary" id="mzn-weather-locate">فعال‌سازی موقعیت زنده</button></div></div>');var box=root.querySelector('#mzn-weather-card'),locBtn=root.querySelector('#mzn-weather-locate'),last=null;
    function fetchWeather(lat,lon,force){last={lat:lat,lon:lon};var cached=weatherDataCache,cacheDistance=cached?Math.sqrt(Math.pow((lat-cached.lat)*111,2)+Math.pow((lon-cached.lon)*111*Math.cos(lat*Math.PI/180),2)):Infinity;if(!force&&cached&&Date.now()-cached.savedAt<10*60*1000&&cacheDistance<.35){box.className=cached.className;box.innerHTML=cached.html;document.querySelectorAll('[data-mzn-location-label]').forEach(function(n){n.textContent='📍 '+(weatherLastPlace||'منطقه فعلی');});var cachedRefresh=box.querySelector('#mzn-weather-refresh');if(cachedRefresh)cachedRefresh.onclick=function(){if(last)fetchWeather(last.lat,last.lon,true);};return;}box.innerHTML='<div class="mzn-weather-loading">در حال دریافت پیش‌بینی منطقه...</div>';var url='https://api.open-meteo.com/v1/forecast?latitude='+encodeURIComponent(lat)+'&longitude='+encodeURIComponent(lon)+'&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,snowfall,weather_code,wind_speed_10m&hourly=temperature_2m,apparent_temperature,precipitation_probability,precipitation,rain,showers,snowfall,precipitation_type,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,rain_sum,showers_sum,snowfall_sum,precipitation_sum,precipitation_probability_max&forecast_days=3&timezone=auto';fetch(url,{cache:'no-store'}).then(function(r){if(!r.ok)throw Error('weather_http_'+r.status);return r.json();}).then(function(d){if(!box.isConnected)return;var c=d.current||{},hourly=d.hourly||{},info=weatherInfo(c.weather_code),today=String(c.time||'').slice(0,10),hours=(hourly.time||[]).map(function(time,i){var x={time:time,index:i,hour:Number(String(time).slice(11,13)),temp:Number(hourly.temperature_2m[i]),feels:Number(hourly.apparent_temperature[i]),rain:Number(hourly.precipitation_probability[i]||0),rainmm:Number(hourly.rain[i]||0)+Number(hourly.showers[i]||0),snowcm:Number(hourly.snowfall[i]||0),precipmm:Number(hourly.precipitation[i]||0),ptype:Number(hourly.precipitation_type[i]||0),code:Number(hourly.weather_code[i]),wind:Number(hourly.wind_speed_10m[i])};x.precip=weatherPrecipitation(x.code,x.rainmm,x.snowcm,x.ptype,x.rain);return x;}).filter(function(x){return x.time.slice(0,10)===today&&x.hour>=6&&x.hour<=23;}),nowHour=Number(String(c.time||'').slice(11,13)),next=hours.filter(function(x){return x.hour>=nowHour&&x.hour<=nowHour+3;}),currentHourIndex=(hourly.time||[]).findIndex(function(x){return String(x).slice(0,13)===String(c.time||'').slice(0,13);}),currentRainProb=currentHourIndex>=0?Number(hourly.precipitation_probability[currentHourIndex]||0):0,rainSoon=Math.max(Number(c.precipitation||0)>0?100:0,currentRainProb,next.reduce(function(a,x){return Math.max(a,x.rain);},0)),advice=clothingAdvice(c.temperature_2m,c.apparent_temperature,c.wind_speed_10m,rainSoon),particleCount=info.kind==='snow'?20:info.kind==='rain'||info.kind==='thunder'?16:0,particles=Array.from({length:particleCount},function(_,i){return'<i style="left:'+((i*100/particleCount)+2).toFixed(1)+'%;animation-delay:-'+(i*(info.kind==='snow'?.31:.13)).toFixed(2)+'s"></i>';}).join(''),dayClass=Number(c.is_day)===1?'is-day':'is-night';box.className='mzn-panel mzn-weather-panel weather-'+info.kind+' season-'+weatherSeason(d.timezone)+' '+dayClass;box.innerHTML='<div class="mzn-weather-scene"><div class="mzn-weather-season-layer"></div><div class="mzn-weather-sun"></div><div class="mzn-weather-cloud cloud-one"></div><div class="mzn-weather-cloud cloud-two"></div><div class="mzn-weather-particles">'+particles+'</div><div class="mzn-weather-scene-copy"><span>'+(dayClass==='is-night'&&info.kind==='clear'?'🌙':info.icon)+'</span><b>'+info.label+'</b><small>'+(dayClass==='is-day'?'وضعیت روز':'وضعیت شب')+'</small></div></div><div class="mzn-weather-current"><div><small>دمای همین ساعت</small><strong>'+Math.round(Number(c.temperature_2m))+'°</strong><span>احساس واقعی '+Math.round(Number(c.apparent_temperature))+'°</span></div><div class="mzn-weather-current-meta"><b>'+info.label+'</b><span data-mzn-location-label>در حال شناسایی منطقه...</span><span>رطوبت '+Math.round(Number(c.relative_humidity_2m))+'٪</span><span>باد '+Math.round(Number(c.wind_speed_10m))+' km/h</span><span>احتمال بارش '+Math.round(currentRainProb)+'٪</span><span>نوع بارش: '+weatherPrecipitation(c.weather_code,c.rain,c.snowfall,0,currentRainProb).icon+' '+weatherPrecipitation(c.weather_code,c.rain,c.snowfall,0,currentRainProb).label+'</span><span>باران فعلی '+Number(c.rain||0)+' mm · برف '+Number(c.snowfall||0)+' cm</span></div></div><section class="mzn-weather-hourly"><div class="mzn-weather-section-head"><h3>دمای هوا از صبح تا شب</h3><small>امروز · ساعت محلی منطقه</small></div><div class="mzn-weather-hour-list">'+(hours.length?hours.map(function(x){var wi=weatherInfo(x.code);return'<article class="mzn-weather-hour"><time>'+String(x.hour).padStart(2,'0')+':00</time><span class="mzn-weather-hour-icon">'+wi.icon+'</span><b>'+Math.round(x.temp)+'°</b><small>'+x.precip.icon+' '+x.precip.label+'</small><small>احتمال '+Math.round(x.rain)+'٪</small><small>'+(x.rainmm>0?'باران '+x.rainmm.toFixed(1)+' mm':'')+(x.snowcm>0?' · برف '+x.snowcm.toFixed(1)+' cm':'')+'</small></article>';}).join(''):'<p class="mzn-muted">اطلاعات ساعتی امروز در دسترس نیست.</p>')+'</div></section><section class="mzn-weather-daily"><div class="mzn-weather-section-head"><h3>بارش روزهای آینده</h3><small>سه روز آینده · پیش‌بینی باران و برف</small></div><div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">'+((d.daily&&d.daily.time||[]).map(function(date,i){var di=weatherInfo(d.daily.weather_code[i]),pr=weatherPrecipitation(d.daily.weather_code[i],Number(d.daily.rain_sum[i]||0)+Number(d.daily.showers_sum[i]||0),Number(d.daily.snowfall_sum[i]||0),0,Number(d.daily.precipitation_probability_max[i]||0));return'<article style="min-width:0;padding:10px 7px;border:1px solid var(--bd);border-radius:13px;text-align:center;background:var(--surf2)"><small style="display:block">'+(i===0?'امروز':i===1?'فردا':'پس‌فردا')+'</small><small style="display:block;color:var(--txs)">'+isoToJ(date)+'</small><span style="display:block;font-size:23px;margin:5px 0">'+pr.icon+'</span><b style="display:block;font-size:11px">'+pr.label+'</b><small style="display:block;margin-top:5px">'+Math.round(Number(d.daily.temperature_2m_min[i]))+'° / '+Math.round(Number(d.daily.temperature_2m_max[i]))+'°</small><small style="display:block">احتمال '+Math.round(Number(d.daily.precipitation_probability_max[i]||0))+'٪</small><small style="display:block">'+(Number(d.daily.rain_sum[i]||0)+Number(d.daily.showers_sum[i]||0)>0?'باران '+(Number(d.daily.rain_sum[i]||0)+Number(d.daily.showers_sum[i]||0)).toFixed(1)+' mm':'')+(Number(d.daily.snowfall_sum[i]||0)>0?' · برف '+Number(d.daily.snowfall_sum[i]||0).toFixed(1)+' cm':'')+'</small></article>';}).join(''))+'</div></section><section class="mzn-weather-advice"><div class="mzn-weather-section-head"><h3>چی بپوشم؟</h3><span>پیشنهاد هوشمند پوشش</span></div><div class="mzn-weather-advice-icon">🧥</div><ul>'+advice.map(function(x){return'<li>'+x+'</li>';}).join('')+'</ul><small>بر اساس دمای '+Math.round(Number(c.temperature_2m))+'°، احساس دما، باد و بیشترین احتمال بارش چند ساعت آینده</small></section><div class="mzn-weather-footer"><span>منبع: Open-Meteo · '+new Date().toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})+'</span><button class="btn btn-ghost" id="mzn-weather-refresh">به‌روزرسانی</button></div>';weatherDataCache={lat:lat,lon:lon,savedAt:Date.now(),className:box.className,html:box.innerHTML};var refresh=box.querySelector('#mzn-weather-refresh');if(refresh)refresh.onclick=function(){if(last)fetchWeather(last.lat,last.lon,true);};}).catch(function(err){if(!box.isConnected)return;box.className='mzn-panel mzn-weather-panel';box.innerHTML='<div class="mzn-weather-empty"><span>⚠️</span><h3>دریافت اطلاعات هواشناسی انجام نشد</h3><p>اتصال اینترنت یا سرویس هواشناسی را بررسی کن و دوباره تلاش کن.</p><button class="btn btn-primary" id="mzn-weather-retry">تلاش دوباره</button></div>';var retry=box.querySelector('#mzn-weather-retry');if(retry)retry.onclick=function(){if(last)fetchWeather(last.lat,last.lon,true);};console.warn('Mizan weather error',err);});}
    function resolvePlace(lat,lon){
      var url='https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+encodeURIComponent(lat)+'&longitude='+encodeURIComponent(lon)+'&localityLanguage=fa';
      fetch(url,{cache:'no-store'}).then(function(r){if(!r.ok)throw Error('reverse_geocode_'+r.status);return r.json();}).then(function(p){
        var local=p.locality||p.city||p.localityInfo&&p.localityInfo.administrative&&p.localityInfo.administrative[0]&&p.localityInfo.administrative[0].name||'',province=p.principalSubdivision||'',country=p.countryName||'';
        weatherLastPlace=[local,province,country].filter(Boolean).filter(function(x,i,a){return a.indexOf(x)===i;}).join('، ')||'منطقه فعلی';
        var accuracy=weatherLastCoords&&weatherLastCoords.accuracy?' · دقت GPS حدود ±'+Math.round(weatherLastCoords.accuracy)+' متر':'';
        document.querySelectorAll('[data-mzn-location-label]').forEach(function(n){n.textContent='📍 '+weatherLastPlace+accuracy;});
      }).catch(function(err){console.warn('Mizan reverse geocoding unavailable',err);});
    }
    function startLiveLocation(force){
      if(!navigator.geolocation){box.innerHTML='<div class="mzn-weather-empty"><p>مرورگر موقعیت مکانی را پشتیبانی نمی‌کند.</p></div>';return;}
      try{if(localStorage.getItem('mizan-location-denied-v1')==='1'&&!force){box.innerHTML='<div class="mzn-weather-empty"><span>📍</span><h3>دسترسی موقعیت مکانی غیرفعال است</h3><p>برای فعال‌سازی، دسترسی Location را در تنظیمات Safari روشن کن.</p><button class="btn btn-primary" id="mzn-weather-again">تلاش دوباره</button></div>';var retry=box.querySelector('#mzn-weather-again');if(retry)retry.onclick=function(){startLiveLocation(true);};return;}}catch(err){}
      var listener=function(coords){if(!box.isConnected)return;fetchWeather(coords.latitude,coords.longitude);if(!weatherLastPlace)resolvePlace(coords.latitude,coords.longitude);};
      weatherListeners=weatherListeners.filter(function(fn){return fn._box&&fn._box.isConnected;});
      listener._box=box;weatherListeners.push(listener);
      if(weatherLastCoords){last=weatherLastCoords;listener(weatherLastCoords);}
      if(weatherWatchId!==null)return;
      try{localStorage.setItem('mizan-location-requested-v1','1');}catch(err){}
      weatherWatchId=navigator.geolocation.watchPosition(function(pos){
        var coords={latitude:pos.coords.latitude,longitude:pos.coords.longitude,accuracy:pos.coords.accuracy};
        var old=weatherLastCoords,dist=old?Math.sqrt(Math.pow((coords.latitude-old.latitude)*111,2)+Math.pow((coords.longitude-old.longitude)*111*Math.cos(coords.latitude*Math.PI/180),2)):999;
        var shouldRefresh=!old||dist>=.35||Date.now()-weatherLastRefresh>10*60*1000;
        weatherLastCoords=coords;
        try{localStorage.setItem('mizan-location-granted-v1','1');localStorage.removeItem('mizan-location-denied-v1');}catch(err){}
        if(shouldRefresh){weatherLastRefresh=Date.now();weatherListeners=weatherListeners.filter(function(fn){return fn._box&&fn._box.isConnected;});weatherListeners.forEach(function(fn){fn(coords);});}
        if(!weatherLastPlace||dist>=.8)resolvePlace(coords.latitude,coords.longitude);
      },function(err){
        weatherWatchId=null;weatherWatchError=err;
        if(err&&err.code===1){try{localStorage.setItem('mizan-location-denied-v1','1');}catch(e){}}
        box.innerHTML='<div class="mzn-weather-empty"><span>📍</span><h3>دسترسی به موقعیت فعلی ممکن نشد</h3><p>'+(err&&err.code===1?'اجازه Location را در تنظیمات Safari برای این سایت فعال کن.':'اتصال موقعیت‌یابی را بررسی کن و دوباره تلاش کن.')+'</p><button class="btn btn-primary" id="mzn-weather-again">تلاش دوباره</button></div>';
        var again=box.querySelector('#mzn-weather-again');if(again)again.onclick=function(){startLiveLocation(true);};
      },{enableHighAccuracy:true,maximumAge:30000,timeout:20000});
      if(weatherRefreshTimer===null)weatherRefreshTimer=window.setInterval(function(){if(!weatherLastCoords)return;weatherLastRefresh=Date.now();weatherListeners=weatherListeners.filter(function(fn){return fn._box&&fn._box.isConnected;});weatherListeners.forEach(function(fn){fn(weatherLastCoords);});},10*60*1000);
    }
    if(locBtn)locBtn.onclick=function(){startLiveLocation(true);};startLiveLocation(false);return root;}
  function installNumericKeypads(){function prepare(input){if(!input||input.dataset.mznNumericReady)return;if(input.type==='number'||input.dataset.numeric==='true'||input.classList.contains('money-input')){input.dataset.mznNumericReady='1';input.setAttribute('inputmode','decimal');input.setAttribute('pattern','[0-9]*');input.setAttribute('lang','en');input.setAttribute('dir','ltr');input.style.textAlign='left';}}document.querySelectorAll('input[type="number"],input[data-numeric="true"],input.money-input').forEach(prepare);new MutationObserver(function(records){records.forEach(function(r){r.addedNodes.forEach(function(n){if(n.nodeType!==1)return;if(n.matches&&n.matches('input'))prepare(n);if(n.querySelectorAll)n.querySelectorAll('input[type="number"],input[data-numeric="true"],input.money-input').forEach(prepare);});});}).observe(document.body,{childList:true,subtree:true});document.addEventListener('focusin',function(ev){prepare(ev.target);});}

  function installSeasonalThemes(){if(window.__mizanSeasonalInstalled)return;window.__mizanSeasonalInstalled=true;function parts(date,zone,opts){var out={};new Intl.DateTimeFormat('en-US',Object.assign({timeZone:zone},opts)).formatToParts(date).forEach(function(p){if(p.type!=='literal')out[p.type]=p.value;});return out;}function apply(){var now=new Date(),g=parts(now,'Asia/Tehran',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'}),month=Number(g.month),day=Number(g.day),hour=Number(g.hour),theme='';if(month===12&&((day===24&&hour>=18)||day===25||day===26||(day===27&&hour<18)))theme='christmas';try{var j=parts(now,'Asia/Tehran',{calendar:'persian',year:'numeric',month:'numeric',day:'numeric'});if(Number(j.month)===1&&Number(j.day)>=1&&Number(j.day)<=10)theme='nowruz';}catch(err){}var docs=[document];try{if(window.parent&&window.parent!==window&&window.parent.document!==document)docs.push(window.parent.document);}catch(err){}docs.forEach(function(doc){var root=doc.documentElement;if(!root)return;root.classList.remove('mzn-theme-christmas','mzn-theme-nowruz');if(theme)root.classList.add('mzn-theme-'+theme);var meta=doc.querySelector('meta[name="theme-color"]');if(meta&&!root.hasAttribute('data-palette'))meta.setAttribute('content',theme==='christmas'?'#173b32':theme==='nowruz'?'#2f8058':'#236b4d');});}apply();window.__mizanSeasonalTimer=window.setInterval(apply,60000);}

  function installSeasonalDecorations(){
    if(window.__mizanSeasonalDecorationsInstalled)return;
    window.__mizanSeasonalDecorationsInstalled=true;
    var css='#mzn-seasonal-greeting{position:fixed;left:50%;bottom:calc(82px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147482001;display:flex;align-items:center;gap:10px;max-width:min(92vw,520px);padding:10px 15px;border:1px solid rgba(255,255,255,.28);border-radius:18px;box-shadow:0 12px 35px rgba(0,0,0,.18);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);font-family:inherit;font-size:13px;font-weight:700;line-height:1.7;direction:rtl;text-align:center;pointer-events:none;animation:mznSeasonGreetingIn .65s cubic-bezier(.2,.8,.2,1) both}#mzn-seasonal-greeting .mzn-seasonal-main{display:flex;flex-direction:column;gap:2px}#mzn-seasonal-greeting small{font-size:10px;font-weight:500;opacity:.86}#mzn-seasonal-greeting .mzn-seasonal-symbol{font-size:27px;line-height:1;filter:drop-shadow(0 3px 5px rgba(0,0,0,.18))}#mzn-seasonal-greeting.mzn-seasonal-christmas .mzn-seasonal-symbol:first-child{animation:mznTreeSway 3s ease-in-out infinite;transform-origin:bottom center}#mzn-seasonal-greeting.mzn-seasonal-nowruz .mzn-seasonal-symbol:first-child{animation:mznBloom 4s ease-in-out infinite;transform-origin:bottom center}#mzn-seasonal-greeting .mzn-seasonal-items{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 8px;font-size:10px;font-weight:600;opacity:.95}#mzn-seasonal-greeting.mzn-seasonal-christmas{color:#fff;background:linear-gradient(120deg,rgba(24,73,53,.96),rgba(145,43,53,.96));border-color:rgba(255,255,255,.22)}#mzn-seasonal-greeting.mzn-seasonal-nowruz{color:#234c35;background:linear-gradient(120deg,rgba(247,251,232,.97),rgba(218,239,203,.97));border-color:rgba(94,151,87,.35)}#mzn-seasonal-greeting:after{content:"✦  ❄  ✦";position:absolute;top:-11px;left:14px;font-size:12px;opacity:.8;animation:mznSeasonSparkle 2.8s ease-in-out infinite}#mzn-seasonal-greeting.mzn-seasonal-nowruz:after{content:"✿  🌸  ✿";animation:mznSeasonPetal 3.8s ease-in-out infinite}@keyframes mznSeasonGreetingIn{from{opacity:0;translate:0 12px}to{opacity:1;translate:0 0}}@keyframes mznTreeSway{0%,100%{transform:rotate(-3deg) translateY(0)}50%{transform:rotate(3deg) translateY(-3px)}}@keyframes mznBloom{0%,100%{transform:scale(.96) rotate(-4deg)}50%{transform:scale(1.08) rotate(4deg)}}@keyframes mznSeasonSparkle{50%{transform:translateY(-5px) rotate(12deg);opacity:1}}@keyframes mznSeasonPetal{50%{transform:translateY(-6px) rotate(-8deg);opacity:1}}@media(max-width:430px){#mzn-seasonal-greeting{bottom:calc(76px + env(safe-area-inset-bottom,0px));max-width:94vw;padding:8px 11px;font-size:12px}#mzn-seasonal-greeting .mzn-seasonal-items{font-size:9px;gap:2px 6px}}@media(prefers-reduced-motion:reduce){#mzn-seasonal-greeting,#mzn-seasonal-greeting:after{animation:none!important}}';
    function getDocs(){return [document];}
    function sync(doc){
      if(!doc||!doc.documentElement||!doc.body)return;
      var root=doc.documentElement,theme=root.classList.contains('mzn-theme-nowruz')?'nowruz':root.classList.contains('mzn-theme-christmas')?'christmas':'';
      var banner=doc.getElementById('mzn-seasonal-greeting');
      if(!theme){if(banner)banner.remove();return;}
      if(!banner){banner=doc.createElement('aside');banner.id='mzn-seasonal-greeting';banner.setAttribute('role','status');banner.setAttribute('aria-live','polite');doc.body.appendChild(banner);}
      banner.className='mzn-seasonal-'+theme;
      if(theme==='christmas'){
        banner.innerHTML='<span class="mzn-seasonal-symbol" aria-hidden="true">🎄</span><span class="mzn-seasonal-main"><strong>کریسمس مبارک! 🎅🏻</strong><small>امیدواریم روزهات پر از آرامش، لبخند و اتفاق‌های خوب باشه.</small></span><span class="mzn-seasonal-symbol" aria-hidden="true">🎁</span>';
      }else{
        banner.innerHTML='<span class="mzn-seasonal-symbol" aria-hidden="true">🌷</span><span class="mzn-seasonal-main"><strong>نوروز پیروز! 🌱</strong><small>سال نو، شروعی تازه برای روزهایی روشن‌تر.</small><span class="mzn-seasonal-items"><span>🌱 سبزه</span><span>🍎 سیب</span><span>🧄 سیر</span><span>🌿 سنجد</span><span>🍯 سمنو</span><span>🟥 سماق</span><span>🍶 سرکه</span></span></span><span class="mzn-seasonal-symbol" aria-hidden="true">🐟</span>';
      }
    }
    getDocs().forEach(function(doc){if(!doc.getElementById('mzn-seasonal-decor-style')){var style=doc.createElement('style');style.id='mzn-seasonal-decor-style';style.textContent=css;(doc.head||doc.documentElement).appendChild(style);}sync(doc);});
    window.__mizanSeasonalDecorTimer=window.setInterval(function(){getDocs().forEach(sync);},60000);
  }

  function renderMore() {
    var items = [
      ['today', 'امروز و ثبت سریع', Icons.home, 'ساعت کار، فروش و ثبت روزانه'],
      ['months', 'ماه‌ها و گزارش حقوق', Icons.grid, 'گزارش ماهانه و سوابق'],
      ['amir-hours', 'محاسبه ساعت کاری امیر', Icons.clock, ''],
      ['reminders', 'یادآوری‌های قبلی', Icons.bell, 'یادآورهای فعلی سایت'],
      ['reminders-db', 'یادآور هوشمند مالی', Icons.bellRing, 'سررسیدهای ابری و اعلان‌ها'],
      ['calendar', 'تقویم مالی شمسی', Icons.calendar, 'نمایش تمام سررسیدها'],
      ['compare', 'مقایسه ماهانه', Icons.activity, 'مقایسه درآمد، هزینه و عملکرد ماه‌ها'],
      ['behavior', 'هشدار رفتار مالی', Icons.alert, 'تشخیص تغییرات غیرعادی درآمد و هزینه'],
      ['weather', 'آب‌وهوای منطقه', Icons.cloud, 'آب‌وهوای محل فعلی با اجازه موقعیت مکانی'],
      ['records', 'سوابق', Icons.activity, 'تاریخچه ثبت‌ها'],
      ['achievements', 'دستاوردها و اهداف', Icons.target, 'پیشرفت هدف و تبریک تکمیل'],
      ['settings', 'تنظیمات', Icons.settings, 'ظاهر و پشتیبان‌گیری']
    ];
    if (Perms.isAdmin()) { items.push(['users', 'مدیریت کاربران', Icons.users, 'مدیریت دسترسی']); items.push(['audit', 'گزارش فعالیت', Icons.shield, 'تاریخچه تغییرات']); }
    var root = el('mzn-page mzn-more', head('بیشتر', 'همه بخش‌های میزان در یک جا'));
    root.innerHTML += '<div class="mzn-more-grid">' + items.map(function (x) {
      return '<button type="button" class="mzn-more-item" data-page="' + x[0] + '"><span>' + x[2] + '</span><b>' + h(x[1]) + '</b><small>' + h(x[3]) + '</small>' + Icons.chevronLeft + '</button>';
    }).join('') + '</div>';
    root.querySelectorAll('[data-page]').forEach(function (b) { b.onclick = function () { App.navigate(b.dataset.page); }; });
    return root;
  }

  function renderAmirHours() {
    var root=el('mzn-page mzn-amir-hours',''),u=window.Auth&&Auth.getUser?Auth.getUser():null;
    var storageKey='mizan-amir-time-v1:'+encodeURIComponent(u&&u.username?String(u.username):'default');
    var state={months:{}},today=Jalali.today(),year=today[0],month=today[1],day=today[2];
    var cloudClient=null,cloudUserId=null,cloudStatus='local',cloudTimer=null,destroyed=false;
    function fa(v){return String(v==null?'':v).replace(/[0-9]/g,function(d){return'۰۱۲۳۴۵۶۷۸۹'[+d];});}
    function norm(v){return String(v==null?'':v).replace(/[۰-۹٠-٩]/g,function(ch){var p='۰۱۲۳۴۵۶۷۸۹'.indexOf(ch);return String(p>=0?p:'٠١٢٣٤٥٦٧٨٩'.indexOf(ch));}).replace(/\D/g,'').slice(0,2);}
    function dur(v){var n=Math.trunc(Number(v)||0),s=n<0?'−':'';n=Math.abs(n);return s+fa(Math.floor(n/60))+' ساعت و '+fa(n%60)+' دقیقه';}
    function clock(hh,mm){return hh===''||mm===''||hh==null||mm==null?'—':fa(String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0'));}
    function key(y,m){return y+'-'+String(m).padStart(2,'0');}
    function title(y,m){return Jalali.MONTHS[m-1].fa+' '+fa(y);}
    function rec(y,m){var k=key(y,m);if(!state.months[k])state.months[k]={year:y,month:m,days:{},finalized:false,finalizedAt:null,updatedAt:new Date().toISOString()};if(!state.months[k].days)state.months[k].days={};return state.months[k];}
    function entryFor(d){var x=rec(year,month).days[String(d)]||{};return{entryHour:x.entryHour==null?'':String(x.entryHour),entryMinute:x.entryMinute==null?'':String(x.entryMinute),exitHour:x.exitHour==null?'21':String(x.exitHour),exitMinute:x.exitMinute==null?'00':String(x.exitMinute),countLate:x.countLate!==false};}
    function read(){try{var x=JSON.parse(localStorage.getItem(storageKey)||'null');if(x&&x.months)state=x;}catch(e){console.warn('AMIR TIME restore failed',e);}}
    function save(){try{localStorage.setItem(storageKey,JSON.stringify(state));return true;}catch(e){cloudStatus='error';return false;}}
    function calc(x){var fs=['entryHour','entryMinute','exitHour','exitMinute'];for(var i=0;i<fs.length;i++){var v=x[fs[i]];if(v===''||v==null)return{valid:false,reason:'ساعت ورود و خروج را کامل وارد کن.'};if(!/^\d{1,2}$/.test(String(v)))return{valid:false,reason:'فقط عدد معتبر وارد کن.'};}
      var ih=+x.entryHour,im=+x.entryMinute,oh=+x.exitHour,om=+x.exitMinute;
      if(ih>23||ih<0||oh>23||oh<0)return{valid:false,reason:'ساعت باید بین ۰۰ تا ۲۳ باشد.'};
      if(im>59||im<0||om>59||om<0)return{valid:false,reason:'دقیقه باید بین ۰۰ تا ۵۹ باشد.'};
      var a=ih*60+im,b=oh*60+om;if(b<=a)return{valid:false,reason:'ساعت خروج باید بعد از ساعت ورود باشد.'};
      var gross=b-a,deficit=x.countLate!==false&&a>555?(a-540)*2:0;return{valid:true,gross:gross,deficit:deficit,net:gross-deficit};}
    function totals(r){var t={gross:0,deficit:0,net:0,validDays:0};for(var d=1;d<=Jalali.daysInMonth(r.year,r.month);d++){var x=r.days[String(d)]||{},z=calc({entryHour:x.entryHour==null?'':String(x.entryHour),entryMinute:x.entryMinute==null?'':String(x.entryMinute),exitHour:x.exitHour==null?'21':String(x.exitHour),exitMinute:x.exitMinute==null?'00':String(x.exitMinute),countLate:x.countLate!==false});if(z.valid){t.gross+=z.gross;t.deficit+=z.deficit;t.net+=z.net;t.validDays++;}}return t;}
    function status(d){var x=entryFor(d),z=calc(x);return z.valid?'valid':(x.entryHour!==''||x.entryMinute!==''||x.exitHour!=='21'||x.exitMinute!=='00'||!x.countLate?'partial':'empty');}
    function cloudLabel(){var b=root.querySelector('#amr-cloud-state');if(!b)return;b.textContent=cloudStatus==='synced'?'همگام با دیتابیس':cloudStatus==='saving'?'در حال همگام‌سازی':cloudStatus==='error'?'ذخیره محلی فعال':'ذخیره روی همین دستگاه';b.className='amr-cloud-state '+cloudStatus;}
    function row(r){var t=totals(r);return{user_id:cloudUserId,jalali_year:r.year,jalali_month:r.month,daily_entries:r.days||{},gross_minutes:t.gross,deficit_minutes:t.deficit,net_minutes:t.net,is_finalized:!!r.finalized,finalized_at:r.finalizedAt||null,updated_at:r.updatedAt||new Date().toISOString()};}
    async function cloudSave(r){if(!cloudClient||!cloudUserId)return false;try{cloudStatus='saving';cloudLabel();var q=await cloudClient.from('amir_time_months').upsert(row(r),{onConflict:'user_id,jalali_year,jalali_month'});if(q.error)throw q.error;cloudStatus='synced';cloudLabel();return true;}catch(e){cloudStatus='error';cloudLabel();console.warn('AMIR TIME cloud save failed',e);return false;}}
    function queueCloud(r){if(!cloudClient||!cloudUserId)return;if(cloudTimer)clearTimeout(cloudTimer);cloudTimer=setTimeout(function(){cloudSave(r);},700);}
    async function cloudLoad(){try{var s=await session();if(!s.user){cloudStatus='local';cloudLabel();return;}cloudClient=s.client;cloudUserId=s.user.id;var q=await cloudClient.from('amir_time_months').select('*').eq('user_id',cloudUserId).order('jalali_year',{ascending:false}).order('jalali_month',{ascending:false});if(q.error)throw q.error;var sync=[],remoteKeys={};(q.data||[]).forEach(function(x){var k=key(+x.jalali_year,+x.jalali_month),local=state.months[k],remote={year:+x.jalali_year,month:+x.jalali_month,days:x.daily_entries||{},finalized:!!x.is_finalized,finalizedAt:x.finalized_at||null,updatedAt:x.updated_at||null};remoteKeys[k]=true;if(!local){state.months[k]=remote;}else if(local.finalized&&!remote.finalized){sync.push(local);}else if(remote.finalized||String(remote.updatedAt||'')>=String(local.updatedAt||'')){state.months[k]=remote;}else{sync.push(local);}});Object.keys(state.months).forEach(function(k){var local=state.months[k];if(!remoteKeys[k]&&local&&(local.finalized||Object.keys(local.days||{}).length))sync.push(local);});save();cloudStatus='synced';cloudLabel();if(!destroyed&&root.isConnected)render();sync.forEach(queueCloud);}catch(e){cloudStatus='error';cloudLabel();console.warn('AMIR TIME cloud restore failed',e);}}
    function stat(label,value,cls){return'<div class="amr-daily-stat '+cls+'"><small>'+label+'</small><strong>'+value+'</strong></div>';}
    function report(r){var a=['AMIR TIME | گزارش ماهانه '+title(r.year,r.month),''];for(var d=1;d<=Jalali.daysInMonth(r.year,r.month);d++){var x=r.days[String(d)]||{},v={entryHour:x.entryHour==null?'':String(x.entryHour),entryMinute:x.entryMinute==null?'':String(x.entryMinute),exitHour:x.exitHour==null?'21':String(x.exitHour),exitMinute:x.exitMinute==null?'00':String(x.exitMinute),countLate:x.countLate!==false},z=calc(v);a.push('روز '+fa(d)+' | ورود: '+clock(v.entryHour,v.entryMinute)+' | خروج: '+clock(v.exitHour,v.exitMinute)+' | کارکرد واقعی: '+(z.valid?dur(z.gross):'—')+' | کسری: '+(z.valid?dur(z.deficit):'—')+' | کارکرد خالص: '+(z.valid?dur(z.net):'—')+(v.countLate?'':' | محاسبه کسری: خاموش'));}var t=totals(r);a.push('','مجموع کارکرد قبل از کسری: '+dur(t.gross),'مجموع کسری تأخیر: '+dur(t.deficit),'مجموع کارکرد بعد از کسری: '+dur(t.net));return a.join('\n');}
    function render(){if(destroyed)return;var r=rec(year,month),n=Jalali.daysInMonth(year,month);if(day>n)day=n;var x=entryFor(day),z=calc(x),t=totals(r),off=Jalali.weekday(year,month,1),grid=['ش','ی','د','س','چ','پ','ج'].map(function(w){return'<span class="amr-weekday">'+w+'</span>';}).join('');for(var i=0;i<off;i++)grid+='<span class="amr-day-gap"></span>';for(var d=1;d<=n;d++){var st=status(d);grid+='<button type="button" class="amr-day '+(d===day?'selected ':'')+(st==='valid'?'has-data':st==='partial'?'has-partial':'')+'" data-amr-day="'+d+'"><span>'+fa(d)+'</span><i></i></button>';}
      var archives=Object.keys(state.months).map(function(k){return state.months[k];}).filter(function(m){return m&&m.finalized;}).sort(function(a,b){return b.year-a.year||b.month-a.month;});
      var archive=archives.length?archives.map(function(m){var v=totals(m);return'<button type="button" class="amr-archive-row" data-amr-archive="'+key(m.year,m.month)+'"><span class="amr-archive-name">'+h(title(m.year,m.month))+'</span><span><small>ناخالص</small><b>'+dur(v.gross)+'</b></span><span><small>کسری</small><b class="amr-red-text">'+dur(v.deficit)+'</b></span><span><small>خالص</small><b class="amr-green-text">'+dur(v.net)+'</b></span><i>'+Icons.chevronLeft+'</i></button>';}).join(''):'<div class="amr-empty-archive">هنوز هیچ ماهی ثبت نهایی نشده است.</div>';
      var locked=!!r.finalized;
      root.innerHTML=head('AMIR TIME','محاسبه ساعت کاری و کسری تأخیر')+'<div class="amr-shell">'+
      '<div class="amr-toolbar"><button type="button" id="amr-prev" class="amr-month-arrow" aria-label="ماه قبل">'+Icons.chevronRight+'</button><div class="amr-month-title"><small>ماه شمسی</small><strong>'+h(title(year,month))+'</strong>'+(locked?'<em>ثبت نهایی شده</em>':'')+'</div><button type="button" id="amr-next" class="amr-month-arrow" aria-label="ماه بعد">'+Icons.chevronLeft+'</button></div>'+
      '<div class="amr-calendar-grid">'+grid+'</div><section class="amr-day-panel"><div class="amr-panel-heading"><div><small>اطلاعات روز انتخاب‌شده</small><h3>روز '+fa(day)+'</h3></div><span class="amr-day-date">'+fa(year+'/'+String(month).padStart(2,'0')+'/'+String(day).padStart(2,'0'))+'</span></div>'+
      (locked?'<div class="amr-locked-note">این ماه ثبت نهایی شده و اطلاعات آن فقط قابل مشاهده است.</div>':'')+
      '<div class="amr-input-grid"><div class="amr-time-field"><label>ساعت ورود</label><div class="amr-time-inputs"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="ساعت" aria-label="ساعت ورود" data-amr-field="entryHour" value="'+h(fa(x.entryHour))+'"'+(locked?' disabled':'')+'><b>:</b><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="دقیقه" aria-label="دقیقه ورود" data-amr-field="entryMinute" value="'+h(fa(x.entryMinute))+'"'+(locked?' disabled':'')+'></div></div>'+
      '<div class="amr-time-field"><label>ساعت خروج</label><div class="amr-time-inputs"><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="ساعت" aria-label="ساعت خروج" data-amr-field="exitHour" value="'+h(fa(x.exitHour))+'"'+(locked?' disabled':'')+'><b>:</b><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="دقیقه" aria-label="دقیقه خروج" data-amr-field="exitMinute" value="'+h(fa(x.exitMinute))+'"'+(locked?' disabled':'')+'></div></div></div>'+
      '<label class="amr-late-toggle"><span><b>محاسبه کسری تأخیر</b><small>ورود بعد از ۰۹:۱۵ با ضریب دو محاسبه می‌شود.</small></span><input type="checkbox" data-amr-late'+(x.countLate?' checked':'')+(locked?' disabled':'')+'><i></i><strong>'+(x.countLate?'بله':'خیر')+'</strong></label>'+
      '<div id="amr-validation" class="amr-validation '+(z.valid?'ok':'invalid')+'">'+(z.valid?'اطلاعات این روز معتبر است.':h(z.reason))+'</div><div class="amr-daily-stats" id="amr-daily-stats">'+stat('کارکرد واقعی',z.valid?dur(z.gross):'—','neutral')+stat('کسری تأخیر',z.valid?dur(z.deficit):'—','red')+stat('کارکرد خالص',z.valid?dur(z.net):'—','green')+'</div></section>'+
      '<section class="amr-month-summary"><div class="amr-section-title"><h3>گزارش ماهانه</h3><small>'+fa(t.validDays)+' روز معتبر</small></div><div class="amr-summary-grid"><div class="amr-summary-card neutral"><small>مجموع کارکرد قبل از کسری</small><strong data-amr-total="gross">'+dur(t.gross)+'</strong></div><div class="amr-summary-card red"><small>مجموع کسری تأخیر</small><strong data-amr-total="deficit">'+dur(t.deficit)+'</strong></div><div class="amr-summary-card green"><small>مجموع کارکرد بعد از کسری</small><strong data-amr-total="net">'+dur(t.net)+'</strong></div></div></section>'+
      '<div class="amr-actions"><button type="button" class="amr-action primary" id="amr-copy">'+Icons.fileText+'<span>کپی گزارش ماهانه</span></button>'+(locked?'':'<button type="button" class="amr-action soft" id="amr-clear">پاک‌کردن اطلاعات ماه</button><button type="button" class="amr-action finalize" id="amr-finalize">ثبت نهایی ماه</button>')+'</div>'+
      '<div class="amr-save-line"><span id="amr-cloud-state" class="amr-cloud-state '+cloudStatus+'">'+(cloudStatus==='synced'?'همگام با دیتابیس':cloudStatus==='saving'?'در حال همگام‌سازی':cloudStatus==='error'?'ذخیره محلی فعال':'ذخیره روی همین دستگاه')+'</span><small>اطلاعات روزها به‌صورت مستقل ذخیره می‌شوند.</small></div>'+
      '<section class="amr-archive"><div class="amr-section-title"><h3>سوابق ماه‌های ثبت نهایی‌شده</h3><small>فقط نمایشی</small></div>'+archive+'</section></div>';cloudLabel();}
    function refreshLive(){var r=rec(year,month),x=entryFor(day),z=calc(x),t=totals(r),box=root.querySelector('#amr-daily-stats');if(box)box.innerHTML=stat('کارکرد واقعی',z.valid?dur(z.gross):'—','neutral')+stat('کسری تأخیر',z.valid?dur(z.deficit):'—','red')+stat('کارکرد خالص',z.valid?dur(z.net):'—','green');var v=root.querySelector('#amr-validation');if(v){v.className='amr-validation '+(z.valid?'ok':'invalid');v.textContent=z.valid?'اطلاعات این روز معتبر است.':z.reason;}['gross','deficit','net'].forEach(function(k){var e=root.querySelector('[data-amr-total="'+k+'"]');if(e)e.textContent=dur(t[k]);});var small=root.querySelector('.amr-month-summary .amr-section-title small');if(small)small.textContent=fa(t.validDays)+' روز معتبر';root.querySelectorAll('[data-amr-day]').forEach(function(b){var s=status(+b.getAttribute('data-amr-day'));b.classList.toggle('has-data',s==='valid');b.classList.toggle('has-partial',s==='partial');});}
    function target(){var r=rec(year,month);if(!r.days[String(day)])r.days[String(day)]={entryHour:'',entryMinute:'',exitHour:'21',exitMinute:'00',countLate:true};return r.days[String(day)];}
    async function copy(){try{var text=report(rec(year,month));if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(text);else{var a=document.createElement('textarea');a.value=text;a.style.position='fixed';a.style.opacity='0';document.body.appendChild(a);a.select();var ok=document.execCommand('copy');a.remove();if(!ok)throw new Error('copy failed');}notify('گزارش کامل ماه کپی شد.');}catch(e){notify('کپی گزارش انجام نشد؛ دوباره تلاش کن.');}}
    async function finalize(){var r=rec(year,month),t=totals(r);if(r.finalized)return;if(!t.validDays){notify('برای ثبت نهایی، حداقل یک روز معتبر ثبت کن.');return;}if(!confirm('بعد از ثبت نهایی، اطلاعات این ماه فقط نمایشی می‌شود و امکان ویرایش ندارد. ادامه می‌دهی؟'))return;r.finalized=true;r.finalizedAt=new Date().toISOString();r.updatedAt=r.finalizedAt;r.finalTotals=t;save();render();var ok=await cloudSave(r);notify(ok?'ماه با موفقیت ثبت نهایی و در دیتابیس ذخیره شد.':'ماه ثبت نهایی شد و روی همین دستگاه ذخیره شد. برای همگام‌سازی ابری، نشست دیتابیس باید فعال باشد.');render();}
    async function clear(){var r=rec(year,month);if(r.finalized)return;if(!confirm('تمام اطلاعات این ماه پاک شود؟ این کار قابل بازگشت نیست.'))return;delete state.months[key(year,month)];save();if(cloudClient&&cloudUserId){try{var q=await cloudClient.from('amir_time_months').delete().eq('user_id',cloudUserId).eq('jalali_year',year).eq('jalali_month',month);if(q.error)throw q.error;}catch(e){cloudStatus='error';}}rec(year,month);day=Math.min(today[2],Jalali.daysInMonth(year,month));render();notify('اطلاعات این ماه پاک شد.');}
    root.addEventListener('input',function(e){var a=e.target;if(!a.matches||!a.matches('[data-amr-field]'))return;var v=norm(a.value);if(a.value!==v)a.value=v;if(rec(year,month).finalized)return;var x=target();x[a.getAttribute('data-amr-field')]=v;var r=rec(year,month);r.updatedAt=new Date().toISOString();save();refreshLive();queueCloud(r);});
    root.addEventListener('change',function(e){var a=e.target;if(!a.matches||!a.matches('[data-amr-late]')||rec(year,month).finalized)return;var x=target();x.countLate=!!a.checked;var b=a.parentNode.querySelector('strong');if(b)b.textContent=x.countLate?'بله':'خیر';var r=rec(year,month);r.updatedAt=new Date().toISOString();save();refreshLive();queueCloud(r);});
    root.addEventListener('click',function(e){var d=e.target.closest&&e.target.closest('[data-amr-day]');if(d){day=+d.getAttribute('data-amr-day');render();return;}var a=e.target.closest&&e.target.closest('[data-amr-archive]');if(a){var p=a.getAttribute('data-amr-archive').split('-');year=+p[0];month=+p[1];day=1;render();return;}var b=e.target.closest&&e.target.closest('button[id]');if(!b)return;if(b.id==='amr-prev'||b.id==='amr-next'){month+=b.id==='amr-prev'?-1:1;if(month<1){month=12;year--;}if(month>12){month=1;year++;}day=Math.min(day,Jalali.daysInMonth(year,month));rec(year,month);render();}else if(b.id==='amr-copy')copy();else if(b.id==='amr-clear')clear();else if(b.id==='amr-finalize')finalize();});
    if(!document.getElementById('mzn-amir-time-style')){var st=document.createElement('style');st.id='mzn-amir-time-style';st.textContent='.mzn-amir-hours{direction:rtl}.mzn-amir-hours .amr-shell{display:grid;gap:14px}.mzn-amir-hours .amr-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px 15px;border:1px solid var(--border,rgba(120,140,125,.18));border-radius:19px;background:var(--card,rgba(255,255,255,.72));box-shadow:0 8px 22px rgba(20,40,28,.05)}.mzn-amir-hours .amr-month-arrow{width:39px;height:39px;border:1px solid var(--border,rgba(120,140,125,.18));border-radius:13px;background:var(--bg,rgba(120,140,125,.08));color:var(--tx,#24352b);display:grid;place-items:center}.mzn-amir-hours .amr-month-arrow svg{width:18px;height:18px}.mzn-amir-hours .amr-month-title{display:grid;text-align:center;gap:3px}.mzn-amir-hours .amr-month-title small,.mzn-amir-hours .amr-panel-heading small{font-size:11px;color:var(--txs,#718078)}.mzn-amir-hours .amr-month-title strong{font-size:18px;color:var(--tx,#24352b)}.mzn-amir-hours .amr-month-title em{font-size:10px;font-style:normal;color:var(--pri,#236b4d)}.mzn-amir-hours .amr-calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px;padding:13px;border:1px solid var(--border,rgba(120,140,125,.18));border-radius:19px;background:var(--card,rgba(255,255,255,.72))}.mzn-amir-hours .amr-weekday{display:grid;place-items:center;color:var(--txs,#718078);font-size:11px;min-height:24px}.mzn-amir-hours .amr-day-gap{min-height:42px}.mzn-amir-hours .amr-day{position:relative;min-width:0;min-height:42px;border:1px solid var(--border,rgba(120,140,125,.13));border-radius:12px;background:var(--bg,rgba(120,140,125,.06));color:var(--tx,#24352b);font:inherit;font-size:13px;display:grid;place-items:center;transition:background .18s ease,border-color .18s ease,transform .18s ease}.mzn-amir-hours .amr-day:active{transform:scale(.94)}.mzn-amir-hours .amr-day i{position:absolute;bottom:5px;width:4px;height:4px;border-radius:50%;background:transparent}.mzn-amir-hours .amr-day.has-data i{background:var(--pri,#2b8a5e)}.mzn-amir-hours .amr-day.has-partial i{background:#d69b36}.mzn-amir-hours .amr-day.selected{background:var(--pri,#236b4d);border-color:var(--pri,#236b4d);color:#fff;box-shadow:0 6px 16px rgba(35,107,77,.18)}.mzn-amir-hours .amr-day.selected i{background:rgba(255,255,255,.85)}.mzn-amir-hours .amr-day-panel,.mzn-amir-hours .amr-month-summary,.mzn-amir-hours .amr-archive{padding:16px;border:1px solid var(--border,rgba(120,140,125,.18));border-radius:20px;background:var(--card,rgba(255,255,255,.72));box-shadow:0 8px 24px rgba(20,40,28,.045)}.mzn-amir-hours .amr-panel-heading,.mzn-amir-hours .amr-section-title{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}.mzn-amir-hours .amr-panel-heading h3,.mzn-amir-hours .amr-section-title h3{margin:3px 0 0;font-size:15px;color:var(--tx,#24352b)}.mzn-amir-hours .amr-day-date{font-size:11px;color:var(--txs,#718078);direction:ltr}.mzn-amir-hours .amr-input-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.mzn-amir-hours .amr-time-field{display:grid;gap:8px;min-width:0}.mzn-amir-hours .amr-time-field label{font-size:12px;font-weight:700;color:var(--tx,#24352b)}.mzn-amir-hours .amr-time-inputs{display:flex;align-items:center;justify-content:center;gap:7px;padding:9px 7px;border:1px solid var(--border,rgba(120,140,125,.2));border-radius:14px;background:var(--bg,rgba(120,140,125,.055))}.mzn-amir-hours .amr-time-inputs input{width:42px;min-width:0;padding:7px 2px;border:0;border-radius:8px;background:transparent;color:var(--tx,#24352b);text-align:center;font-family:inherit;font-size:19px;font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums;outline:none}.mzn-amir-hours .amr-time-inputs input::placeholder{font-size:9px;font-weight:500;color:var(--txs,#87928b)}.mzn-amir-hours .amr-time-inputs input:focus{background:var(--card,rgba(255,255,255,.7));box-shadow:0 0 0 2px var(--pri,#236b4d)}.mzn-amir-hours .amr-time-inputs input:disabled{opacity:.7}.mzn-amir-hours .amr-time-inputs b{color:var(--txs,#718078);font-size:18px}.mzn-amir-hours .amr-late-toggle{display:flex;align-items:center;gap:10px;margin-top:15px;padding:12px;border:1px solid var(--border,rgba(120,140,125,.16));border-radius:14px;background:var(--bg,rgba(120,140,125,.045));cursor:pointer}.mzn-amir-hours .amr-late-toggle>span{display:grid;gap:3px;flex:1}.mzn-amir-hours .amr-late-toggle b{font-size:12px;color:var(--tx,#24352b)}.mzn-amir-hours .amr-late-toggle small{font-size:10px;color:var(--txs,#718078);line-height:1.6}.mzn-amir-hours .amr-late-toggle input{position:absolute;opacity:0;width:1px;height:1px}.mzn-amir-hours .amr-late-toggle i{width:39px;height:22px;border-radius:20px;background:#a5ada7;position:relative;transition:background .2s ease;flex:0 0 auto}.mzn-amir-hours .amr-late-toggle i:after{content:\"\";position:absolute;top:3px;right:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .2s ease}.mzn-amir-hours .amr-late-toggle input:checked+i{background:var(--pri,#236b4d)}.mzn-amir-hours .amr-late-toggle input:checked+i:after{transform:translateX(-17px)}.mzn-amir-hours .amr-late-toggle>strong{font-size:11px;min-width:24px;color:var(--pri,#236b4d)}.mzn-amir-hours .amr-validation{margin-top:11px;padding:9px 11px;border-radius:11px;font-size:11px;line-height:1.6}.mzn-amir-hours .amr-validation.ok{background:rgba(43,138,94,.09);color:var(--pri,#236b4d)}.mzn-amir-hours .amr-validation.invalid{background:rgba(214,155,54,.09);color:var(--txs,#7b7565)}.mzn-amir-hours .amr-daily-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px}.mzn-amir-hours .amr-daily-stat{display:grid;gap:6px;min-width:0;padding:11px 9px;border-radius:13px;background:var(--bg,rgba(120,140,125,.06));border:1px solid var(--border,rgba(120,140,125,.12))}.mzn-amir-hours .amr-daily-stat small,.mzn-amir-hours .amr-summary-card small{font-size:10px;line-height:1.5;color:var(--txs,#718078)}.mzn-amir-hours .amr-daily-stat strong{font-size:12px;line-height:1.6;color:var(--tx,#24352b);overflow-wrap:anywhere}.mzn-amir-hours .amr-daily-stat.red strong,.mzn-amir-hours .amr-summary-card.red strong,.mzn-amir-hours .amr-red-text{color:#d64d4d}.mzn-amir-hours .amr-daily-stat.green strong,.mzn-amir-hours .amr-summary-card.green strong,.mzn-amir-hours .amr-green-text{color:var(--success,#2b8a5e)}.mzn-amir-hours .amr-summary-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.mzn-amir-hours .amr-summary-card{display:grid;gap:9px;min-width:0;padding:13px 11px;border-radius:14px;background:var(--bg,rgba(120,140,125,.055));border:1px solid var(--border,rgba(120,140,125,.12))}.mzn-amir-hours .amr-summary-card strong{font-size:13px;line-height:1.6;color:var(--tx,#24352b);overflow-wrap:anywhere}.mzn-amir-hours .amr-summary-card.red{background:rgba(214,77,77,.055);border-color:rgba(214,77,77,.16)}.mzn-amir-hours .amr-summary-card.green{background:rgba(43,138,94,.055);border-color:rgba(43,138,94,.16)}.mzn-amir-hours .amr-actions{display:flex;gap:8px;flex-wrap:wrap}.mzn-amir-hours .amr-action{min-height:43px;padding:10px 13px;border-radius:13px;border:1px solid var(--border,rgba(120,140,125,.18));font-family:inherit;font-size:12px;font-weight:600;background:var(--card,rgba(255,255,255,.7));color:var(--tx,#24352b);display:inline-flex;align-items:center;justify-content:center;gap:7px}.mzn-amir-hours .amr-action svg{width:16px;height:16px}.mzn-amir-hours .amr-action.primary,.mzn-amir-hours .amr-action.finalize{background:var(--pri,#236b4d);border-color:var(--pri,#236b4d);color:#fff}.mzn-amir-hours .amr-action.finalize{margin-inline-start:auto}.mzn-amir-hours .amr-action:active{transform:scale(.97)}.mzn-amir-hours .amr-save-line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.mzn-amir-hours .amr-save-line small{font-size:10px;color:var(--txs,#718078)}.mzn-amir-hours .amr-cloud-state{font-size:10px;padding:5px 9px;border-radius:30px;background:var(--bg,rgba(120,140,125,.08));color:var(--txs,#718078)}.mzn-amir-hours .amr-cloud-state.synced{color:var(--pri,#236b4d)}.mzn-amir-hours .amr-cloud-state.error{color:#d64d4d}.mzn-amir-hours .amr-archive{display:grid;gap:9px}.mzn-amir-hours .amr-archive .amr-section-title{margin-bottom:2px}.mzn-amir-hours .amr-archive .amr-section-title small{font-size:10px;color:var(--txs,#718078)}.mzn-amir-hours .amr-archive-row{display:grid;grid-template-columns:minmax(65px,1fr) repeat(3,minmax(0,1fr)) 14px;align-items:center;gap:8px;width:100%;padding:11px 8px;border:1px solid var(--border,rgba(120,140,125,.13));border-radius:12px;background:var(--bg,rgba(120,140,125,.045));color:var(--tx,#24352b);text-align:right;font:inherit}.mzn-amir-hours .amr-archive-row>span{display:grid;gap:4px;min-width:0}.mzn-amir-hours .amr-archive-row small{font-size:9px;color:var(--txs,#718078)}.mzn-amir-hours .amr-archive-row b{font-size:10px;line-height:1.5;overflow-wrap:anywhere}.mzn-amir-hours .amr-archive-row>i svg{width:14px;height:14px}.mzn-amir-hours .amr-empty-archive{padding:16px;text-align:center;font-size:11px;color:var(--txs,#718078);background:var(--bg,rgba(120,140,125,.04));border-radius:12px}.mzn-amir-hours .amr-locked-note{padding:9px 11px;margin-bottom:12px;border-radius:10px;background:rgba(43,138,94,.08);color:var(--success,#2b8a5e);font-size:11px}@media(max-width:520px){.mzn-amir-hours .amr-calendar-grid{gap:5px;padding:10px}.mzn-amir-hours .amr-day,.mzn-amir-hours .amr-day-gap{min-height:39px}.mzn-amir-hours .amr-input-grid{gap:8px}.mzn-amir-hours .amr-time-inputs{gap:4px}.mzn-amir-hours .amr-time-inputs input{width:36px;font-size:17px}.mzn-amir-hours .amr-daily-stats,.mzn-amir-hours .amr-summary-grid{gap:6px}.mzn-amir-hours .amr-daily-stat,.mzn-amir-hours .amr-summary-card{padding:10px 7px}.mzn-amir-hours .amr-daily-stat strong,.mzn-amir-hours .amr-summary-card strong{font-size:11px}.mzn-amir-hours .amr-archive-row{grid-template-columns:minmax(52px,.85fr) repeat(3,minmax(0,1fr)) 12px;gap:5px;padding:9px 6px}.mzn-amir-hours .amr-archive-row b{font-size:9px}}@media(prefers-reduced-motion:reduce){.mzn-amir-hours *{transition:none!important;animation:none!important}}';document.head.appendChild(st);}
    read();rec(year,month);render();cloudLoad();return root;
  }

  async function syncGoalToDatabase(goal) {
    try {
      var s = await session();
      if (!s.user || !goal || !goal.id) return;
      var target = num(goal.targetAmount);
      if (target <= 0) {
        await s.client.from('mizan_goals').delete().eq('user_id', s.user.id).eq('legacy_id', String(goal.id));
        return;
      }
      var status = goal.status === 'completed' ? 'completed' : goal.status === 'paused' ? 'paused' : 'active';
      var due = goal.endDate ? jToISO(goal.endDate) : null;
      var result = await s.client.from('mizan_goals').upsert({
        user_id: s.user.id, legacy_id: String(goal.id), title: goal.title || 'هدف مالی',
        description: goal.description || '', target_amount: target, current_amount: num(goal.currentAmount),
        due_date: due || null, status: status, updated_at: new Date().toISOString()
      }, { onConflict: 'user_id,legacy_id' });
      if (result.error) console.warn('Mizan goal sync failed', result.error);
    } catch (e) { console.warn('Mizan goal sync failed', e); }
  }
  async function syncAllGoals() {
    try {
      var goals = Goals.load();
      for (var i = 0; i < goals.length; i++) if (num(goals[i].targetAmount) > 0) await syncGoalToDatabase(goals[i]);
    } catch (e) { console.warn('Mizan goals initial sync failed', e); }
  }
  function installGoalSync() {
    if (!window.Goals || Goals.__mizanSyncInstalled) return;
    var add = Goals.add, update = Goals.update, remove = Goals.remove;
    Goals.add = function (goal, user) { var result = add.call(Goals, goal, user); syncGoalToDatabase(result); return result; };
    Goals.update = function (id, patch, user) { var result = update.call(Goals, id, patch, user); if (result) syncGoalToDatabase(result); return result; };
    Goals.remove = function (id, user) { var old = Goals.load(user).find(function (g) { return g.id === id; }); var result = remove.call(Goals, id, user); if (old) syncGoalToDatabase(Object.assign({}, old, { targetAmount: 0 })); return result; };
    Goals.__mizanSyncInstalled = true;
  }


  function installMotionStyles() {
    var css = '.global-nav.nav-tabs{isolation:isolate}.global-nav .nav-tab{position:relative!important;overflow:hidden!important;transition:transform .24s cubic-bezier(.2,.75,.25,1),color .24s ease,background .24s ease,box-shadow .24s ease!important}.global-nav .nav-tab:active{transform:scale(.93)!important}.global-nav .nav-tab.active{transform:translateY(-2px)!important;box-shadow:0 8px 22px rgba(35,107,77,.25),inset 0 1px 0 rgba(255,255,255,.28)!important}.global-nav .nav-tab.active:after{content:"";position:absolute;bottom:3px;left:50%;width:15px;height:2px;border-radius:3px;background:rgba(255,255,255,.9);transform:translateX(-50%);animation:mznNavLine .3s ease both}.global-nav .nav-tab svg{transition:transform .28s cubic-bezier(.2,.8,.2,1)!important}.global-nav .nav-tab.active svg{transform:translateY(-1px) scale(1.08)}@keyframes mznNavLine{from{width:0;opacity:0}to{width:15px;opacity:1}}';
    css += 'html.mzn-theme-christmas:not([data-palette]) body{background:radial-gradient(ellipse at 10% 0%,rgba(190,52,58,.16),transparent 34%),radial-gradient(ellipse at 90% 100%,rgba(43,119,82,.22),transparent 38%),var(--bg)!important}html.mzn-theme-christmas:not([data-palette]) .mzn-page .mzn-panel,html.mzn-theme-christmas:not([data-palette]) .fin-card{border-color:rgba(180,65,70,.28)!important}html.mzn-theme-christmas:not([data-palette]) .global-nav .nav-tab.active{background:linear-gradient(135deg,#9e303d,#2d7652)!important}html.mzn-theme-nowruz:not([data-palette]) body{background:radial-gradient(ellipse at 15% 0%,rgba(72,165,111,.2),transparent 34%),radial-gradient(ellipse at 90% 100%,rgba(231,193,107,.16),transparent 36%),var(--bg)!important}html.mzn-theme-nowruz:not([data-palette]) .mzn-page .mzn-panel,html.mzn-theme-nowruz:not([data-palette]) .fin-card{border-color:rgba(81,151,102,.3)!important}html.mzn-theme-nowruz:not([data-palette]) .global-nav .nav-tab.active{background:linear-gradient(135deg,#287b55,#a6bb76)!important}@keyframes mznSeasonSnow{from{background-position:0 -20px,23px 17px}to{background-position:0 400px,23px 437px}}html.mzn-theme-christmas body:before{content:"";position:fixed;inset:0;pointer-events:none;z-index:2147482000;opacity:.2;background-image:radial-gradient(circle,#fff 1px,transparent 2px),radial-gradient(circle,#d6ead9 1px,transparent 2px);background-size:47px 53px,71px 83px;background-position:0 0,23px 37px;animation:mznSeasonSnow 18s linear infinite}html.mzn-theme-nowruz:not([data-palette]) .mzn-page .mzn-panel-head h3:after{content:" ✿";color:#58a76f}@media(prefers-reduced-motion:reduce){html.mzn-theme-christmas body:before{animation:none!important}}.mzn-page,.fin-wrap{animation:mznPageIn .42s cubic-bezier(.2,.75,.25,1) both}.mzn-panel,.mzn-card,.mzn-hero-balance,.mzn-week-col,.mzn-list-row,.fin-inbox-item,.fin-card,.fin-row{animation:mznCardIn .48s cubic-bezier(.2,.75,.25,1) both}.mzn-panel:nth-child(2){animation-delay:.035s}.mzn-panel:nth-child(3){animation-delay:.07s}.mzn-panel:nth-child(4){animation-delay:.105s}.mzn-daily-quote{display:inline-block;margin-top:8px!important;padding:7px 11px;border:1px solid var(--bd);border-radius:12px;background:linear-gradient(110deg,var(--surf2),var(--surf));color:var(--pri)!important;font-weight:650;animation:mznQuoteIn .65s ease both}.mzn-page button,.fin-wrap button{transition:transform .22s cubic-bezier(.2,.75,.25,1),box-shadow .22s ease,background-color .22s ease,border-color .22s ease}.mzn-page button:active,.fin-wrap button:active{transform:scale(.96)}.mzn-page .btn:hover,.fin-wrap .btn:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(30,75,48,.13)}@keyframes mznPageIn{from{opacity:0;transform:translateY(12px) scale(.992);filter:blur(3px)}to{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}}@keyframes mznCardIn{from{opacity:0;transform:translateY(13px)}to{opacity:1;transform:translateY(0)}}@keyframes mznQuoteIn{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.mzn-page,.mzn-panel,.mzn-card,.mzn-hero-balance,.mzn-week-col,.mzn-list-row,.mzn-daily-quote{animation:none!important}.mzn-page button,.fin-wrap button{transition:none!important}}';
    css += ".mzn-unpaid-payroll{position:relative;overflow:hidden;border:1px solid rgba(125,168,137,.24)!important;background:linear-gradient(135deg,rgba(255,255,255,.62),var(--surf2,rgba(255,255,255,.5)) 48%,rgba(145,184,154,.09))!important;backdrop-filter:blur(24px) saturate(155%);-webkit-backdrop-filter:blur(24px) saturate(155%);box-shadow:0 14px 36px rgba(27,65,46,.08),inset 0 1px 0 rgba(255,255,255,.58)!important}.mzn-unpaid-payroll:before{content:\"\";position:absolute;inset:-45% auto auto -12%;width:180px;height:180px;border-radius:50%;background:radial-gradient(circle,rgba(145,184,154,.19),transparent 70%);pointer-events:none}.mzn-unpaid-count{display:inline-flex;align-items:center;justify-content:center;min-height:28px;padding:4px 10px;border:1px solid var(--bd);border-radius:999px;background:var(--surf2);color:var(--pri);font-size:11px;font-weight:800;white-space:nowrap}.mzn-unpaid-summary{position:relative;display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0;padding:15px 16px;border:1px solid rgba(125,168,137,.22);border-radius:17px;background:linear-gradient(115deg,rgba(35,107,77,.12),rgba(255,255,255,.34));box-shadow:inset 0 1px 0 rgba(255,255,255,.5)}.mzn-unpaid-summary>div{display:flex;flex-direction:column;gap:3px;min-width:0}.mzn-unpaid-summary small{font-size:11px;color:var(--txs)}.mzn-unpaid-summary strong{font-size:clamp(19px,4.2vw,27px);line-height:1.45;font-weight:900;color:var(--pri);overflow-wrap:anywhere}.mzn-unpaid-summary>span{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:14px;background:rgba(35,107,77,.11);color:var(--pri)}.mzn-unpaid-summary svg{width:21px;height:21px}.mzn-unpaid-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,245px),1fr));gap:9px}.mzn-unpaid-row{width:100%;min-width:0;display:grid;grid-template-columns:35px minmax(0,1fr) auto 13px;align-items:center;gap:9px;padding:11px 10px;text-align:right;border:1px solid var(--bd);border-radius:15px;background:linear-gradient(135deg,var(--surf),var(--surf2));backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);box-shadow:0 5px 16px rgba(15,35,25,.045),inset 0 1px 0 rgba(255,255,255,.42)}.mzn-unpaid-row:hover{border-color:rgba(35,107,77,.35);background:linear-gradient(135deg,var(--surf),rgba(145,184,154,.14))}.mzn-unpaid-icon{display:grid;place-items:center;width:35px;height:35px;border-radius:12px;background:var(--pris);color:var(--pri)}.mzn-unpaid-icon svg{width:17px;height:17px}.mzn-unpaid-copy{display:flex;flex-direction:column;min-width:0;gap:1px}.mzn-unpaid-copy b{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.mzn-unpaid-copy small{font-size:10px;color:var(--txs)}.mzn-unpaid-row>strong{font-size:clamp(11px,2.7vw,14px);font-weight:850;color:var(--pri);white-space:nowrap}.mzn-unpaid-arrow{display:grid;place-items:center;color:var(--txs)}.mzn-unpaid-arrow svg{width:13px;height:13px}.mzn-unpaid-note{margin-top:10px;font-size:10px;color:var(--txs)}.mzn-unpaid-empty{display:flex;align-items:center;gap:11px;padding:16px 12px;border:1px dashed var(--bd);border-radius:15px;background:var(--surf2);color:var(--pri)}.mzn-unpaid-empty>svg{width:22px;height:22px;flex:0 0 auto}.mzn-unpaid-empty>div{display:flex;flex-direction:column;gap:3px;min-width:0}.mzn-unpaid-empty b{font-size:12px}.mzn-unpaid-empty small{font-size:10px;color:var(--txs)}@media(max-width:430px){.mzn-unpaid-list{grid-template-columns:minmax(0,1fr)}.mzn-unpaid-row{grid-template-columns:32px minmax(0,1fr) auto 12px;gap:7px;padding:10px 9px}.mzn-unpaid-icon{width:32px;height:32px}.mzn-unpaid-row>strong{font-size:11px}}@media(prefers-reduced-motion:reduce){.mzn-unpaid-payroll,.mzn-unpaid-row{animation:none!important;transition:none!important}}";
    function addStyle(target, id) { if (!target || target.getElementById(id)) return; var style = target.createElement('style'); style.id = id; style.textContent = css; target.head.appendChild(style); }
    var parentDoc = document;
    try { if (window.parent && window.parent !== window) parentDoc = window.parent.document; } catch (e) {}
    addStyle(parentDoc, 'mizan-motion-parent-style');
    if (parentDoc !== document) addStyle(document, 'mizan-motion-iframe-style');
  }

  function installNavigation() {
    if (!window.UI || !window.App || UI.__mizanNavigationInstalled) return;
    var old = UI.navTabs;
    UI.navTabs = function (page) {
      var nav = old.call(UI, page);
      nav.innerHTML = '';
      nav.dataset.theme = Store.getTheme() || 'light';
      var tabs = [
        { id: 'dashboard', label: 'خانه', icon: Icons.home },
        { id: 'finance', label: 'مالی', icon: Icons.wallet },
        { id: 'market', label: 'بازار', icon: Icons.activity },
        { id: 'documents', label: 'اسناد', icon: Icons.fileText },
        { id: 'more', label: 'بیشتر', icon: Icons.grid }
      ];
      var activePage = tabs.some(function (x) { return x.id === page; }) ? page : 'more';
      tabs.forEach(function (t) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'nav-tab' + (activePage === t.id ? ' active' : '');
        b.dataset.page = t.id;
        b.innerHTML = t.icon + '<span>' + t.label + '</span>';
        b.onclick = function () { App.navigate(t.id); };
        nav.appendChild(b);
      });
      return nav;
    };
    var originalNavigate = App.navigate;
    App.navigate = function (page) {
      var pageHost = document.getElementById('page-content');
      if (pageHost) { pageHost.classList.remove('mzn-page-switch'); void pageHost.offsetWidth; pageHost.classList.add('mzn-page-switch'); }
      var result = originalNavigate.call(App, page);
      if (window.MizanAssistantFab) window.MizanAssistantFab.update(page);
      try {
        var doc = window.parent.document;
        var core = ['dashboard', 'finance', 'market', 'documents'];
        var active = core.indexOf(page) >= 0 ? page : 'more';
        doc.querySelectorAll('.global-nav .nav-tab').forEach(function (tab) { tab.classList.toggle('active', tab.dataset.page === active); });
        var nav = doc.querySelector('.global-nav');
        if (nav) nav.dataset.theme = Store.getTheme() || 'light';
      } catch (e) {}
      return result;
    };
    UI.__mizanNavigationInstalled = true;

  }

  var globalFinanceTimer=null;
  function tehranJalaliNow(){var parts=new Intl.DateTimeFormat('en-US-u-ca-persian',{timeZone:'Asia/Tehran',year:'numeric',month:'numeric',day:'numeric'}).formatToParts(new Date()),o={};parts.forEach(function(p){if(p.type!=='literal')o[p.type]=Number(p.value);});return{year:o.year,month:o.month,day:o.day};}
  function monthKey(y,m){return String(y)+'-'+String(m).padStart(2,'0');}
  async function sendMizanNotification(title,body,eventKey,type,metadata){
    try{var s=await session();if(!s.user)return false;var row={user_id:s.user.id,title:title,body:body,notification_type:type||'general',event_key:eventKey,metadata:metadata||{}};
      var saved=await s.client.from('mizan_notifications').upsert(row,{onConflict:'user_id,event_key',ignoreDuplicates:true}).select('id');if(saved.error)throw saved.error;
      var created=!!(saved.data&&saved.data.length),osKey='mizan-os-notified:'+eventKey,alreadyShown=false;try{alreadyShown=localStorage.getItem(osKey)==='1';}catch(e){}
      if(window.Notification&&Notification.permission==='granted'&&!alreadyShown){var opts={body:body,tag:eventKey,icon:'./icon.svg',badge:'./icon.svg',data:{url:'./'}};
        if(navigator.serviceWorker&&navigator.serviceWorker.ready){navigator.serviceWorker.ready.then(function(reg){return reg.showNotification(title,opts);}).catch(function(){try{new Notification(title,opts);}catch(e){}});}else{try{new Notification(title,opts);}catch(e){}}
        try{localStorage.setItem(osKey,'1');}catch(e){}
      }return true;
    }catch(e){console.warn('Persist notification failed',e);return false;}
  }
  async function checkCloudReminderNotifications(){
    try{
      var s=await session();if(!s.user)return;
      var todayDate=tehranGregorianToday(),tomorrowDate=addGregorianDays(todayDate,1),fromDate=addGregorianDays(todayDate,-7);
      var due=await s.client.from('mizan_reminders').select('id,title,due_at,due_date').eq('completed',false).gte('due_date',fromDate).lte('due_date',tomorrowDate);
      if(due.error)throw due.error;
      await Promise.all((due.data||[]).map(function(x){
        var stage=notificationStage(x.due_date,todayDate);if(!stage)return null;
        var when=stage==='day_before'?'فردا':stage==='overdue'?'عقب‌افتاده':'امروز';
        return sendMizanNotification('یادآوری '+when+' · میزان',x.title,'reminder:'+x.id+':'+x.due_date+':'+stage,'reminder',{reminder_id:x.id,due_at:x.due_at,due_date:x.due_date,stage:stage});
      }));
    }catch(e){console.warn('Cloud reminder notification check failed',e);}
  }
  function monthlyReport(y,m){
    var rows=(Records.getAll()||[]).filter(function(r){return Number(r.year)===Number(y)&&Number(r.mi)===Number(m);}),t={sales:0,hours:0,commission:0,workDays:0,expenses:0,noMissing:false};
    rows.forEach(function(r){var s=r.stats||{};t.sales+=Number(s.totalSales)||0;t.hours+=Number(s.totalHours)||0;t.commission+=Number(s.commission)||0;t.workDays+=Number(s.workDays)||0;t.expenses+=Number(s.totalExpenses)||0;});
    t.noMissing=rows.length>0&&t.workDays>0&&rows.every(function(r){try{return Payroll.missingDays(r.data,r.year,r.mi).length===0;}catch(e){return false;}});
    var done=[];if(t.sales>=100000000)done.push('فروش ۱۰۰ میلیون');if(t.sales>=200000000)done.push('فروش ۲۰۰ میلیون');if(t.hours>=310)done.push('۳۱۰ ساعت کار');if(t.commission>=3000000)done.push('پورسانت ۳ میلیون');if(t.workDays>=26)done.push('۲۶ روز کاری');if(t.noMissing)done.push('حضور کامل');if(t.sales>=50000000&&t.workDays>=20)done.push('فروش مستمر');if(t.sales>=50000000&&t.expenses>0&&t.expenses<=t.sales*.30)done.push('مدیریت هزینه');
    return{totals:t,reached:done};
  }
  async function checkMonthlyClose(){
    try{var now=tehranJalaliNow(),current=monthKey(now.year,now.month),stored=localStorage.getItem('mizan-current-jalali-month');
      if(!stored)localStorage.setItem('mizan-current-jalali-month',current);
      else if(stored!==current){localStorage.setItem('mizan-pending-month-close',stored);localStorage.setItem('mizan-current-jalali-month',current);}
      var clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tehran',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()),hh=0;
      clock.forEach(function(p){if(p.type==='hour')hh=Number(p.value);});
      if(now.day===Jalali.daysInMonth(now.year,now.month)&&hh===23)localStorage.setItem('mizan-pending-month-close',current);
      var pending=localStorage.getItem('mizan-pending-month-close');if(!pending)return;
      var b=pending.split('-'),y=Number(b[0]),m=Number(b[1]);if(!y||!m)return;
      var r=monthlyReport(y,m),name=(Jalali.MONTHS[m-1]&&Jalali.MONTHS[m-1].fa)||'این ماه';
      var body=r.reached.length?'به این هدف‌ها رسیدی: '+r.reached.join('، ')+'؛ فروش '+money(r.totals.sales)+'، کارکرد '+r.totals.hours.toLocaleString('fa-IR')+' ساعت.':'این ماه هنوز به هدف‌های تعیین‌شده نرسیدی؛ ماه بعد دوباره شروع می‌کنیم.';
      if(await sendMizanNotification('پرونده حقوقی '+name+' بسته شد',body,'month-close:'+pending,'month_close',{month:pending,totals:r.totals,reached:r.reached}))localStorage.removeItem('mizan-pending-month-close');
    }catch(e){console.warn('Monthly close notification failed',e);}
  }
  async function checkGlobalFinanceDue(){
    try{var s=await session();if(!s.user)return;var j=tehranJalaliNow(),jdate=Jalali.faDigits(Jalali.fmt(j.year,j.month,j.day)),todayISO=jToISO(jdate),tomorrowISO=jToISO(jAddDays(jdate,1));
      var fromISO=jToISO(jAddDays(jdate,-7));var q=await Promise.all([s.client.from('installments').select('id,plan_id,installment_number,amount,paid_amount,due_date').gte('due_date',fromISO).lte('due_date',tomorrowISO),s.client.from('installment_plans').select('id,title'),s.client.from('personal_debt').select('id,creditor_name,amount,paid_amount,due_date').gte('due_date',fromISO).lte('due_date',tomorrowISO)]);
      q.forEach(function(x){if(x.error)throw x.error;});var tasks=[];
      (q[0].data||[]).forEach(function(x){if(!x.due_date||num(x.paid_amount)>=num(x.amount))return;var stage=notificationStage(x.due_date,todayISO);if(!stage)return;var p=(q[1].data||[]).find(function(v){return v.id===x.plan_id;});var when=stage==='day_before'?'فردا':'امروز';tasks.push(sendMizanNotification('قسط '+when+' · '+x.installment_number+' · '+(p&&p.title||'برنامه اقساط'),'مانده قسط: '+money(Math.max(0,num(x.amount)-num(x.paid_amount))),'installment:'+x.id+':'+x.due_date+':'+stage,'installment',{installment_id:x.id,due_date:x.due_date,amount:x.amount,paid_amount:x.paid_amount,stage:stage}));});
      (q[2].data||[]).forEach(function(x){if(!x.due_date||num(x.paid_amount)>=num(x.amount))return;var stage=notificationStage(x.due_date,todayISO);if(!stage)return;var when=stage==='day_before'?'فردا':'امروز';tasks.push(sendMizanNotification('بدهی '+when+' · '+(x.creditor_name||'بدهی ثبت‌شده'),'مانده بدهی: '+money(Math.max(0,num(x.amount)-num(x.paid_amount))),'debt:'+x.id+':'+x.due_date+':'+stage,'debt',{debt_id:x.id,due_date:x.due_date,amount:x.amount,paid_amount:x.paid_amount,stage:stage}));});
      await Promise.all(tasks);
    }catch(e){console.warn('Global finance due check failed',e);}
  }
  function installMizanSchedulers(){
    checkMonthlyClose();checkGlobalFinanceDue();checkCloudReminderNotifications();if(globalFinanceTimer)clearInterval(globalFinanceTimer);
    globalFinanceTimer=setInterval(function(){checkGlobalFinanceDue();checkCloudReminderNotifications();checkMonthlyClose();},60000);
    document.addEventListener('visibilitychange',function(){if(!document.hidden){checkGlobalFinanceDue();checkCloudReminderNotifications();checkMonthlyClose();}});
    setInterval(function(){try{var r=Achievements.checkAll();if(r.newOnes&&r.newOnes.length&&window.Toast)Toast.success('هدف ماهانه تکمیل شد: '+r.newOnes.map(function(x){return x.title;}).join('، '));}catch(e){}},60000);
  }

  window.MizanEnhancements = {
    dashboard: renderDashboard,
    market: renderMarket,
    documents: renderDocuments,
    reminders: renderReminders,
    calendar: renderCalendar,
    more: renderMore,
    amirHours: renderAmirHours,
    compare: renderMonthlyCompare,
    behavior: renderBehaviorAlerts,
    weather: renderWeather,
    syncGoals: syncAllGoals
  };
  installGoalSync();
  installMotionStyles();
  installSeasonalThemes();
  installSeasonalDecorations();
  installNumericKeypads();
  installNavigation();
  document.addEventListener('DOMContentLoaded', function () { setTimeout(syncAllGoals, 1800); installMizanSchedulers(); });
  document.addEventListener('click', function (e) {
    var nav = e.target && e.target.closest ? e.target.closest('.global-nav') : null;
    if (nav) nav.dataset.theme = Store.getTheme() || 'light';
  });
})();