-- ============================================================
-- USUARIOS E ESPACOS DE TRABALHO
-- ============================================================

CREATE TABLE usuarios (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    nome          VARCHAR(150) NOT NULL,
    email         VARCHAR(255) NOT NULL,
    senha_hash    VARCHAR(255) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sessoes (
    id          CHAR(36)     NOT NULL,
    Usuario_id  BIGINT       NOT NULL,
    expira_em   DATETIME(3)  NOT NULL,
    criado_em   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ip_address  VARCHAR(45)  NULL,
    user_agent  VARCHAR(500) NULL,
    PRIMARY KEY (id),
    KEY idx_sessoes_usuario (Usuario_id),
    KEY idx_sessoes_expira_em (expira_em),
    CONSTRAINT fk_sessoes_usuario
        FOREIGN KEY (Usuario_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE espacos_trabalho (
    id                    BIGINT       NOT NULL AUTO_INCREMENT,
    nome                  VARCHAR(150) NOT NULL,
    descricao             TEXT         NULL,
    Usuario_criador_id    BIGINT       NOT NULL,
    PRIMARY KEY (id),
    KEY idx_espacos_criador (Usuario_criador_id),
    CONSTRAINT fk_espacos_criador
        FOREIGN KEY (Usuario_criador_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE membros_espaco (
    id                      BIGINT NOT NULL AUTO_INCREMENT,
    Espaco_trabalho_id      BIGINT NOT NULL,
    Usuario_id              BIGINT NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_membros_espaco (Espaco_trabalho_id, Usuario_id),
    KEY idx_membros_usuario (Usuario_id),
    CONSTRAINT fk_membros_espaco
        FOREIGN KEY (Espaco_trabalho_id) REFERENCES espacos_trabalho (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_membros_usuario
        FOREIGN KEY (Usuario_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- ENTIDADES E CAMPOS
-- ============================================================

CREATE TABLE entidades (
    id                    BIGINT       NOT NULL AUTO_INCREMENT,
    Espaco_trabalho_id    BIGINT       NOT NULL,
    nome                  VARCHAR(150) NOT NULL,
    descricao             TEXT         NULL,
    Usuario_criador_id    BIGINT       NOT NULL,
    PRIMARY KEY (id),
    KEY idx_entidades_espaco (Espaco_trabalho_id),
    KEY idx_entidades_criador (Usuario_criador_id),
    CONSTRAINT fk_entidades_espaco
        FOREIGN KEY (Espaco_trabalho_id) REFERENCES espacos_trabalho (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_entidades_criador
        FOREIGN KEY (Usuario_criador_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE campos_entidade (
    id                    BIGINT       NOT NULL AUTO_INCREMENT,
    Entidade_id           BIGINT       NOT NULL,
    Entidade_destino_id   BIGINT       NULL,
    nome                  VARCHAR(150) NOT NULL,
    chave                 VARCHAR(100) NOT NULL,
    tipo                  VARCHAR(50)  NOT NULL,
    descricao             TEXT         NULL,
    configuracao          JSON         NULL,
    valor_padrao          JSON         NULL,
    obrigatorio           BOOLEAN      NOT NULL DEFAULT FALSE,
    unico                 BOOLEAN      NOT NULL DEFAULT FALSE,
    indexado              BOOLEAN      NOT NULL DEFAULT FALSE,
    ordem                 INT          NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_campos_entidade_chave (Entidade_id, chave),
    KEY idx_campos_entidade_ordem (Entidade_id, ordem),
    KEY idx_campos_entidade_destino (Entidade_destino_id),
    CONSTRAINT fk_campos_entidade
        FOREIGN KEY (Entidade_id) REFERENCES entidades (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_campos_entidade_destino
        FOREIGN KEY (Entidade_destino_id) REFERENCES entidades (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- FORMULARIOS
-- ============================================================

CREATE TABLE formularios (
    id                    BIGINT       NOT NULL AUTO_INCREMENT,
    Entidade_id           BIGINT       NOT NULL,
    nome                  VARCHAR(150) NOT NULL,
    descricao             TEXT         NULL,
    configuracao          JSON         NULL,
    Usuario_criador_id    BIGINT       NOT NULL,
    PRIMARY KEY (id),
    KEY idx_formularios_entidade (Entidade_id),
    KEY idx_formularios_criador (Usuario_criador_id),
    CONSTRAINT fk_formularios_entidade
        FOREIGN KEY (Entidade_id) REFERENCES entidades (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_formularios_criador
        FOREIGN KEY (Usuario_criador_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE campos_formulario (
    id                    BIGINT       NOT NULL AUTO_INCREMENT,
    Formulario_id         BIGINT       NOT NULL,
    Campo_entidade_id     BIGINT       NOT NULL,
    rotulo                VARCHAR(150) NULL,
    placeholder           VARCHAR(255) NULL,
    descricao             TEXT         NULL,
    configuracao          JSON         NULL,
    visivel               BOOLEAN      NOT NULL DEFAULT TRUE,
    editavel              BOOLEAN      NOT NULL DEFAULT TRUE,
    obrigatorio           BOOLEAN      NULL,
    ordem                 INT          NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_campos_formulario (Formulario_id, Campo_entidade_id),
    KEY idx_campos_formulario_ordem (Formulario_id, ordem),
    KEY idx_campos_formulario_campo (Campo_entidade_id),
    CONSTRAINT fk_campos_formulario
        FOREIGN KEY (Formulario_id) REFERENCES formularios (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_campos_formulario_campo
        FOREIGN KEY (Campo_entidade_id) REFERENCES campos_entidade (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- REGISTROS
-- ============================================================

CREATE TABLE registros (
    id                        BIGINT   NOT NULL AUTO_INCREMENT,
    Entidade_id               BIGINT   NOT NULL,
    dados                     JSON     NOT NULL,
    versao_entidade           INT      NOT NULL DEFAULT 1,
    Usuario_criador_id        BIGINT   NOT NULL,
    Usuario_atualizador_id    BIGINT   NOT NULL,
    PRIMARY KEY (id),
    KEY idx_registros_entidade (Entidade_id, id),
    KEY idx_registros_criador (Usuario_criador_id),
    KEY idx_registros_atualizador (Usuario_atualizador_id),
    CONSTRAINT fk_registros_entidade
        FOREIGN KEY (Entidade_id) REFERENCES entidades (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_registros_criador
        FOREIGN KEY (Usuario_criador_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_registros_atualizador
        FOREIGN KEY (Usuario_atualizador_id) REFERENCES usuarios (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- RELACIONAMENTOS DINAMICOS
-- ============================================================

CREATE TABLE registros_relacionamentos (
    id                    BIGINT NOT NULL AUTO_INCREMENT,
    Campo_entidade_id     BIGINT NOT NULL,
    Registro_origem_id    BIGINT NOT NULL,
    Registro_destino_id   BIGINT NOT NULL,
    ordem                 INT    NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    UNIQUE KEY uk_relacionamentos (Campo_entidade_id, Registro_origem_id, Registro_destino_id),
    KEY idx_relacionamentos_origem (Registro_origem_id),
    KEY idx_relacionamentos_destino (Registro_destino_id),
    CONSTRAINT fk_relacionamentos_campo
        FOREIGN KEY (Campo_entidade_id) REFERENCES campos_entidade (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_relacionamentos_origem
        FOREIGN KEY (Registro_origem_id) REFERENCES registros (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_relacionamentos_destino
        FOREIGN KEY (Registro_destino_id) REFERENCES registros (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;