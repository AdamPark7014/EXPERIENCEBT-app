/**
 * Live smoke: panel Accesos embed (demo tenant).
 * Run: SMOKE_ADMIN_PASSWORD=… SMOKE_PROMOTER_PASSWORD=… node .ai/_smoke_accesos_panel.mjs
 * (contraseñas en C:\dev\secrets\experiencebt\panel-demo.txt; nunca escritas aquí)
 */
import { chromium } from 'playwright';

const BASE = 'https://panel.experiencebt.com.mx';
const API = 'https://terror.experiencebt.com.mx/api/v1';
const ADMIN = {
  email: 'admin@demo.experiencebt.com.mx',
  password: process.env.SMOKE_ADMIN_PASSWORD ?? '',
};
const PROMOTER = {
  email: 'promotor@demo.experiencebt.com.mx',
  password: process.env.SMOKE_PROMOTER_PASSWORD ?? '',
};

const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail: String(detail).slice(0, 300) });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + String(detail).slice(0, 160) : ''}`);
}

async function collectFailedRequests(page, label) {
  const fails = [];
  page.on('requestfailed', (req) => {
    fails.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText || 'fail'}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) {
      fails.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });
  return fails;
}

async function loginOnEmbed(page, creds) {
  await page.goto(`${BASE}/embed/login?next=${encodeURIComponent('/embed/access')}`, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  await page.waitForTimeout(1500);
  const email = page.locator('input[type="email"], input[name="email"], input#email').first();
  const password = page.locator('input[type="password"], input[name="password"], input#password').first();
  await email.waitFor({ timeout: 20000 });
  await email.fill(creds.email);
  await password.fill(creds.password);
  const submit = page.locator('button[type="submit"]').first();
  await submit.click();
  await page.waitForTimeout(4000);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  const fails = await collectFailedRequests(page, 'main');

  // 1) Title / brand on embed access (unauth → login)
  await page.goto(`${BASE}/embed/access`, { waitUntil: 'networkidle', timeout: 60000 });
  const title1 = await page.title();
  check('embed/access title FICTI', /FICTI/i.test(title1), title1);
  await page.waitForTimeout(2500);
  const urlAfterAccess = page.url();
  check(
    'unauth embed/access → embed/login (not Flask /login)',
    urlAfterAccess.includes('/embed/login') || (await page.locator('input[type="password"]').count()) > 0,
    urlAfterAccess,
  );
  check(
    'did not land on Flask-only /login without embed',
    !(urlAfterAccess === `${BASE}/login` || urlAfterAccess.endsWith(`${BASE}/login`)),
    urlAfterAccess,
  );

  // 2) Admin login
  await loginOnEmbed(page, ADMIN);
  const urlAdmin = page.url();
  check('admin login stays on panel host', urlAdmin.startsWith(BASE), urlAdmin);
  check('admin not redirected to manager.demo', !urlAdmin.includes('manager.demo'), urlAdmin);
  check('admin not redirected to manager.terror', !urlAdmin.includes('manager.terror'), urlAdmin);
  const bodyText = await page.locator('body').innerText().catch(() => '');
  check(
    'admin sees hub or access modules',
    /Escáner|Zonas|Informes|Control de accesos|FICTI/i.test(bodyText),
    bodyText.slice(0, 200),
  );

  // Hub links
  const hubLinks = await page.locator('a[href*="scanner"], a[href*="access-zones"], a[href*="access/reports"]').all();
  check('admin hub has module links', hubLinks.length >= 2, `count=${hubLinks.length}`);

  // Visit scanner
  await page.goto(`${BASE}/scanner?embed=1`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);
  const scannerUrl = page.url();
  const scannerText = await page.locator('body').innerText().catch(() => '');
  check('scanner embed loads on panel', scannerUrl.includes('/scanner'), scannerUrl);
  check(
    'scanner not dead host / not terror brand takeover',
    !scannerUrl.includes('manager.demo') && !/Casa del Terror/i.test(scannerText),
    scannerText.slice(0, 180),
  );
  check(
    'scanner shows usable UI or auth gate',
    /escáner|scanner|ENTRY|EXIT|zona|sesión|iniciar|QR|cámara|camera|ticket/i.test(scannerText),
    scannerText.slice(0, 200),
  );

  // Zones
  await page.goto(`${BASE}/access-zones?embed=1`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);
  const zonesText = await page.locator('body').innerText().catch(() => '');
  check(
    'access-zones embed usable',
    /zona|aforo|capacidad|reentrada|access/i.test(zonesText) && !/NXDOMAIN|manager\.demo/i.test(zonesText),
    zonesText.slice(0, 200),
  );

  // Reports
  await page.goto(`${BASE}/access/reports?embed=1`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);
  const reportsText = await page.locator('body').innerText().catch(() => '');
  check(
    'access/reports embed usable',
    /informe|report|KPI|export|acceso/i.test(reportsText),
    reportsText.slice(0, 200),
  );

  // API from page context (CORS + credentials pattern)
  const apiProbe = await page.evaluate(async (api) => {
    try {
      const r = await fetch(`${api}/auth/me`, { credentials: 'include' });
      return { status: r.status, ok: r.ok, body: await r.text() };
    } catch (e) {
      return { error: String(e) };
    }
  }, API);
  check(
    'API auth/me reachable from panel origin',
    !apiProbe.error && apiProbe.status !== undefined,
    JSON.stringify(apiProbe).slice(0, 200),
  );

  // 3) Promoter: clear storage, re-login
  await context.clearCookies();
  await page.evaluate(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
  });
  await loginOnEmbed(page, PROMOTER);
  await page.waitForTimeout(2000);
  const promoBody = await page.locator('body').innerText().catch(() => '');
  const promoUrl = page.url();
  check('promoter login ok on panel', promoUrl.startsWith(BASE), promoUrl);
  const hasScannerLink = (await page.locator('a[href*="/scanner"]').count()) > 0;
  const hasReportsLink =
    (await page.locator('a[href*="access/reports"], a:has-text("Informes")').count()) > 0;
  check('promoter hub hides scanner (ops)', !hasScannerLink, `scannerLinks=${hasScannerLink}`);
  check('promoter hub shows reports', hasReportsLink || /Informes/i.test(promoBody), promoBody.slice(0, 180));

  // Promoter forced off scanner
  await page.goto(`${BASE}/scanner?embed=1`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(3000);
  const promoScannerUrl = page.url();
  check(
    'promoter bounced from scanner to reports',
    promoScannerUrl.includes('/access/reports'),
    promoScannerUrl,
  );
  check(
    'promoter bounce keeps embed=1',
    promoScannerUrl.includes('embed=1') || promoScannerUrl.includes('/embed/'),
    promoScannerUrl,
  );

  // Network / console summary
  const bad404 = fails.filter((f) => f.startsWith('404') && !f.includes('favicon'));
  const deadHosts = fails.filter((f) => /manager\.demo|ERR_NAME_NOT_RESOLVED/i.test(f));
  check('no manager.demo / NXDOMAIN requests', deadHosts.length === 0, deadHosts.slice(0, 3).join(' | '));
  check(
    'few hard 404s on critical assets',
    bad404.filter((f) => /\/_next\/|\/embed\/|\/scanner|\/access/.test(f)).length < 5,
    bad404.slice(0, 5).join(' | '),
  );

  console.log('\n--- console errors (sample) ---');
  consoleErrors.slice(0, 15).forEach((e) => console.log(e.slice(0, 200)));
  console.log('\n--- failed/4xx (sample) ---');
  fails.slice(0, 25).forEach((e) => console.log(e.slice(0, 220)));

  await browser.close();

  const failed = results.filter((r) => !r.pass);
  console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log('FAILURES:');
    failed.forEach((f) => console.log(` - ${f.name}: ${f.detail}`));
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
