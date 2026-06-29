const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const BASE = 'http://localhost:3000';
const OUT  = path.join(__dirname, '..', 'docs', 'screenshots');

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

async function run() {
    const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 820 });

    // Login
    await page.goto(BASE + '/login', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: path.join(OUT, 'login.png') });
    console.log('✓ login.png');

    // Fazer login
    await page.type('input[name="login"]', 'admin');
    await page.type('input[name="senha"]', 'admin123');
    await Promise.all([page.click('button[type="submit"]'), page.waitForNavigation({ waitUntil: 'networkidle0' })]);

    // Dashboard
    await page.goto(BASE + '/admin', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: path.join(OUT, 'dashboard.png') });
    console.log('✓ dashboard.png');

    // Totem
    await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: path.join(OUT, 'totem.png') });
    console.log('✓ totem.png');

    // Painel
    await page.goto(BASE + '/painel', { waitUntil: 'networkidle0' });
    await new Promise(r => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(OUT, 'painel.png') });
    console.log('✓ painel.png');

    // Monitor
    await page.goto(BASE + '/monitor', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: path.join(OUT, 'monitor.png') });
    console.log('✓ monitor.png');

    // Atendimento - selecionar guichê
    await page.goto(BASE + '/atendimento', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: path.join(OUT, 'atendimento.png') });
    console.log('✓ atendimento.png');

    // Relatórios
    await page.goto(BASE + '/admin/relatorios', { waitUntil: 'networkidle0' });
    await page.screenshot({ path: path.join(OUT, 'relatorios.png') });
    console.log('✓ relatorios.png');

    await browser.close();
    console.log('\nScreenshots salvas em docs/screenshots/');
}

run().catch(e => { console.error(e); process.exit(1); });
