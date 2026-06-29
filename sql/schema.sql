-- FilaC — Schema do Banco de Dados
-- MySQL 5.7+ / MariaDB 10.3+

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ─── Usuários ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `usuarios` (
    `id`        INT UNSIGNED      NOT NULL AUTO_INCREMENT,
    `nome`      VARCHAR(100)      NOT NULL,
    `login`     VARCHAR(60)       NOT NULL,
    `senha`     VARCHAR(255)      NOT NULL,
    `perfil`    ENUM('admin','gerente','atendente','triagem') NOT NULL DEFAULT 'atendente',
    `ativo`     TINYINT(1)        NOT NULL DEFAULT 1,
    `criado_em` DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_login` (`login`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Serviços ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `servicos` (
    `id`                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `nome`                 VARCHAR(100) NOT NULL,
    `sigla`                CHAR(1)      NOT NULL,
    `cor`                  CHAR(7)      NOT NULL DEFAULT '#1a73e8',
    `icone`                VARCHAR(50)  NOT NULL DEFAULT 'medical_services',
    `prioridade_habilitada` TINYINT(1)  NOT NULL DEFAULT 1,
    `ativo`                TINYINT(1)   NOT NULL DEFAULT 1,
    `ordem`                SMALLINT     NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uq_sigla` (`sigla`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Prioridades ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `prioridades` (
    `id`        INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `nome`      VARCHAR(100) NOT NULL,
    `descricao` VARCHAR(200) NULL,
    `icone`     VARCHAR(50)  NOT NULL DEFAULT 'priority_high',
    `cor`       CHAR(7)      NOT NULL DEFAULT '#f59e0b',
    `peso`      TINYINT UNSIGNED NOT NULL DEFAULT 10,
    `ativo`     TINYINT(1) NOT NULL DEFAULT 1,
    `ordem`     SMALLINT NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `prioridades` (id,nome,descricao,icone,cor,peso,ativo,ordem) VALUES
    (1,'Idoso +65 anos','Pessoa com 65 anos ou mais','elderly','#ef4444',30,1,1),
    (2,'Gestante / Lactante','Gestante ou mãe amamentando','pregnant_woman','#8b5cf6',20,1,2),
    (3,'PCD','Pessoa com Deficiência','accessible','#3b82f6',10,1,3);

-- ─── Guichês ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `guiches` (
    `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `tipo`       VARCHAR(50)  NOT NULL DEFAULT 'Guichê',
    `numero`     SMALLINT     NOT NULL,
    `nome`       VARCHAR(100) NOT NULL,
    `sigla`      VARCHAR(20)  NULL,
    `ativo`      TINYINT(1)   NOT NULL DEFAULT 1,
    `ordem`      SMALLINT     NOT NULL DEFAULT 0,
    `usuario_id` INT UNSIGNED NULL,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Senhas / Tickets ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `senhas` (
    `id`                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `numero`             SMALLINT UNSIGNED NOT NULL,
    `sigla`              CHAR(1)      NOT NULL,
    `codigo`             VARCHAR(4)   NOT NULL,
    `tipo`               ENUM('normal','prioridade') NOT NULL DEFAULT 'normal',
    `prioridade_id`      INT UNSIGNED NULL,
    `nome_paciente`      VARCHAR(120) NULL,
    `servico_id`         INT UNSIGNED NOT NULL,
    `status`             ENUM('aguardando','chamando','em_atendimento','atendido','nao_compareceu') NOT NULL DEFAULT 'aguardando',
    `guiche_id`          INT UNSIGNED NULL,
    `usuario_id`         INT UNSIGNED NULL,
    `criado_em`          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `chamado_em`         DATETIME     NULL,
    `inicio_atendimento` DATETIME     NULL,
    `fim_atendimento`    DATETIME     NULL,
    PRIMARY KEY (`id`),
    KEY `idx_status_data`      (`status`, `criado_em`),
    KEY `idx_servico_status`   (`servico_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Histórico de Chamadas (painel) ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `historico_chamadas` (
    `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `senha_id`      INT UNSIGNED NOT NULL,
    `codigo`        VARCHAR(4)   NOT NULL,
    `nome_paciente` VARCHAR(120) NULL,
    `guiche_id`     INT UNSIGNED NOT NULL,
    `guiche_numero` SMALLINT     NOT NULL,
    `guiche_nome`   VARCHAR(100) NULL,
    `servico_nome`  VARCHAR(100) NULL,
    `chamado_em`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_chamado_em` (`chamado_em`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Sessões de Atendimento ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `sessoes_atendimento` (
    `id`           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `usuario_id`   INT UNSIGNED NOT NULL,
    `guiche_id`    INT UNSIGNED NOT NULL,
    `iniciado_em`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `encerrado_em` DATETIME     NULL,
    `ativo`        TINYINT(1)   NOT NULL DEFAULT 1,
    PRIMARY KEY (`id`),
    KEY `idx_usuario_ativo` (`usuario_id`, `ativo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Serviços Atendidos por Senha ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `senha_servicos_atendidos` (
    `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `senha_id`    INT UNSIGNED NOT NULL,
    `servico_id`  INT UNSIGNED NOT NULL,
    `guiche_id`   INT UNSIGNED NOT NULL,
    `usuario_id`  INT UNSIGNED NOT NULL,
    `atendido_em` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_senha` (`senha_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Histórico de Resets ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS `historico_resets` (
    `id`              INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `tipo`            ENUM('manual','automatico') NOT NULL,
    `servico_id`      INT UNSIGNED NULL,
    `usuario_id`      INT UNSIGNED NULL,
    `senhas_afetadas` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    `executado_em`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Configurações gerais (key-value) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS `configuracoes` (
    `chave`    VARCHAR(60)  NOT NULL,
    `valor`    TEXT         NULL,
    `descricao` VARCHAR(200) NULL,
    PRIMARY KEY (`chave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Configuração do Painel (key-value) ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS `painel_config` (
    `chave` VARCHAR(60) NOT NULL,
    `valor` TEXT        NULL,
    PRIMARY KEY (`chave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Configuração do Totem (key-value) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS `totem_config` (
    `chave` VARCHAR(60) NOT NULL,
    `valor` TEXT        NULL,
    PRIMARY KEY (`chave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─── Dados iniciais ──────────────────────────────────────────────────────────

INSERT IGNORE INTO `configuracoes` (`chave`, `valor`, `descricao`) VALUES
('reset_auto_habilitado',  '0',     'Reset automático habilitado'),
('reset_auto_horario',     '00:00', 'Horário do reset automático (HH:MM)'),
('reset_auto_servicos',    'todos', 'Serviços para reset: "todos" ou IDs separados por vírgula'),
('reset_ultimo_executado', '',      'Último reset automático executado'),
('fura_fila_habilitado',   '0',     'Permite atendente chamar senha fora de ordem');

INSERT IGNORE INTO `painel_config` (`chave`, `valor`) VALUES
('empresa_nome',         'FilaC'),
('logo_path',            ''),
('cor_primaria',         '#1a73e8'),
('cor_secundaria',       '#fbbc04'),
('cor_fundo',            '#0d1117'),
('cor_texto',            '#ffffff'),
('media_tipo',           'nenhum'),
('media_url',            ''),
('som_habilitado',       '1'),
('som_path',             ''),
('duracao_chamada_seg',  '8'),
('max_historico',        '10'),
('voz_habilitada',       '0'),
('voz_tipo',             'codigo_e_guiche'),
('voz_velocidade',       '1.0'),
('voz_lingua',           'pt-BR');

INSERT IGNORE INTO `totem_config` (`chave`, `valor`) VALUES
('titulo_boas_vindas',      'Bem-vindo!'),
('subtitulo',               'Toque para iniciar'),
('logo_path',               ''),
('fundo_tipo',              'cor'),
('fundo_valor',             '#f0f4fc'),
('cor_primaria',            '#1a73e8'),
('cor_texto',               '#202124'),
('nome_habilitado',         '0'),
('nome_obrigatorio',        '0'),
('prioridade_habilitada',   '1'),
('impressao_habilitada',    '1'),
('tipo_impressora',         'normal'),
('impressao_auto',          '0'),
('timeout_inatividade_seg', '30'),
('mostrar_posicao_fila',    '1'),
('mostrar_tempo_estimado',  '1'),
('servicos_visiveis',       '');
