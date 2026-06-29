'use strict';

const express  = require('express');
const db       = require('../config/db');
const helpers  = require('../helpers');
const { requireRole } = require('../middleware/auth');
const router   = express.Router();

router.use(requireRole('admin', 'gerente'));

async function getCfg(table) {
    const rows = await db.fetchAll('SELECT chave, valor FROM `' + table + '`', []);
    const cfg  = {};
    rows.forEach(function(r) { cfg[r.chave] = r.valor; });
    return cfg;
}

// ─── Dashboard ───────────────────────────────────────────────────────────────
router.get(['/', '/index'], async function(req, res) {
    try {
        const hoje = await db.fetchOne(
            `SELECT
                COUNT(*) AS total,
                SUM(status='atendido')       AS atendido,
                SUM(status='aguardando')     AS aguardando,
                SUM(status='em_atendimento') AS em_atendimento,
                SUM(status='nao_compareceu') AS nao_compareceu,
                AVG(CASE WHEN chamado_em IS NOT NULL THEN TIMESTAMPDIFF(SECOND, criado_em, chamado_em) END) AS avg_espera
             FROM senhas WHERE DATE(criado_em) = CURDATE()`,
            []
        );

        const servicos = await db.fetchAll(
            `SELECT sv.nome, sv.sigla, sv.cor,
                    SUM(s.status='aguardando') AS aguardando,
                    SUM(s.status='atendido')   AS atendido
             FROM servicos sv
             LEFT JOIN senhas s ON s.servico_id = sv.id AND DATE(s.criado_em) = CURDATE()
             WHERE sv.ativo = 1 GROUP BY sv.id ORDER BY sv.ordem, sv.nome`,
            []
        );

        const guiches = await db.fetchAll(
            `SELECT g.numero, g.nome,
                    u.nome AS atendente,
                    sa.iniciado_em
             FROM guiches g
             LEFT JOIN sessoes_atendimento sa ON sa.guiche_id = g.id AND sa.ativo = 1
             LEFT JOIN usuarios u ON u.id = sa.usuario_id
             WHERE g.ativo = 1 ORDER BY g.ordem, g.numero`,
            []
        );

        const cfg    = await getCfg('configuracoes');
        const csrf   = helpers.csrfToken(req);

        res.render('admin/index', { hoje, servicos, guiches, cfg, csrf, active: 'dashboard' });
    } catch (err) {
        console.error('Admin index:', err);
        res.status(500).send('Erro ao carregar dashboard.');
    }
});

// ─── Serviços ────────────────────────────────────────────────────────────────
router.get('/servicos', async function(req, res) {
    try {
        const servicos = await db.fetchAll('SELECT * FROM servicos ORDER BY ordem, nome', []);
        const csrf     = helpers.csrfToken(req);
        res.render('admin/servicos', { servicos, csrf, active: 'servicos' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Guichês ─────────────────────────────────────────────────────────────────
const TIPOS_PREDEFINIDOS = [
    { nome: 'Guichê',       icone: 'desk' },
    { nome: 'Sala',         icone: 'meeting_room' },
    { nome: 'Box',          icone: 'inventory_2' },
    { nome: 'Balcão',       icone: 'storefront' },
    { nome: 'Consultório',  icone: 'medical_services' },
    { nome: 'Cabine',       icone: 'call_split' },
    { nome: 'Caixa',        icone: 'point_of_sale' },
];
const TIPO_ICONS = {};
TIPOS_PREDEFINIDOS.forEach(function(t) { TIPO_ICONS[t.nome] = t.icone; });

router.get('/guiches', async function(req, res) {
    try {
        const guiches = await db.fetchAll('SELECT * FROM guiches ORDER BY tipo, numero', []);
        const csrf    = helpers.csrfToken(req);
        res.render('admin/guiches', { guiches, csrf, active: 'guiches', TIPOS_PREDEFINIDOS, TIPO_ICONS });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Usuários ────────────────────────────────────────────────────────────────
router.get('/usuarios', requireRole('admin'), async function(req, res) {
    try {
        const usuarios = await db.fetchAll(
            'SELECT id, nome, login, perfil, ativo, fura_fila, criado_em FROM usuarios ORDER BY nome',
            []
        );
        const csrf = helpers.csrfToken(req);
        res.render('admin/usuarios', { usuarios, csrf, active: 'usuarios' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Config Painel ────────────────────────────────────────────────────────────
router.get('/painel-config', async function(req, res) {
    try {
        const cfg    = await getCfg('painel_config');
        const extras = await getCfg('configuracoes');
        cfg.fura_fila_habilitado = extras.fura_fila_habilitado || '0';
        const csrf = helpers.csrfToken(req);
        res.render('admin/painel-config', { cfg, csrf, active: 'painel-config' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Config Totem ─────────────────────────────────────────────────────────────
router.get('/totem-config', async function(req, res) {
    try {
        const cfg      = await getCfg('totem_config');
        const servicos = await db.fetchAll('SELECT id, nome, sigla FROM servicos WHERE ativo=1 ORDER BY ordem, nome', []);
        const csrf     = helpers.csrfToken(req);
        const visiveis = (cfg.servicos_visiveis || '').split(',').map(Number).filter(Boolean);
        res.render('admin/totem-config', { cfg, servicos, visiveis, csrf, active: 'totem-config' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Prioridades ─────────────────────────────────────────────────────────────
router.get('/prioridades', async function(req, res) {
    try {
        const prioridades = await db.fetchAll('SELECT * FROM prioridades ORDER BY peso DESC, ordem, nome', []);
        const csrf = helpers.csrfToken(req);
        res.render('admin/prioridades', { prioridades, csrf, active: 'prioridades' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Despacho ─────────────────────────────────────────────────────────────────
router.get('/despacho', async function(req, res) {
    try {
        const guiches = await db.fetchAll('SELECT id, tipo, numero, nome FROM guiches WHERE ativo=1 ORDER BY ordem, numero', []);
        const csrf    = helpers.csrfToken(req);
        res.render('admin/despacho', { guiches, csrf, active: 'despacho' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Relatórios ───────────────────────────────────────────────────────────────
router.get('/relatorios', async function(req, res) {
    try {
        const servicos = await db.fetchAll('SELECT id, nome FROM servicos ORDER BY ordem, nome', []);
        const csrf     = helpers.csrfToken(req);
        res.render('admin/relatorios', { servicos, csrf, active: 'relatorios' });
    } catch (err) { res.status(500).send('Erro.'); }
});

// ─── Exportar CSV ─────────────────────────────────────────────────────────────
router.get('/relatorios/exportar', async function(req, res) {
    try {
        const { de, ate, servico_id } = req.query;
        const params = [];
        let where = 'WHERE 1=1';
        if (de)         { where += ' AND DATE(s.criado_em) >= ?'; params.push(de); }
        if (ate)        { where += ' AND DATE(s.criado_em) <= ?'; params.push(ate); }
        if (servico_id) { where += ' AND s.servico_id = ?'; params.push(parseInt(servico_id)); }

        const rows = await db.fetchAll(
            `SELECT s.id, s.codigo, s.tipo, s.nome_paciente, s.status,
                    sv.nome AS servico, g.nome AS guiche,
                    u.nome AS atendente,
                    s.criado_em, s.chamado_em, s.inicio_atendimento, s.fim_atendimento,
                    TIMESTAMPDIFF(SECOND, s.criado_em, s.chamado_em) AS espera_seg,
                    TIMESTAMPDIFF(SECOND, s.inicio_atendimento, s.fim_atendimento) AS atend_seg
             FROM senhas s
             JOIN servicos sv ON sv.id = s.servico_id
             LEFT JOIN guiches g ON g.id = s.guiche_id
             LEFT JOIN usuarios u ON u.id = s.usuario_id
             ${where}
             ORDER BY s.criado_em DESC
             LIMIT 10000`,
            params
        );

        const header = ['ID','Código','Tipo','Nome','Status','Serviço','Guichê','Atendente','Criado em','Chamado em','Início atend.','Fim atend.','Espera (s)','Atend. (s)'];
        const lines  = [header.join(';')];

        rows.forEach(function(r) {
            lines.push([
                r.id, r.codigo, r.tipo, r.nome_paciente || '', r.status,
                r.servico, r.guiche || '', r.atendente || '',
                r.criado_em ? new Date(r.criado_em).toISOString() : '',
                r.chamado_em ? new Date(r.chamado_em).toISOString() : '',
                r.inicio_atendimento ? new Date(r.inicio_atendimento).toISOString() : '',
                r.fim_atendimento ? new Date(r.fim_atendimento).toISOString() : '',
                r.espera_seg || '', r.atend_seg || ''
            ].map(function(v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(';'));
        });

        const csv = '﻿' + lines.join('\r\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="sluc-relatorio-' + (de || 'sem-data') + '.csv"');
        res.send(csv);
    } catch (err) {
        console.error('Export CSV:', err);
        res.status(500).send('Erro ao exportar.');
    }
});

module.exports = router;
