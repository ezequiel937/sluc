'use strict';

const express = require('express');
const db      = require('../config/db');
const router  = express.Router();

// GET /painel
router.get('/', async function(req, res) {
    try {
        const rows = await db.fetchAll('SELECT chave, valor FROM painel_config', []);
        const painelCfg = {};
        rows.forEach(function(r) { painelCfg[r.chave] = r.valor; });

        res.render('painel/index', { painelCfg });
    } catch (err) {
        console.error('Erro painel:', err);
        res.status(500).send('Erro ao carregar painel.');
    }
});

module.exports = router;
