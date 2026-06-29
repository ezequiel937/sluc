'use strict';

const express = require('express');
const db      = require('../config/db');
const helpers = require('../helpers');
const { requireRole } = require('../middleware/auth');
const router  = express.Router();

router.use(requireRole('admin', 'gerente', 'triagem'));

async function getCfg(table) {
    const rows = await db.fetchAll('SELECT chave, valor FROM `' + table + '`', []);
    const cfg = {};
    rows.forEach(function(r) { cfg[r.chave] = r.valor; });
    return cfg;
}

router.get('/', async function(req, res) {
    try {
        const totemCfg  = await getCfg('totem_config');
        const painelCfg = await getCfg('painel_config');

        const visiveis = totemCfg.servicos_visiveis
            ? totemCfg.servicos_visiveis.split(',').map(Number).filter(Boolean)
            : null;

        let servicos;
        if (visiveis && visiveis.length) {
            const ph = visiveis.map(function() { return '?'; }).join(',');
            servicos = await db.fetchAll(
                'SELECT id, nome, sigla, cor, icone, prioridade_habilitada FROM servicos WHERE ativo=1 AND id IN (' + ph + ') ORDER BY ordem, nome',
                visiveis
            );
        } else {
            servicos = await db.fetchAll(
                'SELECT id, nome, sigla, cor, icone, prioridade_habilitada FROM servicos WHERE ativo=1 ORDER BY ordem, nome',
                []
            );
        }

        const prioridades = await db.fetchAll(
            'SELECT id, nome, descricao, icone, cor, peso FROM prioridades WHERE ativo=1 ORDER BY peso DESC, ordem, nome',
            []
        );

        const csrf = helpers.csrfToken(req);
        res.render('triagem/index', { servicos, prioridades, totemCfg, painelCfg, csrf, user: req.session.user });
    } catch (err) {
        console.error('Triagem:', err);
        res.status(500).send('Erro ao carregar triagem.');
    }
});

module.exports = router;
