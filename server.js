require('dotenv').config();
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const session    = require('express-session');
const fileUpload = require('express-fileupload');
const path       = require('path');
const fs         = require('fs');

const db         = require('./config/db');
const helpers    = require('./helpers');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server);

// ── View engine ──────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ── Middlewares ───────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(fileUpload({ limits: { fileSize: 20 * 1024 * 1024 }, useTempFiles: false }));

// Sessão
app.use(session({
    secret: process.env.SESSION_SECRET || 'sluc_secret_2024',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, maxAge: 8 * 60 * 60 * 1000 }
}));

// Variáveis globais para templates
app.use(function(req, res, next) {
    res.locals.APP_URL  = process.env.APP_URL || '';
    res.locals.APP_NAME = process.env.APP_NAME || 'Sluc';
    res.locals.user     = req.session.user || null;
    res.locals.e        = helpers.e;
    next();
});

// ── Socket.io — painel em tempo real ────────────────────
io.on('connection', function(socket) {
    socket.join('painel');
});

// Exporta io para uso nas rotas
app.set('io', io);

// ── Rotas ─────────────────────────────────────────────────
app.use('/',             require('./routes/totem'));
app.use('/',             require('./routes/auth'));
app.use('/painel',       require('./routes/painel'));
app.use('/monitor',      require('./routes/monitor'));
app.use('/atendimento',  require('./routes/atendimento'));
app.use('/triagem',      require('./routes/triagem'));
app.use('/admin',        require('./routes/admin'));
app.use('/api',          require('./routes/api'));

// 404
app.use(function(req, res) {
    res.status(404).render('errors/404');
});

// Erro genérico
app.use(function(err, req, res, next) {
    console.error(err);
    res.status(500).send('Erro interno do servidor.');
});

// ── Auto-migrate: garantir colunas novas ─────────────────
async function autoMigrate() {
    try {
        await db.query('ALTER TABLE usuarios ADD COLUMN fura_fila TINYINT(1) NOT NULL DEFAULT 0');
    } catch(e) { /* coluna já existe */ }
    // admin e gerente recebem fura_fila=1 automaticamente
    await db.query("UPDATE usuarios SET fura_fila=1 WHERE perfil IN ('admin','gerente') AND fura_fila=0");
}

// ── Inicializa ────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, async function() {
    console.log('Sluc rodando em http://localhost:' + PORT);
    await autoMigrate();
});

module.exports = { app, io };
