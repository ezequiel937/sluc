'use strict';

const readline = require('readline');
const fs       = require('fs');
const path     = require('path');
const mysql    = require('mysql2/promise');
const bcrypt   = require('bcryptjs');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
function ask(q) { return new Promise(resolve => rl.question(q, resolve)); }

async function main() {
    console.log('\n╔══════════════════════════════════════╗');
    console.log('║   Sluc — Assistente de Instalação   ║');
    console.log('╚══════════════════════════════════════╝\n');

    // DB credentials
    const dbHost = (await ask('Host do banco (padrão: localhost): ')).trim() || 'localhost';
    const dbPort = (await ask('Porta do banco (padrão: 3306): ')).trim()   || '3306';
    const dbUser = (await ask('Usuário do banco (padrão: root): ')).trim() || 'root';
    const dbPass = (await ask('Senha do banco: ')).trim();
    const dbName = (await ask('Nome do banco (padrão: sluc): ')).trim()   || 'sluc';
    const appUrl = (await ask('URL da aplicação (padrão: http://localhost:3000): ')).trim() || 'http://localhost:3000';
    const port   = (await ask('Porta do servidor (padrão: 3000): ')).trim() || '3000';

    // Admin user
    console.log('\n─── Usuário Administrador ───');
    const adminNome  = (await ask('Nome completo do admin: ')).trim() || 'Administrador';
    const adminLogin = (await ask('Login do admin (padrão: admin): ')).trim() || 'admin';
    const adminSenha = (await ask('Senha do admin: ')).trim() || 'admin123';

    console.log('\nConectando ao banco de dados...');

    let conn;
    try {
        conn = await mysql.createConnection({
            host:     dbHost,
            port:     parseInt(dbPort),
            user:     dbUser,
            password: dbPass,
            charset:  'utf8mb4',
            multipleStatements: true
        });

        // Create database
        await conn.query('CREATE DATABASE IF NOT EXISTS `' + dbName + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
        await conn.query('USE `' + dbName + '`');
        console.log('✓ Banco "' + dbName + '" criado/verificado.');

        // Run schema
        const schema = fs.readFileSync(path.join(__dirname, 'sql', 'schema.sql'), 'utf8');
        const stmts  = schema
            .split(';')
            .map(function(s) {
                return s.split('\n')
                    .filter(function(line) { return !line.trim().startsWith('--'); })
                    .join('\n')
                    .trim();
            })
            .filter(function(s) { return s.length > 0 && !s.toUpperCase().startsWith('SET '); });

        for (const stmt of stmts) {
            try { await conn.query(stmt); } catch(e) { /* ignore duplicate key etc */ }
        }
        console.log('✓ Tabelas criadas.');

        // Run SET commands separately (they can't be in multistatement this way)
        // Insert admin user
        const hash = await bcrypt.hash(adminSenha, 12);
        await conn.query(
            'INSERT INTO `usuarios` (nome, login, senha, perfil, ativo) VALUES (?, ?, ?, \'admin\', 1) ON DUPLICATE KEY UPDATE nome=VALUES(nome), senha=VALUES(senha)',
            [adminNome, adminLogin, hash]
        );
        console.log('✓ Usuário admin criado: ' + adminLogin);

        // Insert sample service
        await conn.query(
            "INSERT IGNORE INTO `servicos` (nome, sigla, cor, icone, prioridade_habilitada, ativo, ordem) VALUES ('Atendimento Geral', 'A', '#1a73e8', 'people', 1, 1, 1)"
        );

        // Insert sample guiche
        await conn.query(
            "INSERT IGNORE INTO `guiches` (numero, nome, sigla, ativo, ordem) VALUES (1, 'Guichê 1', 'G1', 1, 1)"
        );
        console.log('✓ Dados de exemplo inseridos.');

    } catch (err) {
        console.error('\n✗ Erro ao configurar banco:', err.message);
        rl.close();
        process.exit(1);
    } finally {
        if (conn) await conn.end();
    }

    // Write .env file
    const secret = require('crypto').randomBytes(32).toString('hex');
    const envContent = [
        '# Sluc — Configurações',
        'NODE_ENV=production',
        'PORT=' + port,
        'APP_URL=' + appUrl,
        'APP_NAME=Sluc',
        '',
        '# Banco de dados',
        'DB_HOST=' + dbHost,
        'DB_PORT=' + dbPort,
        'DB_USER=' + dbUser,
        'DB_PASS=' + dbPass,
        'DB_NAME=' + dbName,
        '',
        '# Segurança',
        'SESSION_SECRET=' + secret,
        ''
    ].join('\n');

    fs.writeFileSync(path.join(__dirname, '.env'), envContent, 'utf8');
    console.log('✓ Arquivo .env criado.');

    rl.close();
    console.log('\n╔══════════════════════════════════════════════════════╗');
    console.log('║  Instalação concluída com sucesso!                   ║');
    console.log('╠══════════════════════════════════════════════════════╣');
    console.log('║  Inicie o servidor:  node server.js                  ║');
    console.log('║  Ou use:             start.bat                       ║');
    console.log('║  Acesse:             ' + appUrl.padEnd(31) + '║');
    console.log('║  Login:              ' + adminLogin.padEnd(31) + '║');
    console.log('╚══════════════════════════════════════════════════════╝\n');
}

main().catch(err => { console.error(err); process.exit(1); });
