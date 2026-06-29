'use strict';
const db = require('./config/db');

async function run() {
    await db.query(`CREATE TABLE IF NOT EXISTS prioridades (
        id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
        nome      VARCHAR(100) NOT NULL,
        descricao VARCHAR(200) NULL,
        icone     VARCHAR(50)  NOT NULL DEFAULT 'priority_high',
        cor       CHAR(7)      NOT NULL DEFAULT '#f59e0b',
        peso      TINYINT UNSIGNED NOT NULL DEFAULT 10,
        ativo     TINYINT(1) NOT NULL DEFAULT 1,
        ordem     SMALLINT NOT NULL DEFAULT 0,
        PRIMARY KEY (id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await db.query(`INSERT IGNORE INTO prioridades (id,nome,descricao,icone,cor,peso,ativo,ordem) VALUES
        (1,'Idoso +65 anos','Pessoa com 65 anos ou mais','elderly','#ef4444',30,1,1),
        (2,'Gestante / Lactante','Gestante ou mãe amamentando','pregnant_woman','#8b5cf6',20,1,2),
        (3,'PCD','Pessoa com Deficiência','accessible','#3b82f6',10,1,3)`);

    const cols = await db.fetchAll("SHOW COLUMNS FROM senhas LIKE 'prioridade_id'", []);
    if (!cols.length) {
        await db.query('ALTER TABLE senhas ADD COLUMN prioridade_id INT UNSIGNED NULL AFTER tipo');
        console.log('Added prioridade_id column to senhas');
    } else {
        console.log('prioridade_id already exists');
    }

    console.log('Migration complete');
    process.exit(0);
}

run().catch(function(e) { console.error(e); process.exit(1); });
