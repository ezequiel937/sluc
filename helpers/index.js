const db     = require('../config/db');
const crypto = require('crypto');
const path   = require('path');
const fs     = require('fs');

function formatSenha(sigla, numero) {
    return String(sigla).toUpperCase() + String(numero).padStart(3, '0');
}

function tempoEspera(criadoEm) {
    if (!criadoEm) return '—';
    const diff = Math.max(0, Math.floor((Date.now() - new Date(criadoEm).getTime()) / 1000));
    if (diff < 60)   return diff + 's';
    if (diff < 3600) return Math.floor(diff / 60) + 'min';
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    return h + 'h' + (m > 0 ? ' ' + m + 'min' : '');
}

function e(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

async function proximoNumero(servicoId) {
    const row = await db.fetchOne(
        'SELECT MAX(numero) AS ultimo FROM senhas WHERE servico_id = ? AND DATE(criado_em) = CURDATE()',
        [servicoId]
    );
    return (row && row.ultimo ? parseInt(row.ultimo) : 0) + 1;
}

async function verificarResetAutomatico() {
    try {
        const hab = await db.fetchOne("SELECT valor FROM configuracoes WHERE chave='reset_auto_habilitado'");
        if (!hab || hab.valor !== '1') return;

        const horRow  = await db.fetchOne("SELECT valor FROM configuracoes WHERE chave='reset_auto_horario'");
        const ultRow  = await db.fetchOne("SELECT valor FROM configuracoes WHERE chave='reset_ultimo_executado'");
        const horario = (horRow && horRow.valor) ? horRow.valor : '00:00';
        const ultimo  = (ultRow && ultRow.valor) ? ultRow.valor : '';
        const hoje    = new Date().toISOString().slice(0, 10);
        const agora   = new Date().toTimeString().slice(0, 5);

        if (agora >= horario && ultimo !== hoje + ' ' + horario) {
            await executarReset('automatico', null, null);
            await db.query(
                "INSERT INTO configuracoes (chave, valor) VALUES ('reset_ultimo_executado', ?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)",
                [hoje + ' ' + horario]
            );
        }
    } catch(err) {
        console.error('Erro no reset automático:', err.message);
    }
}

async function executarReset(tipo, servicoId, usuarioId) {
    let where  = "status IN ('aguardando','chamando') AND DATE(criado_em) = CURDATE()";
    let params = [];

    if (servicoId) {
        where += ' AND servico_id = ?';
        params.push(servicoId);
    } else {
        const srvRow = await db.fetchOne("SELECT valor FROM configuracoes WHERE chave='reset_auto_servicos'");
        const autoServicos = (srvRow && srvRow.valor) ? srvRow.valor : 'todos';
        if (autoServicos !== 'todos' && tipo === 'automatico') {
            const ids = autoServicos.split(',').map(Number).filter(Boolean);
            if (ids.length) {
                where += ' AND servico_id IN (' + ids.map(function() { return '?'; }).join(',') + ')';
                params = params.concat(ids);
            }
        }
    }

    const countRow = await db.fetchOne('SELECT COUNT(*) AS n FROM senhas WHERE ' + where, params);
    const afetadas = countRow ? parseInt(countRow.n) : 0;

    if (afetadas > 0) {
        await db.query("UPDATE senhas SET status='nao_compareceu' WHERE " + where, params);
    }

    await db.insert('historico_resets', {
        tipo:             tipo,
        servico_id:       servicoId || null,
        usuario_id:       usuarioId || null,
        senhas_afetadas:  afetadas
    });

    return afetadas;
}

function salvarUpload(file, destDir, mimes) {
    if (!file) return null;
    if (!mimes.includes(file.mimetype)) return null;
    const ext  = path.extname(file.name).toLowerCase();
    const nome = crypto.randomBytes(16).toString('hex') + ext;
    const dest = path.join(destDir, nome);
    file.mv(dest, function(err) { if (err) console.error('Upload error:', err); });
    return nome;
}

function csrfToken(req) {
    if (!req.session.csrf) {
        req.session.csrf = crypto.randomBytes(32).toString('hex');
    }
    return req.session.csrf;
}

function csrfCheck(req) {
    const token = req.body._csrf || req.headers['x-csrf-token'] || '';
    return token && req.session.csrf && req.session.csrf === token;
}

module.exports = {
    formatSenha,
    tempoEspera,
    e,
    proximoNumero,
    verificarResetAutomatico,
    executarReset,
    salvarUpload,
    csrfToken,
    csrfCheck
};
