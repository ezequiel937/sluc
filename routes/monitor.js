'use strict';

const express = require('express');
const db      = require('../config/db');
const router  = express.Router();

// GET /monitor
router.get('/', async function(req, res) {
    try {
        const rows = await db.fetchAll('SELECT chave, valor FROM painel_config', []);
        const painelCfg = {};
        rows.forEach(function(r) { painelCfg[r.chave] = r.valor; });

        res.render('monitor/index', { painelCfg });
    } catch (err) {
        console.error('Erro monitor:', err);
        res.status(500).send('Erro ao carregar monitor.');
    }
});

module.exports = router;
