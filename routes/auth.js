'use strict';

const express  = require('express');
const bcrypt   = require('bcryptjs');
const db       = require('../config/db');
const helpers  = require('../helpers');
const router   = express.Router();

// GET /login
router.get('/login', function(req, res) {
    if (req.session.user) {
        const perfil = req.session.user.perfil;
        if (perfil === 'atendente') return res.redirect('/atendimento');
        if (perfil === 'triagem')   return res.redirect('/triagem');
        return res.redirect('/admin');
    }
    const error = req.session.flashError || null;
    delete req.session.flashError;
    res.render('auth/login', {
        csrf:  helpers.csrfToken(req),
        error: error
    });
});

// POST /login
router.post('/login', async function(req, res) {
    try {
        if (!helpers.csrfCheck(req)) {
            req.session.flashError = 'Token inválido. Tente novamente.';
            return res.redirect('/login');
        }

        const { login, senha } = req.body;

        if (!login || !senha) {
            req.session.flashError = 'Preencha login e senha.';
            return res.redirect('/login');
        }

        const usuario = await db.fetchOne(
            'SELECT id, nome, login, senha, perfil, ativo FROM usuarios WHERE login = ? LIMIT 1',
            [login.trim()]
        );

        if (!usuario || !usuario.ativo) {
            req.session.flashError = 'Usuário ou senha inválidos.';
            return res.redirect('/login');
        }

        const senhaOk = await bcrypt.compare(senha, usuario.senha);
        if (!senhaOk) {
            req.session.flashError = 'Usuário ou senha inválidos.';
            return res.redirect('/login');
        }

        req.session.user = {
            id:     usuario.id,
            nome:   usuario.nome,
            login:  usuario.login,
            perfil: usuario.perfil
        };

        // Refresh CSRF token after login
        delete req.session.csrf;

        if (usuario.perfil === 'atendente') {
            return res.redirect('/atendimento');
        }
        if (usuario.perfil === 'triagem') {
            return res.redirect('/triagem');
        }
        return res.redirect('/admin');

    } catch (err) {
        console.error('Erro no login:', err);
        req.session.flashError = 'Erro interno. Tente novamente.';
        return res.redirect('/login');
    }
});

// GET /logout
router.get('/logout', function(req, res) {
    req.session.destroy(function() {
        res.redirect('/login');
    });
});

module.exports = router;
