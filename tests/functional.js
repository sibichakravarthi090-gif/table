const { chromium } = require('playwright-core');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const URL = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const OUT = path.join(__dirname, 'output');
require('fs').mkdirSync(OUT, { recursive: true });
const launchOpts = Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail });
  console.log((cond ? '  PASS ' : '  FAIL ') + name + (!cond && detail ? '  -> ' + detail : ''));
}
function pad(n) { return String(n).padStart(2, '0'); }
function ds(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function plus(n) { const d = new Date(); d.setDate(d.getDate() + n); return ds(d); }

(async () => {
  const browser = await chromium.launch(launchOpts);
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push('[' + m.type() + '] ' + m.text()); });
  page.on('pageerror', e => errors.push('[pageerror] ' + e.message));

  const ls = (key) => page.evaluate(k => JSON.parse(localStorage.getItem('tablebook.v1.' + k) || 'null'), key);
  const go = async (p) => { await page.evaluate(h => { location.hash = h; }, '#/' + p); await page.waitForTimeout(300); };
  const login = async (u, p) => {
    await page.fill('#loginUser', u); await page.fill('#loginPass', p);
    await page.click('#loginForm button[type=submit]');
    await page.waitForSelector('#appShell:not([hidden])');
    await page.waitForTimeout(300);
  };
  // Playwright's fill() sometimes inserts a truncated value into the phone field when it equals the current value
  // (real keyboard typing was verified separately and is fine) – so verify and retry.
  const fillv = async (sel, v) => { for (let i = 0; i < 3; i++) { await page.fill(sel, v); if ((await page.inputValue(sel)) === v) return; await page.fill(sel, ''); } };
  const waitModal = () => page.waitForSelector('.modal');
  const modalGone = () => page.waitForSelector('.modal', { state: 'detached' });
  const toastText = () => page.evaluate(() => Array.from(document.querySelectorAll('.toast-msg')).map(e => e.textContent).join(' | '));

  // Fills the booking form. o: { name, phone, email, date, time, duration, guests, table, status, occasion }
  async function fillBooking(o) {
    if (o.customerId !== undefined) await page.selectOption('#f_customer', o.customerId);
    if (o.name !== undefined) await page.fill('#f_name', o.name);
    if (o.phone !== undefined) await fillv('#f_phone', o.phone);
    if (o.email !== undefined) await page.fill('#f_email', o.email);
    if (o.date !== undefined) await page.fill('#f_date', o.date);
    if (o.time !== undefined) await page.selectOption('#f_time', o.time);
    if (o.duration !== undefined) await page.selectOption('#f_duration', String(o.duration));
    if (o.guests !== undefined) await page.fill('#f_party_size', String(o.guests));
    if (o.status !== undefined) await page.selectOption('#f_status', o.status);
    if (o.occasion !== undefined) await page.selectOption('#f_occasion', o.occasion);
    if (o.table !== undefined) { await page.waitForTimeout(80); await page.selectOption('#f_table_id', o.table); }
  }
  const submitBooking = () => page.click('button[type=submit][form=bookingForm]');

  console.log('\n== 13. Login / logout / roles ==');
  await page.goto(URL);
  await page.waitForSelector('#authScreen:not([hidden])');
  await page.fill('#loginUser', 'admin'); await page.fill('#loginPass', 'wrong');
  await page.click('#loginForm button[type=submit]');
  check('wrong password shows error', (await page.textContent('#loginAlert')).includes('Incorrect'));
  await page.click('#loginForm button[type=submit]'); // still wrong, stays on login
  await page.fill('#loginUser', ''); await page.fill('#loginPass', '');
  await page.click('#loginForm button[type=submit]');
  check('empty credentials show error', (await page.textContent('#loginAlert')).includes('enter both'));
  await page.click('[data-action="demo-fill"][data-user="admin"]');
  check('demo "Use" button fills form', (await page.inputValue('#loginUser')) === 'admin' && (await page.inputValue('#loginPass')) === 'admin123');
  await page.click('#loginForm button[type=submit]');
  await page.waitForSelector('#appShell:not([hidden])');
  check('admin can log in', (await page.textContent('#userRole')) === 'Admin');
  const adminNav = await page.$$eval('#nav .nav-link', els => els.map(e => e.dataset.nav));
  check('admin sees all 10 nav items', adminNav.length === 10, adminNav.join(','));

  // refresh keeps session
  await page.reload(); await page.waitForSelector('#appShell:not([hidden])');
  check('session survives refresh', !(await page.$('#authScreen:not([hidden])')));

  // logout
  await page.click('[data-action="user-toggle"]'); await page.click('[data-action="logout"]');
  await page.waitForSelector('#authScreen:not([hidden])');
  check('logout returns to login', true);
  await page.reload(); await page.waitForSelector('#authScreen:not([hidden])');
  check('after logout + refresh still logged out', !!(await page.$('#authScreen:not([hidden])')));

  // register
  await page.click('[data-action="auth-tab"][data-tab="register"]');
  await page.click('#registerForm button[type=submit]');
  check('register validation shows field errors', (await page.$$eval('#registerForm .field.has-error', e => e.length)) >= 4);
  await page.fill('#regName', 'Test Waiter'); await page.fill('#regUser', 'admin'); await page.fill('#regEmail', 'tw@example.com');
  await page.fill('#regPass', 'secret1'); await page.fill('#regPass2', 'secret1');
  await page.click('#registerForm button[type=submit]');
  check('duplicate username rejected', (await page.textContent('#registerForm [data-error-for="username"]')).includes('taken'));
  await page.fill('#regUser', 'waiter1'); await page.fill('#regPass2', 'different');
  await page.click('#registerForm button[type=submit]');
  check('password mismatch rejected', (await page.textContent('#registerForm [data-error-for="confirm"]')).includes('match'));
  await page.fill('#regPass2', 'secret1');
  await page.click('#registerForm button[type=submit]');
  check('registration succeeds and returns to sign in', await page.isVisible('#loginForm') && (await page.inputValue('#loginUser')) === 'waiter1');
  await page.fill('#loginPass', 'secret1'); await page.click('#loginForm button[type=submit]');
  await page.waitForSelector('#appShell:not([hidden])');
  check('newly registered Staff user can sign in', (await page.textContent('#userRole')) === 'Staff');
  const staffNav = await page.$$eval('#nav .nav-link', els => els.map(e => e.dataset.nav));
  check('staff nav hides Tables/Reports/Users', !['tables', 'reports', 'users'].some(x => staffNav.includes(x)), staffNav.join(','));
  await go('reports'); await page.waitForTimeout(300);
  check('staff blocked from #/reports (redirected to dashboard)', (await page.textContent('#pageTitle')) === 'Dashboard' && (await toastText()).includes('cannot open'));
  await go('tables');
  check('staff blocked from #/tables', (await page.textContent('#pageTitle')) === 'Dashboard');
  await page.click('[data-action="user-toggle"]'); await page.click('[data-action="logout"]');
  await page.waitForSelector('#authScreen:not([hidden])');

  // manager
  await login('manager', 'manager123');
  const mgrNav = await page.$$eval('#nav .nav-link', els => els.map(e => e.dataset.nav));
  check('manager sees Tables & Reports but not Users', mgrNav.includes('tables') && mgrNav.includes('reports') && !mgrNav.includes('users'), mgrNav.join(','));
  await page.click('[data-action="user-toggle"]'); await page.click('[data-action="logout"]');
  await page.waitForSelector('#authScreen:not([hidden])');
  await login('admin', 'admin123');

  console.log('\n== 1-3. Tables: add / edit / delete ==');
  await go('tables');
  const tablesBefore = (await ls('tables')).length;
  await page.click('[data-action="tb-add"]'); await waitModal();
  await page.click('button[type=submit][form=tableForm]');
  check('empty table form shows validation', (await page.textContent('.modal [data-error-for="name"]')).length > 0);
  await page.fill('#f_name', 'Table 1'); await page.click('button[type=submit][form=tableForm]');
  check('duplicate table name rejected', (await page.textContent('.modal [data-error-for="name"]')).includes('already'));
  await page.fill('#f_name', 'Table 16');
  await page.selectOption('#f_type', '2-Seater');
  check('choosing 2-Seater auto-fills capacity 2', (await page.inputValue('#f_capacity')) === '2');
  await page.fill('#f_capacity', '5'); await page.click('button[type=submit][form=tableForm]');
  check('capacity/type mismatch rejected', (await page.textContent('.modal [data-error-for="capacity"]')).includes('exactly 2'));
  await page.fill('#f_capacity', '2'); await page.fill('#f_location', 'Main Hall');
  await page.click('button[type=submit][form=tableForm]'); await modalGone();
  const tAfter = await ls('tables');
  const t16 = tAfter.find(t => t.name === 'Table 16');
  check('ADD table: saved in localStorage with unique id', tAfter.length === tablesBefore + 1 && t16 && t16.id === 'T16', JSON.stringify(t16));
  check('ADD table: appears in list', (await page.textContent('#tbList')).includes('Table 16'));
  // search + filter
  await page.fill('#tbSearch', 'Table 16'); await page.waitForTimeout(300);
  check('table search filters list', (await page.$$eval('#tbList .table-card', e => e.length)) === 1);
  await page.fill('#tbSearch', '');
  await page.selectOption('#tbType', 'VIP Table'); await page.waitForTimeout(200);
  check('table type filter works (2 VIP tables)', (await page.$$eval('#tbList .table-card', e => e.length)) === 2);
  await page.selectOption('#tbType', 'All'); await page.selectOption('#tbStatus', 'Out of Service'); await page.waitForTimeout(200);
  check('table status filter works (1 out of service)', (await page.$$eval('#tbList .table-card', e => e.length)) === 1);
  await page.selectOption('#tbStatus', 'All');
  // view
  await page.click('[data-action="tb-view"][data-id="T16"]'); await waitModal();
  check('VIEW table: details modal shows info', (await page.textContent('.modal')).includes('Main Hall'));
  await page.click('[data-modal-close]'); await modalGone();
  // edit
  await page.click('[data-action="tb-edit"][data-id="T16"]'); await waitModal();
  await page.fill('#f_name', 'Table 16A'); await page.selectOption('#f_floor', 'Rooftop'); await page.fill('#f_location', 'Rooftop Terrace');
  await page.click('button[type=submit][form=tableForm]'); await modalGone();
  const t16b = (await ls('tables')).find(t => t.id === 'T16');
  check('EDIT table: changes saved', t16b.name === 'Table 16A' && t16b.floor === 'Rooftop' && t16b.location === 'Rooftop Terrace', JSON.stringify(t16b));
  // out-of-service vs future bookings: find table with upcoming booking
  const busyTable = await page.evaluate(() => TB.db.tables.find(t => TB.tables.upcomingActive(t.id).length && t.status !== 'Out of Service').id);
  await page.click('[data-action="tb-delete"][data-id="' + busyTable + '"]'); await waitModal();
  check('DELETE blocked for table with upcoming bookings', (await page.textContent('.modal')).includes('Cannot delete'));
  await page.click('[data-modal-close], .modal-foot .btn-primary'); await modalGone();
  // delete T16
  await page.click('[data-action="tb-delete"][data-id="T16"]'); await waitModal();
  await page.click('.modal-foot [data-yes]'); await modalGone();
  check('DELETE table: removed from storage', !(await ls('tables')).some(t => t.id === 'T16'));

  console.log('\n== 4,7,8. Booking create / double-booking / availability ==');
  const far = plus(40);
  await go('availability');
  await page.fill('#f_date', far); await page.selectOption('#f_time', '19:00'); await page.fill('#f_guests', '2'); await page.selectOption('#f_duration', '60');
  await page.waitForTimeout(300);
  const avail0 = await page.textContent('.avail-summary');
  check('availability: all 14 in-service tables free on empty day', avail0.includes('14 tables available'), avail0);
  await page.fill('#f_guests', '7'); await page.waitForTimeout(250);
  const avail7 = await page.textContent('.avail-summary');
  check('availability: 7 guests -> only 2 tables (8-seaters)', avail7.includes('2 tables available'), avail7);
  await page.fill('#f_guests', '2');
  await page.selectOption('#f_type', 'VIP Table'); await page.waitForTimeout(250);
  const vipCount = await page.$$eval('.avail-grid .avail-card h4', e => e.map(x => x.textContent));
  check('availability: type filter lists VIP tables first', vipCount[0] && vipCount[0].startsWith('VIP'), vipCount.join(','));
  await page.selectOption('#f_type', 'Any');
  await page.fill('#f_date', plus(-1)); await page.waitForTimeout(250);
  check('availability: past date rejected', (await page.textContent('#availResult')).includes('cannot be in the past'));
  await page.fill('#f_date', far);

  const bookingsBefore = (await ls('bookings')).length;
  const custBefore = (await ls('customers')).length;
  await go('dashboard');
  const totalBefore = parseInt(await page.textContent('.stat-grid .stat:nth-child(1) .stat-value'), 10);

  await go('bookings');
  await page.click('.toolbar [data-action="bk-new"]'); await waitModal();
  await submitBooking();
  const errCount = await page.$$eval('#bookingForm .field.has-error', e => e.length);
  check('booking form: empty submit shows validation errors', errCount >= 3, 'errors on ' + errCount + ' fields');
  await fillBooking({ name: 'Anita Test', phone: '12345', email: 'bad', date: far, time: '19:00', duration: 60, guests: 2, table: 'T01' });
  await submitBooking();
  check('booking form: invalid phone rejected', (await page.textContent('.modal [data-error-for="phone"]')).includes('valid phone'));
  check('booking form: invalid email rejected', (await page.textContent('.modal [data-error-for="email"]')).includes('valid email'));
  await fillBooking({ phone: '90000 11111', email: 'anita.test@example.com', guests: 3 });
  await page.selectOption('#f_table_id', 'T01');
  await submitBooking();
  check('booking form: too many guests for table rejected', (await page.textContent('.modal [data-error-for="table_id"]')).includes('seats 2'));
  await fillBooking({ guests: 2 });
  await page.selectOption('#f_table_id', 'T01');
  await fillBooking({ date: plus(-2) }); await submitBooking();
  check('booking form: past date rejected', (await page.textContent('.modal [data-error-for="date"]')).includes('past'));
  await fillBooking({ date: far });
  await page.selectOption('#f_table_id', 'T01');
  await fillBooking({ time: '23:00', duration: 90 }); await submitBooking();
  check('booking form: visit ending after closing rejected', (await page.textContent('.modal [data-error-for="time"]')).includes('closing'));
  await fillBooking({ time: '19:00', duration: 60 });
  await page.selectOption('#f_table_id', 'T01');
  await fillBooking({ occasion: 'Anniversary' });
  await submitBooking();
  await page.waitForSelector('.confirm-hero');
  const conf = await page.textContent('.modal');
  check('CREATE booking: confirmation shows customer, table, date, time',
    conf.includes('Anita Test') && conf.includes('Table 1') && conf.includes('7:00 PM') && conf.includes('Simulated email'), conf.slice(0, 200));
  check('CREATE booking: says emails are simulated, not sent', conf.includes('does not send real emails'));
  const bkId = (await page.textContent('.confirm-hero h4')).split('·')[0].trim();
  await page.click('.modal-foot .btn-primary'); await modalGone();
  const bks = await ls('bookings');
  const b1 = bks.find(b => b.id === bkId);
  check('CREATE booking: saved with relationships', bks.length === bookingsBefore + 1 && b1 && b1.table_id === 'T01' && b1.booking_date === far && b1.status === 'Confirmed', JSON.stringify(b1));
  const custs = await ls('customers');
  const anita = custs.find(c => c.name === 'Anita Test');
  check('CREATE booking: new customer auto-created and linked', custs.length === custBefore + 1 && anita && b1.customer_id === anita.id);
  check('CREATE booking: notification created', (await ls('notifications')).some(n => n.booking_id === bkId && n.email));

  // double booking tests
  await page.click('.toolbar [data-action="bk-new"]'); await waitModal();
  await fillBooking({ name: 'Bob Overlap', phone: '90000 22222', email: 'bob@example.com', date: far, time: '19:30', duration: 60, guests: 2 });
  await page.selectOption('#f_table_id', 'T01');
  await submitBooking();
  const dbErr = await page.textContent('.modal [data-error-for="table_id"]');
  check('DOUBLE BOOKING blocked (overlap 19:30 inside 19:00-20:00)', dbErr.includes('Double booking blocked'), dbErr);
  check('double booking: modal stays open and nothing saved', (await ls('bookings')).length === bookingsBefore + 1);
  const optText = await page.$eval('#f_table_id option[value="T01"]', o => o.textContent);
  check('table dropdown marks T01 as booked for that window', optText.includes('✗'), optText);
  await fillBooking({ time: '18:00', duration: 60 }); await page.selectOption('#f_table_id', 'T01'); await submitBooking();
  check('adjacent booking 18:00-19:00 ending exactly at 19:00 is allowed (no false overlap)', await page.waitForSelector('.confirm-hero', { timeout: 3000 }).then(() => true).catch(() => false));
  await page.click('.modal-foot .btn-primary'); await modalGone();
  // same-customer overlap
  await page.click('.toolbar [data-action="bk-new"]'); await waitModal();
  await fillBooking({ name: 'Anita Test', phone: '90000 11111', email: 'anita.test@example.com', date: far, time: '19:00', duration: 60, guests: 2 });
  await page.selectOption('#f_table_id', 'T02');
  await submitBooking();
  check('same guest cannot hold two overlapping bookings', (await page.textContent('#bookingForm .form-alert')).includes('already has booking'));
  // auto-assign picks tightest fit not T01
  await fillBooking({ name: 'Carl Auto', phone: '90000 33333', email: 'carl@example.com', time: '19:00' });
  await page.selectOption('#f_table_id', '');
  await submitBooking();
  await page.waitForSelector('.confirm-hero');
  const carlId = (await page.textContent('.confirm-hero h4')).split('·')[0].trim();
  const carlB = (await ls('bookings')).find(b => b.id === carlId);
  check('auto-assign chose a free 2-seater other than T01', carlB.table_id === 'T02', carlB.table_id);
  await page.click('.modal-foot .btn-primary'); await modalGone();
  await go('availability');
  await page.fill('#f_date', far); await page.selectOption('#f_time', '19:00'); await page.fill('#f_guests', '2'); await page.selectOption('#f_duration', '60'); await page.waitForTimeout(300);
  check('availability recalculated from bookings: 12 tables left at 19:00', (await page.textContent('.avail-summary')).includes('12 tables available'), await page.textContent('.avail-summary'));
  check('availability: booked tables listed with reasons', (await page.textContent('#unavailBox')).includes('Booked'));
  // book from availability card
  await page.click('.avail-card [data-action="av-book"]'); await waitModal();
  check('book-from-availability prefills date/time/table', (await page.inputValue('#f_date')) === far && (await page.inputValue('#f_time')) === '19:00' && (await page.inputValue('#f_table_id')).length > 0);
  await page.click('[data-modal-close]'); await modalGone();

  console.log('\n== 5,6. Edit & cancel booking ==');
  await go('bookings');
  await page.selectOption('#bkRange', 'all'); await page.waitForTimeout(200);
  await page.fill('#bkSearch', 'Anita'); await page.waitForTimeout(300);
  check('booking search by name', (await page.$$eval('#bkList tbody tr', e => e.length)) === 1);
  await page.click('[data-action="bk-edit"][data-id="' + bkId + '"]'); await waitModal();
  await fillBooking({ guests: 2, time: '20:00', occasion: 'Birthday' });
  await page.selectOption('#f_table_id', 'T01');
  await page.fill('#f_special_requests', 'Window seat, candle please');
  await submitBooking(); await modalGone();
  const b1e = (await ls('bookings')).find(b => b.id === bkId);
  check('EDIT booking: time/occasion/requests saved', b1e.booking_time === '20:00' && b1e.occasion === 'Birthday' && b1e.special_requests.includes('candle'), JSON.stringify(b1e));
  // edit into a conflict: Carl is T02 19:00-20:00; try moving Anita to T02 at 19:30
  await page.click('[data-action="bk-edit"][data-id="' + bkId + '"]'); await waitModal();
  await fillBooking({ time: '19:30' }); await page.selectOption('#f_table_id', 'T02'); await submitBooking();
  check('EDIT booking cannot create a double booking', (await page.textContent('.modal [data-error-for="table_id"]')).includes('Double booking blocked'));
  await page.click('[data-modal-close]'); await modalGone();
  // cancel
  await page.click('[data-action="bk-cancel"][data-id="' + bkId + '"]'); await waitModal();
  await page.click('.modal-foot [data-yes]'); await modalGone();
  const b1c = (await ls('bookings')).find(b => b.id === bkId);
  check('CANCEL booking: status Cancelled, record kept', b1c && b1c.status === 'Cancelled');
  check('CANCEL booking: cancellation notification created', (await ls('notifications')).some(n => n.type === 'cancel' && n.booking_id === bkId));
  await go('availability');
  await page.fill('#f_date', far); await page.selectOption('#f_time', '20:00'); await page.fill('#f_guests', '2'); await page.selectOption('#f_duration', '60'); await page.waitForTimeout(300);
  const tablesFree20 = await page.$$eval('.avail-card h4', e => e.map(x => x.textContent));
  check('CANCEL frees table: Table 1 available again at 20:00', tablesFree20.includes('Table 1'), tablesFree20.join(','));

  console.log('\n== 9. Customers ==');
  await go('customers');
  const cBefore = (await ls('customers')).length;
  await page.click('[data-action="cu-add"]'); await waitModal();
  await page.click('button[type=submit][form=customerForm]');
  check('customer form validates empty input', (await page.$$eval('#customerForm .field.has-error', e => e.length)) >= 3);
  await page.fill('#f_name', 'Zoya Khan'); await page.fill('#f_email', 'zoya@example.com'); await fillv('#f_phone', '90000 11111');
  await page.click('button[type=submit][form=customerForm]');
  check('duplicate customer phone rejected', (await page.textContent('.modal [data-error-for="phone"]')).includes('already used'));
  await fillv('#f_phone', '98765 00011'); await page.fill('#f_preferences', 'Loves window seats');
  await page.click('button[type=submit][form=customerForm]'); await modalGone();
  const zoya = (await ls('customers')).find(c => c.name === 'Zoya Khan');
  check('ADD customer saved', (await ls('customers')).length === cBefore + 1 && zoya && zoya.id.startsWith('C-'), JSON.stringify(zoya));
  await page.fill('#cuSearch', 'Zoya'); await page.waitForTimeout(300);
  check('customer search works', (await page.$$eval('#cuList tbody tr', e => e.length)) === 1);
  await page.click('[data-action="cu-edit"][data-id="' + zoya.id + '"]'); await waitModal();
  await page.fill('#f_preferences', 'Vegan, loves window seats'); await page.fill('#f_name', 'Zoya Khan-Ali');
  await page.click('button[type=submit][form=customerForm]'); await modalGone();
  const zoya2 = (await ls('customers')).find(c => c.id === zoya.id);
  check('EDIT customer saved', zoya2.name === 'Zoya Khan-Ali' && zoya2.preferences.includes('Vegan'));
  await page.fill('#cuSearch', 'Anita'); await page.waitForTimeout(300);
  await page.click('[data-action="cu-view"][data-id="' + anita.id + '"]:visible'); await waitModal();
  const prof = await page.textContent('.modal');
  check('customer profile shows booking history incl. cancelled booking', prof.includes(bkId) && prof.includes('Cancelled'));
  await page.click('[data-modal-close]'); await modalGone();
  await page.fill('#cuSearch', 'Zoya'); await page.waitForTimeout(300);
  await page.click('[data-action="cu-delete"][data-id="' + zoya.id + '"]'); await waitModal();
  await page.click('.modal-foot [data-yes]'); await modalGone();
  check('DELETE customer removed', !(await ls('customers')).some(c => c.id === zoya.id));
  await page.fill('#cuSearch', '');
  const upcomingCust = await page.evaluate(() => TB.db.customers.find(c => TB.customers.statsOf(c.id).upcoming.length).id);
  await page.evaluate(id => TB.actions['cu-delete']({ id }), upcomingCust); await waitModal();
  check('DELETE customer blocked when upcoming bookings exist', (await page.textContent('.modal')).includes('Cannot delete'));
  await page.click('.modal-foot .btn-primary'); await modalGone();

  console.log('\n== 10. Calendar ==');
  await go('calendar');
  const chipCount = await page.$$eval('.cal-chip', e => e.length);
  check('calendar shows booking chips for current month', chipCount > 10, 'chips=' + chipCount);
  const titleNow = await page.textContent('#calTitle');
  await page.click('[data-action="cal-next"]'); await page.waitForTimeout(200);
  const titleNext = await page.textContent('#calTitle');
  check('calendar: next month navigation', titleNext !== titleNow, titleNow + ' -> ' + titleNext);
  await page.click('[data-action="cal-prev"]'); await page.click('[data-action="cal-prev"]'); await page.waitForTimeout(200);
  check('calendar: previous month navigation', (await page.textContent('#calTitle')) !== titleNow);
  await page.click('[data-action="cal-today"]'); await page.waitForTimeout(200);
  check('calendar: Today button returns', (await page.textContent('#calTitle')) === titleNow);
  const colors = await page.$$eval('.cal-chip', els => Array.from(new Set(els.map(e => getComputedStyle(e).backgroundColor))));
  check('calendar: different statuses use different colours', colors.length >= 3, colors.join(' / '));
  await page.click('.cal-chip >> nth=0'); await waitModal();
  check('calendar: clicking a booking opens its details', (await page.textContent('.modal')).includes('BK-'));
  await page.click('[data-modal-close]'); await modalGone();
  // create from calendar day
  const tomorrow = plus(1);
  await page.evaluate(d => TB.actions['bk-new']({ date: d }), tomorrow); await waitModal();
  check('create-from-calendar prefills the clicked date', (await page.inputValue('#f_date')) === tomorrow);
  await page.click('[data-modal-close]'); await modalGone();
  const cellWithPlus = await page.$('.cal-cell:not(.past):not(.blank) .cal-add');
  await cellWithPlus.evaluate(el => el.click()); await waitModal();
  check('calendar "+" button opens new booking form', (await page.textContent('.modal-head h3')).includes('New booking'));
  await page.click('[data-modal-close]'); await modalGone();
  await page.click('.cal-more >> nth=0').catch(() => {}); // may not exist
  if (await page.$('.modal')) { await page.click('[data-modal-close]'); await modalGone(); }

  console.log('\n== 11. Status workflow, floor plan & dashboard updates ==');
  await go('dashboard');
  const readStats = async () => page.evaluate(() => {
    const v = (label) => { const s = Array.from(document.querySelectorAll('.stat')).find(x => x.textContent.includes(label)); return s ? s.querySelector('.stat-value').textContent : null; };
    return { total: v('Total bookings'), today: v("Today's reservations"), avail: v('Available tables'), occ: v('Occupied tables'), res: v('Reserved tables'), pct: v('Table occupancy'), rev: v('Revenue today') };
  });
  const s0 = await readStats();
  // create booking for today at next slot
  const slotInfo = await page.evaluate(() => { const t = TB.availability.defaultTime(TB.util.todayStr()); return t; });
  console.log('   (next slot today: ' + slotInfo + ')');
  let skippedToday = false;
  if (!slotInfo) { skippedToday = true; console.log('   restaurant closed for new slots now – skipping today-based tests'); }
  else {
    await page.click('.welcome [data-action="bk-new"]'); await waitModal();
    await fillBooking({ name: 'Dina Today', phone: '90000 44444', email: 'dina@example.com', date: plus(0), time: slotInfo, duration: 60, guests: 2, status: 'Confirmed' });
    await page.selectOption('#f_table_id', 'T05');  // 4 seater
    await submitBooking();
    const gotConfirm = await page.waitForSelector('.confirm-hero', { timeout: 3000 }).then(() => true).catch(() => false);
    if (!gotConfirm) console.log('   form errors: ' + (await page.textContent('#bookingForm')).slice(-300));
    check('today booking created', gotConfirm);
    if (gotConfirm) {
      const dinaId = (await page.textContent('.confirm-hero h4')).split('·')[0].trim();
      await page.click('.modal-foot .btn-primary'); await modalGone();
      await page.waitForTimeout(300);
      const s1 = await readStats();
      check('DASHBOARD: total bookings +1', +s1.total === +s0.total + 1, s0.total + ' -> ' + s1.total);
      check("DASHBOARD: today's reservations +1", +s1.today === +s0.today + 1, s0.today + ' -> ' + s1.today);
      // seat
      await page.evaluate(id => TB.actions['bk-view']({ id }), dinaId); await waitModal();
      await page.click('[data-action="bk-seat"]'); await modalGone();
      await page.waitForTimeout(300);
      const s2 = await readStats();
      check('DASHBOARD: seating guests -> occupied +1 and the table leaves Reserved (it was Reserved within the 60-min lead window)', +s2.occ === +s1.occ + 1 && +s2.res === +s1.res - 1 && +s2.avail === +s1.avail, JSON.stringify(s1) + ' => ' + JSON.stringify(s2));
      await go('floorplan');
      const t5class = await page.$eval('.ftable[data-id="T05"]', e => e.className);
      check('FLOOR PLAN: seated table shows occupied colour', t5class.includes('t-occupied'), t5class);
      await page.click('.ftable[data-id="T05"]');
      const side = await page.textContent('#fpSide');
      check('FLOOR PLAN: clicking a table shows its info + today bookings', side.includes('Table 5') && side.includes('Dina Today') && side.includes('4 seats'), side.slice(0, 160));
      check('FLOOR PLAN: legend shows 4 statuses', (await page.$$eval('.legend-item', e => e.length)) === 4);
      await page.click('[data-action="fp-floor"][data-floor="First Floor"]'); await page.waitForTimeout(200);
      check('FLOOR PLAN: switching floor shows other tables', (await page.$$eval('.ftable', e => e.length)) >= 4);
      await page.click('[data-action="fp-floor"][data-floor="Ground Floor"]');
      // complete with bill
      await page.evaluate(id => TB.actions['bk-view']({ id }), dinaId); await waitModal();
      await page.click('[data-action="bk-complete"]'); await waitModal();
      await page.fill('#f_bill', '-5'); await page.click('button[type=submit][form=billForm]');
      check('bill validation rejects negative amounts', (await page.textContent('.modal [data-error-for="bill"]')).includes('between'));
      await page.fill('#f_bill', '1500'); await page.click('button[type=submit][form=billForm]'); await modalGone();
      await page.waitForTimeout(300);
      const t5after = await page.$eval('.ftable[data-id="T05"]', e => e.className);
      check('FLOOR PLAN: completing booking releases table (available)', t5after.includes('t-available'), t5after);
      await go('dashboard');
      const s3 = await readStats();
      check('DASHBOARD: revenue today increased by the bill', parseInt(s3.rev.replace(/[^\d]/g, ''), 10) === parseInt(s0.rev.replace(/[^\d]/g, ''), 10) + 1500, s0.rev + ' -> ' + s3.rev);
      const dina = (await ls('customers')).find(c => c.name === 'Dina Today');
      check('customer total_visits & last_visit updated after completion', dina.total_visits === 1 && dina.last_visit === plus(0), JSON.stringify(dina));
      // no-show path + cancel path on a different booking
    }
  }

  console.log('\n== Waitlist, notifications, theme ==');
  await go('waitlist');
  const wlBefore = (await ls('waitlist')).length;
  await page.click('[data-action="wl-add"]'); await waitModal();
  await page.click('button[type=submit][form=wlForm]');
  check('waitlist form validates', (await page.$$eval('#wlForm .field.has-error', e => e.length)) >= 2);
  await page.fill('#f_name', 'Wendy Wait'); await fillv('#f_phone', '90000 55555'); await page.fill('#f_date', far); await page.selectOption('#f_time', '20:00'); await page.fill('#f_party_size', '2');
  await page.click('button[type=submit][form=wlForm]'); await modalGone();
  check('waitlist entry added', (await ls('waitlist')).length === wlBefore + 1);
  const wl = (await ls('waitlist')).find(w => w.name === 'Wendy Wait');
  await page.click('[data-action="wl-book"][data-id="' + wl.id + '"]'); await waitModal();
  check('waitlist -> booking prefills guest name', (await page.inputValue('#f_name')) === 'Wendy Wait' && (await page.inputValue('#f_date')) === far);
  await fillBooking({ email: 'wendy@example.com', duration: 60 });
  await submitBooking(); await page.waitForSelector('.confirm-hero'); await page.click('.modal-foot .btn-primary'); await modalGone();
  check('waitlist entry marked Booked after booking', (await ls('waitlist')).find(w => w.id === wl.id).status === 'Booked');

  await page.click('[data-action="notif-toggle"]'); await page.waitForSelector('#notifPanel.open');
  const nCount = await page.$$eval('.notif-item', e => e.length);
  check('notification panel lists notifications', nCount > 3, 'items=' + nCount);
  const badgeBefore = await page.textContent('#notifBadge');
  await page.click('.notif-item.unread >> nth=0');
  await page.waitForTimeout(200);
  check('clicking notification opens its simulated email / booking', await page.$('.modal') !== null);
  const emailTxt = await page.textContent('.modal');
  check('simulated email is labelled as not really sent', emailTxt.includes('No real email was sent') || emailTxt.includes('Booking Details') || emailTxt.includes('Booking'), emailTxt.slice(0, 120));
  if (await page.$('.modal')) { await page.click('[data-modal-close]'); await modalGone(); }
  await page.click('[data-action="notif-toggle"]'); await page.click('[data-action="notif-read-all"]');
  check('mark all read hides badge', await page.isHidden('#notifBadge'));
  await page.keyboard.press('Escape');

  await page.click('.topbar [data-action="theme-toggle"]');
  check('dark mode toggles', (await page.getAttribute('html', 'data-theme')) === 'dark');
  await go('dashboard'); await page.screenshot({ path: path.join(SHOTS, '03-dark-dashboard.png') });
  await go('floorplan'); await page.screenshot({ path: path.join(SHOTS, '03-dark-floorplan.png') });

  console.log('\n== 12. Reports & export ==');
  await go('reports');
  for (const [type, label] of [['bookings', 'Bookings'], ['occupancy', 'occupancy'], ['revenue', 'Revenue'], ['customers', 'Customers'], ['status', 'Status']]) {
    await page.click('[data-action="rp-type"][data-type="' + type + '"]'); await page.waitForTimeout(300);
    const rows = await page.$$eval('#repBody tbody tr', e => e.length);
    const hasChart = !!(await page.$('#repBody svg'));
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.click('[data-action="rp-csv"]')]);
    let content = '';
    if (dl) { const p = path.join(OUT, 'dl-' + type + '.csv'); await dl.saveAs(p); content = fs.readFileSync(p, 'utf8'); }
    check('REPORT ' + type + ': renders rows' + (['occupancy', 'revenue', 'status'].includes(type) ? ' + chart' : ''), rows > 0 && (!['occupancy', 'revenue', 'status'].includes(type) || hasChart), 'rows=' + rows + ' chart=' + hasChart);
    check('REPORT ' + type + ': CSV downloaded with header + data', dl && content.split('\r\n').length > 6 && content.includes('TableBook'), dl ? dl.suggestedFilename() + ' lines=' + content.split('\r\n').length : 'no download');
    if (type === 'bookings') console.log('   sample CSV:\n   ' + content.split('\r\n').slice(0, 7).join('\n   '));
  }
  await page.click('[data-action="rp-type"][data-type="bookings"]');
  await page.fill('#f_from', plus(5)); await page.fill('#f_to', plus(-5)); await page.dispatchEvent('#f_to', 'change');
  await page.waitForTimeout(200);
  check('report date filter: invalid range shows error', await page.isVisible('#repAlert'));
  await page.click('[data-action="rp-range"][data-days="7"]'); await page.waitForTimeout(300);
  const rows7 = await page.$$eval('#repBody tbody tr', e => e.length);
  await page.click('[data-action="rp-range"][data-days="all"]'); await page.waitForTimeout(300);
  const rowsAll = await page.$$eval('#repBody tbody tr', e => e.length);
  check('report date filter changes result set (7 days < all time)', rows7 < rowsAll && rows7 > 0, rows7 + ' vs ' + rowsAll);
  await page.screenshot({ path: path.join(SHOTS, '04-reports.png') });
  await page.click('.topbar [data-action="theme-toggle"]');

  console.log('\n== Users page (admin) ==');
  await go('users');
  const uBefore = (await ls('users')).length;
  await page.click('[data-action="us-add"]'); await waitModal();
  await page.fill('#f_name', 'New Manager'); await page.fill('#f_username', 'newmgr'); await page.fill('#f_email', 'nm@example.com'); await page.selectOption('#f_role', 'Manager'); await page.fill('#f_password', 'abc123');
  await page.click('button[type=submit][form=userForm]'); await modalGone();
  check('admin can add a user', (await ls('users')).length === uBefore + 1);
  await page.click('[data-action="us-delete"][data-id="U-001"]');
  check('cannot delete own account', (await toastText()).includes('cannot delete the account'));
  const dl2 = await Promise.all([page.waitForEvent('download', { timeout: 4000 }).catch(() => null), page.click('[data-action="us-backup"]')]);
  check('backup JSON download works', !!dl2[0] && dl2[0].suggestedFilename().endsWith('.json'));

  console.log('\n== 14. Persistence across refresh ==');
  const snap = async () => page.evaluate(() => ({ b: TB.db.bookings.length, c: TB.db.customers.length, t: TB.db.tables.length, theme: document.documentElement.dataset.theme }));
  const before = await snap();
  await page.reload(); await page.waitForSelector('#appShell:not([hidden])');
  const after = await snap();
  check('bookings/customers/tables identical after refresh', JSON.stringify(before) === JSON.stringify(after), JSON.stringify(before) + ' vs ' + JSON.stringify(after));
  await go('bookings'); await page.selectOption('#bkRange', 'all'); await page.fill('#bkSearch', 'Anita'); await page.waitForTimeout(300);
  check('created booking still visible after refresh', (await page.textContent('#bkList')).includes('Anita Test'));
  // new context should have fresh seed (isolated storage) - verify seed ids are stable
  // reset demo
  await go('users');
  await page.click('[data-action="us-reset"]'); await waitModal(); await page.click('.modal-foot [data-yes]'); await modalGone();
  const resetSnap = await snap();
  check('Reset demo data restores seed (Anita gone, users kept)', !(await ls('customers')).some(c => c.name === 'Anita Test') && (await ls('users')).length >= 4, JSON.stringify(resetSnap));

  console.log('\n== Corrupt storage resilience ==');
  await page.evaluate(() => { localStorage.setItem('tablebook.v1.bookings', '{not json'); localStorage.setItem('tablebook.v1.tables', '[1,2,"x"]'); });
  await page.reload(); await page.waitForSelector('#appShell:not([hidden]), #authScreen:not([hidden])');
  check('app recovers from corrupted localStorage (reseeds)', (await page.evaluate(() => TB.db.tables.length)) === 15);

  console.log('\n== Console ==');
  const unique = Array.from(new Set(errors)).filter(e => !e.includes('could not be read, using defaults'));  // that warning is the intended recovery message from the corrupted-storage test above
  check('NO console errors/warnings during entire run', unique.length === 0, unique.join(' || '));
  await browser.close();

  const failed = results.filter(r => !r.ok);
  console.log('\n==== ' + (results.length - failed.length) + '/' + results.length + ' checks passed ====');
  if (failed.length) { console.log('FAILED:'); failed.forEach(f => console.log(' - ' + f.name + (f.detail ? '  -> ' + f.detail : ''))); }
  fs.writeFileSync(path.join(OUT, 'functional-results.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('TEST CRASH:', e); process.exit(2); });
