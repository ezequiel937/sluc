'use strict';

const express    = require('express');
const db         = require('../config/db');
const helpers    = require('../helpers');
const { requireAuth } = require('../middleware/auth');
const router     = express.Router();

router.use(requireAuth);

// GET /atendimento
router.get('/', async function(req, res) {
    try {
        const userId = req.session.user.id;

        const sessao = await db.fetchOne(
            `SELECT sa.*, g.nome AS guiche_nome, g.sigla AS guiche_sigla
             FROM sessoes_atendimento sa
             JOIN guiches g ON g.id = sa.guiche_id
             WHERE sa.usuario_id = ? AND sa.ativo = 1
             LIMIT 1`,
            [userId]
        );

        if (!sessao) {
            return res.redirect('/atendimento/guiche');
        }

        const servicos = await db.fetchAll(
            'SELECT id, nome, sigla, cor FROM servicos WHERE ativo = 1 ORDER BY ordem, nome',
            []
        );

        // Fura-fila: admin/gerente always have it; atendente/triagem check per-user flag
        const perfil = req.session.user.perfil;
        let furaFila = false;
        if (perfil === 'admin' || perfil === 'gerente') {
            furaFila = true;
        } else {
            const userRow = await db.fetchOne('SELECT fura_fila FROM usuarios WHERE id=?', [userId]);
            furaFila = userRow && userRow.fura_fila == 1;
        }

        const csrf = helpers.csrfToken(req);

        res.render('atendimento/index', {
            sessao,
            servicos,
            furaFila,
            csrf,
            user: req.session.user
        });
    } catch (err) {
        console.error('Erro atendimento index:', err);
        res.status(500).send('Erro ao carregar tela de atendimento.');
    }
});

// GET /atendimento/guiche
router.get('/guiche', async function(req, res) {
    try {
        const userId = req.session.user.id;

        const guiches = await db.fetchAll(
            'SELECT id, nome, sigla FROM guiches WHERE ativo = 1 ORDER BY ordem, nome',
            []
        );

        const sessao = await db.fetchOne(
            `SELECT sa.*, g.nome AS guiche_nome, g.sigla AS guiche_sigla
             FROM sessoes_atendimento sa
             JOIN guiches g ON g.id = sa.guiche_id
             WHERE sa.usuario_id = ? AND sa.ativo = 1
             LIMIT 1`,
            [userId]
        );

        const csrf = helpers.csrfToken(req);

        res.render('atendimento/guiche', {
            guiches,
            sessao,
            csrf,
            user: req.session.user
        });
    } catch (err) {
        console.error('Erro atendimento guiche GET:', err);
        res.status(500).send('Erro ao carregar seleção de guichê.');
    }
});

// POST /atendimento/guiche
router.post('/guiche', async function(req, res) {
    try {
        if (!helpers.csrfCheck(req)) {
            return res.redirect('/atendimento/guiche');
        }

        const userId   = req.session.user.id;
        const guicheId = parseInt(req.body.guiche_id, 10);

        if (!guicheId) {
            return res.redirect('/atendimento/guiche');
        }

        // Verify guiche exists and is active
        const guiche = await db.fetchOne(
            'SELECT id FROM guiches WHERE id = ? AND ativo = 1',
            [guicheId]
        );
        if (!guiche) {
            return res.redirect('/atendimento/guiche');
        }

        // Close any existing active session for this user
        await db.query(
            'UPDATE sessoes_atendimento SET ativo = 0, encerrado_em = NOW() WHERE usuario_id = ? AND ativo = 1',
            [userId]
        );

        // Also release the guiche if it was held by this user
        await db.query(
            'UPDATE guiches SET usuario_id = NULL WHERE usuario_id = ?',
            [userId]
        );

        // Create new session
        await db.insert('sessoes_atendimento', {
            usuario_id: userId,
            guiche_id:  guicheId,
            iniciado_em: new Date(),
            ativo:       1
        });

        // Mark guiche as occupied
        await db.query(
            'UPDATE guiches SET usuario_id = ? WHERE id = ?',
            [userId, guicheId]
        );

        // Notify via socket
        const io = req.app.get('io');
        if (io) io.to('painel').emit('guiche_update');

        res.redirect('/atendimento');
    } catch (err) {
        console.error('Erro atendimento guiche POST:', err);
        res.status(500).send('Erro ao selecionar guichê.');
    }
});

module.exports = router;
