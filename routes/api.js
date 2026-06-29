'use strict';

const express  = require('express');
const db       = require('../config/db');
const helpers  = require('../helpers');
const { requireAuth, requireRole } = require('../middleware/auth');
const router   = express.Router();

// ─── Helper: Get config map from a key-value table ──────────────────────────
async function getCfg(table) {
    const rows = await db.fetchAll('SELECT chave, valor FROM `' + table + '`', []);
    const cfg  = {};
    rows.forEach(function(r) { cfg[r.chave] = r.valor; });
    return cfg;
}

function cfgInt(cfg, key, def) {
    const v = parseInt(cfg[key]);
    return isNaN(v) ? def : v;
}

// ─── GET /api/painel ─────────────────────────────────────────────────────────
// Polling para o painel de TV — público
router.get('/painel', async function(req, res) {
    try {
        const cfg = await getCfg('painel_config');
        const max = cfgInt(cfg, 'max_historico', 10);

        const atual = await db.fetchOne(
            `SELECT s.id, s.codigo, s.nome_paciente, s.tipo,
                    sv.nome AS servico_nome,
                    g.numero AS guiche_numero, g.nome AS guiche_nome, g.tipo AS guiche_tipo
             FROM senhas s
             JOIN servicos sv ON sv.id = s.servico_id
             LEFT JOIN guiches g ON g.id = s.guiche_id
             WHERE s.status = 'chamando' AND DATE(s.chamado_em) = CURDATE()
             ORDER BY s.chamado_em DESC
             LIMIT 1`
        );

        const historico = await db.fetchAll(
            `SELECT codigo, nome_paciente, guiche_numero, guiche_nome, servico_nome, chamado_em
             FROM historico_chamadas
             WHERE DATE(chamado_em) = CURDATE()
             ORDER BY chamado_em DESC
             LIMIT ?`,
            [max]
        );

        res.json({ ok: true, atual: atual || null, historico, cfg });
    } catch (err) {
        console.error('API painel:', err);
        res.json({ ok: false, atual: null, historico: [], cfg: {} });
    }
});

// ─── GET /api/monitor ────────────────────────────────────────────────────────
// Visão geral das filas — público
router.get('/monitor', async function(req, res) {
    try {
        const servicos = await db.fetchAll(
            `SELECT sv.id, sv.nome, sv.sigla, sv.cor,
                    SUM(CASE WHEN s.status = 'aguardando'     THEN 1 ELSE 0 END)  AS aguardando,
                    SUM(CASE WHEN s.status = 'chamando'       THEN 1 ELSE 0 END)  AS chamando,
                    SUM(CASE WHEN s.status = 'em_atendimento' THEN 1 ELSE 0 END)  AS em_atendimento,
                    SUM(CASE WHEN s.status = 'atendido'       THEN 1 ELSE 0 END)  AS atendido,
                    SUM(CASE WHEN s.status = 'nao_compareceu' THEN 1 ELSE 0 END)  AS nao_compareceu,
                    MIN(CASE WHEN s.status = 'aguardando' THEN s.criado_em END)   AS primeiro_aguardando
             FROM servicos sv
             LEFT JOIN senhas s ON s.servico_id = sv.id AND DATE(s.criado_em) = CURDATE()
             WHERE sv.ativo = 1
             GROUP BY sv.id
             ORDER BY sv.ordem, sv.nome`,
            []
        );

        const guiches = await db.fetchAll(
            `SELECT g.id, g.numero, g.nome,
                    u.nome AS atendente,
                    s.codigo AS senha_atual, s.nome_paciente,
                    s.status AS senha_status
             FROM guiches g
             LEFT JOIN sessoes_atendimento sa ON sa.guiche_id = g.id AND sa.ativo = 1
             LEFT JOIN usuarios u ON u.id = sa.usuario_id
             LEFT JOIN senhas s ON s.guiche_id = g.id AND s.status IN ('chamando','em_atendimento')
                                  AND DATE(s.criado_em) = CURDATE()
             WHERE g.ativo = 1
             ORDER BY g.ordem, g.numero`,
            []
        );

        res.json({ ok: true, servicos, guiches });
    } catch (err) {
        console.error('API monitor:', err);
        res.json({ ok: false, servicos: [], guiches: [] });
    }
});

// ─── POST /api/senhas ────────────────────────────────────────────────────────
// Gera senha no totem — público
router.post('/senhas', async function(req, res) {
    try {
        await helpers.verificarResetAutomatico();

        const { servico_id, tipo, nome_paciente, documento, prioridade_id } = req.body;
        const servicoId  = parseInt(servico_id, 10);
        const prioId     = prioridade_id ? parseInt(prioridade_id, 10) : null;
        const tipoVal    = (tipo === 'prioridade' || prioId) ? 'prioridade' : 'normal';
        const nome       = (nome_paciente || '').toString().trim().slice(0, 120) || null;
        const doc        = (documento     || '').toString().trim().slice(0, 30)  || null;

        if (!servicoId) {
            return res.json({ ok: false, erro: 'Serviço inválido.' });
        }

        const servico = await db.fetchOne(
            'SELECT id, nome, sigla FROM servicos WHERE id = ? AND ativo = 1',
            [servicoId]
        );
        if (!servico) {
            return res.json({ ok: false, erro: 'Serviço não encontrado.' });
        }

        const numero = await helpers.proximoNumero(servicoId);
        const codigo = helpers.formatSenha(servico.sigla, numero);

        const id = await db.insert('senhas', {
            numero:         numero,
            sigla:          servico.sigla.toUpperCase(),
            codigo:         codigo,
            tipo:           tipoVal,
            prioridade_id:  prioId,
            nome_paciente:  nome,
            documento:      doc,
            servico_id:     servicoId,
            status:         'aguardando',
            criado_em:      new Date()
        });

        // Posição na fila
        const posRow = await db.fetchOne(
            `SELECT COUNT(*) AS pos FROM senhas
             WHERE servico_id = ? AND status = 'aguardando'
               AND tipo = 'normal' AND DATE(criado_em) = CURDATE()
               AND id <= ?`,
            [servicoId, id]
        );
        const posicao = posRow ? parseInt(posRow.pos) : 1;

        // Tempo estimado (2 min por pessoa na frente)
        const tempoMin = Math.max(0, (posicao - 1) * 2);

        const io = req._io || null;
        // (io is set on req below via middleware if needed — or we skip socket here)

        res.json({ ok: true, id, codigo, numero, sigla: servico.sigla, posicao, tempo_min: tempoMin });
    } catch (err) {
        console.error('API senhas POST:', err);
        res.json({ ok: false, erro: 'Erro ao gerar senha.' });
    }
});

// ─── GET /api/atendimento ────────────────────────────────────────────────────
// Estado atual do guichê — requer auth
router.get('/atendimento', requireAuth, async function(req, res) {
    try {
        await helpers.verificarResetAutomatico();

        const userId = req.session.user.id;

        const sessao = await db.fetchOne(
            `SELECT sa.guiche_id, g.numero AS guiche_numero, g.nome AS guiche_nome, g.tipo AS guiche_tipo
             FROM sessoes_atendimento sa
             JOIN guiches g ON g.id = sa.guiche_id
             WHERE sa.usuario_id = ? AND sa.ativo = 1 LIMIT 1`,
            [userId]
        );

        if (!sessao) {
            return res.json({ ok: false, erro: 'Sem sessão ativa.' });
        }

        // Current ticket being served
        const atual = await db.fetchOne(
            `SELECT s.id, s.codigo, s.nome_paciente, s.tipo, s.status, s.chamado_em,
                    sv.nome AS servico_nome
             FROM senhas s
             JOIN servicos sv ON sv.id = s.servico_id
             WHERE s.guiche_id = ? AND s.status IN ('chamando','em_atendimento')
               AND DATE(s.criado_em) = CURDATE()
             ORDER BY s.chamado_em DESC LIMIT 1`,
            [sessao.guiche_id]
        );

        // Queue counts per service
        const filas = await db.fetchAll(
            `SELECT sv.id, sv.nome, sv.sigla, sv.cor,
                    SUM(CASE WHEN s.tipo='prioridade' THEN 1 ELSE 0 END) AS prioridade,
                    SUM(CASE WHEN s.tipo='normal'     THEN 1 ELSE 0 END) AS normal,
                    COUNT(*) AS total
             FROM servicos sv
             LEFT JOIN senhas s ON s.servico_id = sv.id
                                AND s.status = 'aguardando'
                                AND DATE(s.criado_em) = CURDATE()
             WHERE sv.ativo = 1
             GROUP BY sv.id ORDER BY sv.ordem, sv.nome`,
            []
        );

        res.json({ ok: true, sessao, atual: atual || null, filas });
    } catch (err) {
        console.error('API atendimento GET:', err);
        res.json({ ok: false, erro: 'Erro ao carregar estado.' });
    }
});

// ─── POST /api/atendimento ───────────────────────────────────────────────────
// Ações do atendente — requer auth
router.post('/atendimento', requireAuth, async function(req, res) {
    try {
        if (!helpers.csrfCheck(req)) {
            return res.json({ ok: false, erro: 'Token inválido.' });
        }

        const userId = req.session.user.id;
        const action = req.body.action || '';
        const io     = req.app.get('io');

        const sessao = await db.fetchOne(
            `SELECT sa.guiche_id, g.numero AS guiche_numero, g.nome AS guiche_nome, g.tipo AS guiche_tipo
             FROM sessoes_atendimento sa
             JOIN guiches g ON g.id = sa.guiche_id
             WHERE sa.usuario_id = ? AND sa.ativo = 1 LIMIT 1`,
            [userId]
        );

        if (!sessao) {
            return res.json({ ok: false, erro: 'Sem sessão ativa. Selecione um guichê.' });
        }

        if (action === 'chamar_proximo' || action === 'chamar_especifico') {
            await helpers.verificarResetAutomatico();

            // Fura-fila: check per-user permission
            if (action === 'chamar_especifico') {
                const perfil = req.session.user.perfil;
                const temPermissao = perfil === 'admin' || perfil === 'gerente' ||
                    (await db.fetchOne('SELECT fura_fila FROM usuarios WHERE id=?', [userId]))?.fura_fila == 1;
                if (!temPermissao) {
                    return res.json({ ok: false, erro: 'Sem permissão para usar o fura-fila.' });
                }
            }

            // Fura-fila: block if ANY active ticket (chamando or em_atendimento)
            if (action === 'chamar_especifico') {
                const ativo = await db.fetchOne(
                    `SELECT id, codigo FROM senhas
                     WHERE guiche_id = ? AND status IN ('chamando','em_atendimento') AND DATE(criado_em) = CURDATE()
                     LIMIT 1`,
                    [sessao.guiche_id]
                );
                if (ativo) {
                    return res.json({
                        ok: false,
                        erro: 'Finalize o atendimento da senha ' + ativo.codigo + ' antes de usar o fura-fila.'
                    });
                }
            }

            // Chamar próximo: only block if attendance is in progress (chamando gets replaced)
            const emAtendimento = await db.fetchOne(
                `SELECT id, codigo FROM senhas
                 WHERE guiche_id = ? AND status = 'em_atendimento' AND DATE(criado_em) = CURDATE()
                 LIMIT 1`,
                [sessao.guiche_id]
            );
            if (emAtendimento) {
                return res.json({
                    ok: false,
                    erro: 'Finalize o atendimento da senha ' + emAtendimento.codigo + ' antes de chamar outra.'
                });
            }

            let senhaId = null;

            if (action === 'chamar_especifico') {
                senhaId = parseInt(req.body.senha_id, 10);
            } else {
                // Next: higher prioridade peso first, then FIFO
                const proxima = await db.fetchOne(
                    `SELECT s.id FROM senhas s
                     LEFT JOIN prioridades p ON p.id = s.prioridade_id
                     WHERE s.status = 'aguardando' AND DATE(s.criado_em) = CURDATE()
                     ORDER BY COALESCE(p.peso, 0) DESC, s.criado_em ASC
                     LIMIT 1`
                );
                if (proxima) senhaId = proxima.id;
            }

            if (!senhaId) {
                return res.json({ ok: false, erro: 'Nenhuma senha na fila.' });
            }

            const senha = await db.fetchOne(
                `SELECT s.*, sv.nome AS servico_nome FROM senhas s
                 JOIN servicos sv ON sv.id = s.servico_id
                 WHERE s.id = ? AND s.status = 'aguardando'`,
                [senhaId]
            );
            if (!senha) {
                return res.json({ ok: false, erro: 'Senha não disponível.' });
            }

            // Mark any previous 'chamando' ticket as nao_compareceu for this guiche
            await db.query(
                "UPDATE senhas SET status='nao_compareceu' WHERE guiche_id=? AND status='chamando' AND DATE(criado_em)=CURDATE()",
                [sessao.guiche_id]
            );

            await db.query(
                "UPDATE senhas SET status='chamando', guiche_id=?, usuario_id=?, chamado_em=NOW() WHERE id=?",
                [sessao.guiche_id, userId, senhaId]
            );

            await db.insert('historico_chamadas', {
                senha_id:       senhaId,
                codigo:         senha.codigo,
                nome_paciente:  senha.nome_paciente || null,
                guiche_id:      sessao.guiche_id,
                guiche_numero:  sessao.guiche_numero,
                guiche_nome:    sessao.guiche_nome,
                servico_nome:   senha.servico_nome,
                chamado_em:     new Date()
            });

            if (io) {
                io.to('painel').emit('nova_chamada', {
                    id:             senhaId,
                    codigo:         senha.codigo,
                    nome_paciente:  senha.nome_paciente || null,
                    guiche_numero:  sessao.guiche_numero,
                    guiche_nome:    sessao.guiche_nome,
                    guiche_tipo:    sessao.guiche_tipo  || 'Guichê',
                    servico_nome:   senha.servico_nome
                });
            }

            return res.json({ ok: true, senha: { id: senhaId, codigo: senha.codigo, nome_paciente: senha.nome_paciente } });
        }

        if (action === 'rechamar') {
            const senhaId = parseInt(req.body.senha_id, 10);
            const senha = await db.fetchOne(
                `SELECT s.*, sv.nome AS servico_nome FROM senhas s
                 JOIN servicos sv ON sv.id = s.servico_id
                 WHERE s.id = ? AND s.guiche_id = ? AND s.status IN ('chamando','em_atendimento')`,
                [senhaId, sessao.guiche_id]
            );
            if (!senha) return res.json({ ok: false, erro: 'Senha não encontrada.' });

            await db.insert('historico_chamadas', {
                senha_id:      senha.id,
                codigo:        senha.codigo,
                nome_paciente: senha.nome_paciente || null,
                guiche_id:     sessao.guiche_id,
                guiche_numero: sessao.guiche_numero,
                guiche_nome:   sessao.guiche_nome,
                servico_nome:  senha.servico_nome,
                chamado_em:    new Date()
            });

            if (io) {
                io.to('painel').emit('nova_chamada', {
                    id:            'r_' + senha.id + '_' + Date.now(),
                    codigo:        senha.codigo,
                    nome_paciente: senha.nome_paciente || null,
                    guiche_numero: sessao.guiche_numero,
                    guiche_nome:   sessao.guiche_nome,
                    guiche_tipo:   sessao.guiche_tipo  || 'Guichê',
                    servico_nome:  senha.servico_nome
                });
            }
            return res.json({ ok: true, senha: { id: senha.id, codigo: senha.codigo } });
        }

        if (action === 'iniciar') {
            const senhaId = parseInt(req.body.senha_id, 10);
            await db.query(
                "UPDATE senhas SET status='em_atendimento', inicio_atendimento=NOW() WHERE id=? AND guiche_id=?",
                [senhaId, sessao.guiche_id]
            );
            return res.json({ ok: true });
        }

        if (action === 'atendido') {
            const senhaId = parseInt(req.body.senha_id, 10);
            await db.query(
                "UPDATE senhas SET status='atendido', fim_atendimento=NOW() WHERE id=? AND guiche_id=?",
                [senhaId, sessao.guiche_id]
            );
            const svAtendidos = Array.isArray(req.body.servicos_atendidos) ? req.body.servicos_atendidos : [];
            for (const svId of svAtendidos) {
                const n = parseInt(svId, 10);
                if (n) await db.insert('senha_servicos_atendidos', {
                    senha_id: senhaId, servico_id: n,
                    guiche_id: sessao.guiche_id, usuario_id: userId
                });
            }
            if (io) io.to('painel').emit('guiche_update');
            return res.json({ ok: true });
        }

        if (action === 'nao_compareceu') {
            const senhaId = parseInt(req.body.senha_id, 10);
            await db.query(
                "UPDATE senhas SET status='nao_compareceu' WHERE id=? AND guiche_id=?",
                [senhaId, sessao.guiche_id]
            );
            if (io) io.to('painel').emit('guiche_update');
            return res.json({ ok: true });
        }

        if (action === 'redirecionar') {
            const senhaId    = parseInt(req.body.senha_id, 10);
            const servicoId  = parseInt(req.body.servico_id, 10);
            if (!servicoId) return res.json({ ok: false, erro: 'Serviço inválido.' });

            const servico = await db.fetchOne('SELECT sigla FROM servicos WHERE id=? AND ativo=1', [servicoId]);
            if (!servico) return res.json({ ok: false, erro: 'Serviço não encontrado.' });

            const numero = await helpers.proximoNumero(servicoId);
            const codigo = helpers.formatSenha(servico.sigla, numero);

            // Get original ticket data
            const orig = await db.fetchOne('SELECT tipo, nome_paciente FROM senhas WHERE id=?', [senhaId]);

            // Save services attended before redirect
            const svAtendidos = Array.isArray(req.body.servicos_atendidos) ? req.body.servicos_atendidos : [];
            for (const svId of svAtendidos) {
                const n = parseInt(svId, 10);
                if (n) await db.insert('senha_servicos_atendidos', {
                    senha_id: senhaId, servico_id: n,
                    guiche_id: sessao.guiche_id, usuario_id: userId
                });
            }
            // Mark original as redirected
            await db.query("UPDATE senhas SET status='nao_compareceu' WHERE id=?", [senhaId]);

            const novoId = await db.insert('senhas', {
                numero:         numero,
                sigla:          servico.sigla.toUpperCase(),
                codigo:         codigo,
                tipo:           orig ? orig.tipo : 'normal',
                nome_paciente:  orig ? orig.nome_paciente : null,
                servico_id:     servicoId,
                status:         'aguardando',
                criado_em:      new Date()
            });

            if (io) io.to('painel').emit('guiche_update');
            return res.json({ ok: true, novo_id: novoId, codigo });
        }

        if (action === 'encerrar_sessao') {
            await db.query(
                'UPDATE sessoes_atendimento SET ativo=0, encerrado_em=NOW() WHERE usuario_id=? AND ativo=1',
                [userId]
            );
            await db.query('UPDATE guiches SET usuario_id=NULL WHERE usuario_id=?', [userId]);
            if (io) io.to('painel').emit('guiche_update');
            return res.json({ ok: true });
        }

        if (action === 'lista_aguardando') {
            const lista = await db.fetchAll(
                `SELECT s.id, s.codigo, s.tipo, s.nome_paciente, s.criado_em,
                        sv.nome AS servico_nome, sv.cor
                 FROM senhas s
                 JOIN servicos sv ON sv.id = s.servico_id
                 WHERE s.status = 'aguardando' AND DATE(s.criado_em) = CURDATE()
                 ORDER BY FIELD(s.tipo,'prioridade','normal'), s.criado_em ASC
                 LIMIT 50`,
                []
            );
            return res.json({ ok: true, lista });
        }

        return res.json({ ok: false, erro: 'Ação desconhecida.' });
    } catch (err) {
        console.error('API atendimento POST:', err);
        res.json({ ok: false, erro: 'Erro interno.' });
    }
});

// ─── GET + POST /api/admin ───────────────────────────────────────────────────
// CRUD administrativo — requer admin ou gerente
const adminMiddleware = requireRole('admin', 'gerente');

router.get('/admin', adminMiddleware, async function(req, res) {
    const action = req.query.action || '';
    try {
        if (action === 'servicos') {
            const rows = await db.fetchAll('SELECT * FROM servicos ORDER BY ordem, nome', []);
            return res.json({ ok: true, servicos: rows });
        }
        if (action === 'guiches') {
            const rows = await db.fetchAll('SELECT * FROM guiches ORDER BY ordem, numero', []);
            return res.json({ ok: true, guiches: rows });
        }
        if (action === 'usuarios') {
            const rows = await db.fetchAll('SELECT id, nome, login, perfil, ativo, criado_em FROM usuarios ORDER BY nome', []);
            return res.json({ ok: true, usuarios: rows });
        }
        if (action === 'despacho_fila') {
            const senhas = await db.fetchAll(
                `SELECT s.id, s.codigo, s.tipo, s.nome_paciente, s.criado_em,
                        sv.nome AS servico_nome, sv.cor AS servico_cor,
                        p.nome AS prioridade_nome, p.cor AS prioridade_cor, p.icone AS prioridade_icone, p.peso
                 FROM senhas s
                 JOIN servicos sv ON sv.id = s.servico_id
                 LEFT JOIN prioridades p ON p.id = s.prioridade_id
                 WHERE s.status = 'aguardando' AND DATE(s.criado_em) = CURDATE()
                 ORDER BY COALESCE(p.peso, 0) DESC, s.criado_em ASC`,
                []
            );
            const guiches = await db.fetchAll('SELECT id, tipo, numero, nome FROM guiches WHERE ativo=1 ORDER BY ordem, numero', []);
            return res.json({ ok: true, senhas, guiches });
        }
        if (action === 'historico_resets') {
            const rows = await db.fetchAll(
                `SELECT hr.*, u.nome AS usuario_nome, sv.nome AS servico_nome
                 FROM historico_resets hr
                 LEFT JOIN usuarios u ON u.id = hr.usuario_id
                 LEFT JOIN servicos sv ON sv.id = hr.servico_id
                 ORDER BY hr.executado_em DESC LIMIT 30`,
                []
            );
            return res.json({ ok: true, historico: rows });
        }
        if (action === 'relatorios') {
            const { de, ate, servico_id } = req.query;
            const params = [];
            let where = 'WHERE 1=1';
            if (de)          { where += ' AND DATE(s.criado_em) >= ?'; params.push(de); }
            if (ate)         { where += ' AND DATE(s.criado_em) <= ?'; params.push(ate); }
            if (servico_id)  { where += ' AND s.servico_id = ?'; params.push(parseInt(servico_id)); }

            const resumo = await db.fetchOne(
                `SELECT
                    COUNT(*) AS total,
                    SUM(status='atendido')         AS atendido,
                    SUM(status='nao_compareceu')   AS nao_compareceu,
                    SUM(status='aguardando')        AS aguardando,
                    AVG(CASE WHEN chamado_em IS NOT NULL THEN TIMESTAMPDIFF(SECOND, criado_em, chamado_em) END) AS avg_espera_seg,
                    AVG(CASE WHEN fim_atendimento IS NOT NULL THEN TIMESTAMPDIFF(SECOND, inicio_atendimento, fim_atendimento) END) AS avg_atend_seg
                 FROM senhas s ` + where,
                params
            );

            const por_hora = await db.fetchAll(
                `SELECT HOUR(s.criado_em) AS hora, COUNT(*) AS total
                 FROM senhas s ` + where + ` GROUP BY HOUR(s.criado_em) ORDER BY hora`,
                params
            );

            const servicos = await db.fetchAll('SELECT id, nome FROM servicos ORDER BY ordem, nome', []);

            return res.json({ ok: true, resumo, por_hora, servicos });
        }
        return res.json({ ok: false, erro: 'Ação desconhecida.' });
    } catch (err) {
        console.error('API admin GET:', err);
        res.json({ ok: false, erro: 'Erro interno.' });
    }
});

router.post('/admin', adminMiddleware, async function(req, res) {
    if (!helpers.csrfCheck(req)) return res.json({ ok: false, erro: 'Token inválido.' });
    const action = req.body.action || '';
    const io     = req.app.get('io');
    try {
        // ── Serviços ────────────────────────────────────────────────────────
        if (action === 'servico_salvar') {
            const { id, nome, sigla, cor, icone, prioridade_habilitada, ativo, ordem } = req.body;
            const data = {
                nome:                  (nome   || '').trim(),
                sigla:                 (sigla  || '').trim().toUpperCase().slice(0,1),
                cor:                   (cor    || '#1a73e8').trim(),
                icone:                 (icone  || 'queue').trim(),
                prioridade_habilitada: prioridade_habilitada === '1' ? 1 : 0,
                ativo:                 ativo === '1' ? 1 : 0,
                ordem:                 parseInt(ordem) || 0
            };
            if (!data.nome || !data.sigla) return res.json({ ok: false, erro: 'Nome e sigla são obrigatórios.' });
            if (id) {
                await db.update('servicos', data, 'id = ?', [parseInt(id)]);
            } else {
                await db.insert('servicos', data);
            }
            if (io) io.to('painel').emit('config_update');
            return res.json({ ok: true });
        }
        if (action === 'servico_excluir') {
            const id = parseInt(req.body.id);
            await db.query('UPDATE servicos SET ativo=0 WHERE id=?', [id]);
            return res.json({ ok: true });
        }

        // ── Guichês ─────────────────────────────────────────────────────────
        if (action === 'guiche_salvar') {
            const { id, tipo, numero, nome, sigla, ativo, ordem } = req.body;
            const tipoVal   = (tipo  || 'Guichê').trim();
            const numeroVal = parseInt(numero) || 0;
            const nomeVal   = (nome  || (tipoVal + ' ' + numeroVal)).trim();
            const data = {
                tipo:   tipoVal,
                numero: numeroVal,
                nome:   nomeVal,
                sigla:  (sigla || '').trim(),
                ativo:  ativo === '1' ? 1 : 0,
                ordem:  parseInt(ordem) || 0
            };
            if (!nomeVal || !numeroVal) return res.json({ ok: false, erro: 'Tipo e número são obrigatórios.' });

            // Unicidade: tipo+numero já existe e está ativo?
            const editId = id ? parseInt(id) : 0;
            const existente = await db.fetchOne(
                'SELECT id FROM guiches WHERE tipo=? AND numero=? AND ativo=1 AND id != ?',
                [tipoVal, numeroVal, editId]
            );
            if (existente) {
                return res.json({ ok: false, erro: '"' + nomeVal + '" já existe e está ativo. Desative-o antes de criar outro.' });
            }

            if (editId) {
                await db.update('guiches', data, 'id = ?', [editId]);
            } else {
                await db.insert('guiches', data);
            }
            if (io) io.to('painel').emit('config_update');
            return res.json({ ok: true });
        }
        if (action === 'guiche_excluir') {
            const id = parseInt(req.body.id);
            await db.query('UPDATE guiches SET ativo=0 WHERE id=?', [id]);
            return res.json({ ok: true });
        }

        // ── Usuários ────────────────────────────────────────────────────────
        if (action === 'usuario_salvar') {
            const bcrypt = require('bcryptjs');
            const { id, nome, login, perfil, ativo, senha, fura_fila } = req.body;
            const perfilVal = ['admin','gerente','atendente','triagem'].includes(perfil) ? perfil : 'atendente';
            const data = {
                nome:      (nome  || '').trim(),
                login:     (login || '').trim(),
                perfil:    perfilVal,
                ativo:     ativo === '1' ? 1 : 0,
                fura_fila: (perfilVal === 'admin' || perfilVal === 'gerente') ? 1 : (fura_fila === '1' ? 1 : 0)
            };
            if (!data.nome || !data.login) return res.json({ ok: false, erro: 'Nome e login são obrigatórios.' });
            if (id) {
                if (senha && senha.trim()) data.senha = await bcrypt.hash(senha.trim(), 12);
                await db.update('usuarios', data, 'id = ?', [parseInt(id)]);
            } else {
                if (!senha || !senha.trim()) return res.json({ ok: false, erro: 'Senha obrigatória para novo usuário.' });
                data.senha = await bcrypt.hash(senha.trim(), 12);
                await db.insert('usuarios', data);
            }
            return res.json({ ok: true });
        }
        if (action === 'usuario_excluir') {
            const id = parseInt(req.body.id);
            if (id === req.session.user.id) return res.json({ ok: false, erro: 'Você não pode excluir seu próprio usuário.' });
            await db.query('UPDATE usuarios SET ativo=0 WHERE id=?', [id]);
            return res.json({ ok: true });
        }

        // ── Config Painel ───────────────────────────────────────────────────
        if (action === 'painel_config_salvar') {
            const campos = ['empresa_nome','cor_primaria','cor_secundaria','cor_fundo','cor_texto',
                            'media_tipo','media_url','som_habilitado','som_path','duracao_chamada_seg',
                            'max_historico','voz_habilitada','voz_tipo','voz_velocidade','voz_lingua','voz_nome'];
            for (const c of campos) {
                if (req.body[c] !== undefined) {
                    await db.query(
                        'INSERT INTO painel_config (chave,valor) VALUES (?,?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)',
                        [c, req.body[c] || '']
                    );
                }
            }
            // fura_fila_habilitado lives in configuracoes, not painel_config
            const furaVal = req.body.fura_fila_habilitado === '1' ? '1' : '0';
            await db.query(
                "INSERT INTO configuracoes (chave,valor) VALUES ('fura_fila_habilitado',?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)",
                [furaVal]
            );
            // Logo upload
            if (req.files && req.files.logo) {
                const logoPath = require('path').join(__dirname, '..', 'public', 'uploads');
                const nome = helpers.salvarUpload(req.files.logo, logoPath, ['image/jpeg','image/png','image/gif','image/webp','image/svg+xml']);
                if (nome) {
                    await db.query("INSERT INTO painel_config (chave,valor) VALUES ('logo_path',?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)", [nome]);
                }
            }
            if (io) io.to('painel').emit('config_update');
            return res.json({ ok: true });
        }

        // ── Config Totem ────────────────────────────────────────────────────
        if (action === 'totem_config_salvar') {
            const campos = ['titulo_boas_vindas','subtitulo','fundo_tipo','fundo_valor','cor_primaria','cor_texto',
                            'nome_habilitado','nome_obrigatorio','prioridade_habilitada','impressao_habilitada',
                            'tipo_impressora','impressao_auto','timeout_inatividade_seg','mostrar_posicao_fila',
                            'mostrar_tempo_estimado','servicos_visiveis'];
            for (const c of campos) {
                if (req.body[c] !== undefined) {
                    await db.query(
                        'INSERT INTO totem_config (chave,valor) VALUES (?,?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)',
                        [c, req.body[c] || '']
                    );
                }
            }
            if (req.files && req.files.logo) {
                const logoPath = require('path').join(__dirname, '..', 'public', 'uploads');
                const nome = helpers.salvarUpload(req.files.logo, logoPath, ['image/jpeg','image/png','image/gif','image/webp','image/svg+xml']);
                if (nome) {
                    await db.query("INSERT INTO totem_config (chave,valor) VALUES ('logo_path',?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)", [nome]);
                }
            }
            return res.json({ ok: true });
        }

        // ── Configurações gerais ────────────────────────────────────────────
        if (action === 'config_salvar') {
            const campos = ['reset_auto_habilitado','reset_auto_horario','reset_auto_servicos','fura_fila_habilitado'];
            for (const c of campos) {
                if (req.body[c] !== undefined) {
                    await db.query(
                        'INSERT INTO configuracoes (chave,valor) VALUES (?,?) ON DUPLICATE KEY UPDATE valor=VALUES(valor)',
                        [c, req.body[c] || '']
                    );
                }
            }
            return res.json({ ok: true });
        }

        // ── Prioridades ─────────────────────────────────────────────────────
        if (action === 'prioridade_salvar') {
            const { id, nome, descricao, icone, cor, peso } = req.body;
            const nomeVal = (nome || '').trim();
            if (!nomeVal) return res.json({ ok: false, erro: 'Nome obrigatório.' });
            const pesoVal = parseInt(peso);
            if (!pesoVal || pesoVal < 1 || pesoVal > 100) return res.json({ ok: false, erro: 'Peso deve ser entre 1 e 100.' });
            const data = {
                nome:      nomeVal,
                descricao: (descricao || '').trim() || null,
                icone:     (icone || 'priority_high').trim(),
                cor:       /^#[0-9a-fA-F]{6}$/.test(cor) ? cor : '#f59e0b',
                peso:      pesoVal
            };
            if (id) {
                await db.update('prioridades', data, 'id = ?', [parseInt(id)]);
            } else {
                data.ativo = 1;
                await db.insert('prioridades', data);
            }
            return res.json({ ok: true });
        }
        if (action === 'prioridade_toggle') {
            const id    = parseInt(req.body.id);
            const ativo = req.body.ativo === 1 || req.body.ativo === '1' ? 1 : 0;
            await db.update('prioridades', { ativo }, 'id = ?', [id]);
            return res.json({ ok: true });
        }

        // ── Despacho admin: chamar senha a um guichê sem sessão ────────────
        if (action === 'despacho_chamar') {
            await helpers.verificarResetAutomatico();
            const guicheId = parseInt(req.body.guiche_id, 10);
            const senhaId  = req.body.senha_id ? parseInt(req.body.senha_id, 10) : null;

            const guiche = await db.fetchOne('SELECT id, numero, nome, tipo FROM guiches WHERE id=? AND ativo=1', [guicheId]);
            if (!guiche) return res.json({ ok: false, erro: 'Guichê inválido.' });

            let targetId = senhaId;
            if (!targetId) {
                const proxima = await db.fetchOne(
                    `SELECT s.id FROM senhas s
                     LEFT JOIN prioridades p ON p.id = s.prioridade_id
                     WHERE s.status = 'aguardando' AND DATE(s.criado_em) = CURDATE()
                     ORDER BY COALESCE(p.peso, 0) DESC, s.criado_em ASC LIMIT 1`
                );
                if (!proxima) return res.json({ ok: false, erro: 'Nenhuma senha na fila.' });
                targetId = proxima.id;
            }

            const senha = await db.fetchOne(
                `SELECT s.*, sv.nome AS servico_nome FROM senhas s
                 JOIN servicos sv ON sv.id = s.servico_id
                 WHERE s.id = ? AND s.status = 'aguardando'`,
                [targetId]
            );
            if (!senha) return res.json({ ok: false, erro: 'Senha não disponível.' });

            // Release any chamando ticket at this guichê
            await db.query(
                "UPDATE senhas SET status='nao_compareceu' WHERE guiche_id=? AND status='chamando' AND DATE(criado_em)=CURDATE()",
                [guicheId]
            );

            await db.query(
                "UPDATE senhas SET status='chamando', guiche_id=?, usuario_id=?, chamado_em=NOW() WHERE id=?",
                [guicheId, req.session.user.id, targetId]
            );

            await db.insert('historico_chamadas', {
                senha_id:      targetId,
                codigo:        senha.codigo,
                nome_paciente: senha.nome_paciente || null,
                guiche_id:     guicheId,
                guiche_numero: guiche.numero,
                guiche_nome:   guiche.nome,
                servico_nome:  senha.servico_nome,
                chamado_em:    new Date()
            });

            if (io) {
                io.emit('nova_chamada', {
                    id:            targetId,
                    codigo:        senha.codigo,
                    nome_paciente: senha.nome_paciente || null,
                    guiche_numero: guiche.numero,
                    guiche_nome:   guiche.nome,
                    guiche_tipo:   guiche.tipo || 'Guichê',
                    servico_nome:  senha.servico_nome
                });
            }

            return res.json({ ok: true, senha: { id: targetId, codigo: senha.codigo, servico_nome: senha.servico_nome } });
        }

        // ── Reset senhas ────────────────────────────────────────────────────
        if (action === 'reset_senhas') {
            const servicoId = req.body.servico_id ? parseInt(req.body.servico_id) : null;
            const afetadas  = await helpers.executarReset('manual', servicoId, req.session.user.id);
            if (io) io.emit('guiche_update');
            return res.json({ ok: true, afetadas });
        }

        return res.json({ ok: false, erro: 'Ação desconhecida.' });
    } catch (err) {
        console.error('API admin POST:', err);
        res.json({ ok: false, erro: 'Erro interno: ' + err.message });
    }
});

module.exports = router;
