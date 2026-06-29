'use strict';

const express = require('express');
const db      = require('../config/db');
const { requireRole } = require('../middleware/auth');
const router  = express.Router();

const authTotem = requireRole('admin', 'gerente', 'atendente', 'triagem');

async function getPainelCfg() {
    const rows = await db.fetchAll('SELECT chave, valor FROM painel_config', []);
    const cfg  = {};
    rows.forEach(function(r) { cfg[r.chave] = r.valor; });
    return cfg;
}

async function getTotemCfg() {
    const rows = await db.fetchAll('SELECT chave, valor FROM totem_config', []);
    const cfg  = {};
    rows.forEach(function(r) { cfg[r.chave] = r.valor; });
    return cfg;
}

// GET / and GET /totem
router.get(['/', '/totem'], authTotem, async function(req, res) {
    try {
        const totemCfg  = await getTotemCfg();
        const painelCfg = await getPainelCfg();

        // Determine visible services
        const visiveis = totemCfg.servicos_visiveis
            ? totemCfg.servicos_visiveis.split(',').map(Number).filter(Boolean)
            : null;

        let servicos;
        if (visiveis && visiveis.length > 0) {
            const placeholders = visiveis.map(function() { return '?'; }).join(',');
            servicos = await db.fetchAll(
                'SELECT id, nome, sigla, cor, icone, prioridade_habilitada FROM servicos WHERE ativo = 1 AND id IN (' + placeholders + ') ORDER BY ordem, nome',
                visiveis
            );
        } else {
            servicos = await db.fetchAll(
                'SELECT id, nome, sigla, cor, icone, prioridade_habilitada FROM servicos WHERE ativo = 1 ORDER BY ordem, nome',
                []
            );
        }

        res.render('totem/index', { totemCfg, servicos, painelCfg });
    } catch (err) {
        console.error('Erro totem index:', err);
        res.status(500).send('Erro ao carregar totem.');
    }
});

// GET /totem/imprimir/:id
router.get('/totem/imprimir/:id', authTotem, async function(req, res) {
    try {
        const id = parseInt(req.params.id, 10);
        if (!id) return res.status(400).send('ID inválido.');

        const senha = await db.fetchOne(
            `SELECT s.*, sv.nome AS servico_nome, sv.sigla, sv.cor
             FROM senhas s
             JOIN servicos sv ON sv.id = s.servico_id
             WHERE s.id = ?`,
            [id]
        );

        if (!senha) return res.status(404).send('Senha não encontrada.');

        const totemCfg  = await getTotemCfg();
        const painelCfg = await getPainelCfg();

        res.render('totem/imprimir', { senha, totemCfg, painelCfg });
    } catch (err) {
        console.error('Erro totem imprimir:', err);
        res.status(500).send('Erro ao carregar impressão.');
    }
});

module.exports = router;
