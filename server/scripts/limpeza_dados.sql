-- =====================================================================================
-- LIMPEZA DE DADOS OPERACIONAIS — NÃO É EXECUTADO AUTOMATICAMENTE.
--
-- !! FAÇA UM BACKUP COMPLETO DO BANCO ANTES (mysqldump ou exportação do phpMyAdmin). !!
-- !! Este script apaga dados de forma IRREVERSÍVEL.                                  !!
--
-- O QUE É APAGADO (todas as linhas de):
--   * pagamentos            — baixas manuais; todas apontam para uma parcela (contrato_parcelas)
--   * carnes                — carnês gerados (individuais e em lote)
--   * contrato_parcelas     — todas as parcelas, em aberto ou pagas (voltam a ser criadas ao gerar o carnê)
--   * guia_historico, guias — guias de atendimento (guias.obito_id é FK de obitos, ON DELETE SET NULL;
--                             decisão: são apagadas junto, para não sobrar guia de atendimento sem óbito)
--   * obito_servicos, obitos — registros de óbito e seus serviços
--   * emprestimos           — empréstimos/locações de equipamentos
--   * equipamentos_unidade  — unidades (patrimônio) de cada equipamento
--   * venda_itens, vendas_equipamento — vendas de equipamento/produto e seus itens
--   * equipamentos_produto  — catálogo de equipamentos, produtos e serviços (coluna `tipo`)
--
-- O QUE NÃO É TOCADO: clientes, dependentes, cliente_historico, contratos, planos_produto,
-- parceiros (e contatos), usuarios (e auth_tokens), unidades, parametros, e também
-- baixas_parceiro (ligadas a contrato/cliente/parceiro, sem FK para carnê ou parcela),
-- notas_fiscais, contas_receber, contas_pagar, leads, auditoria, perfis_permissoes e backup_*.
-- Atenção: notas_fiscais/contas_* podem manter referência textual (origem_ref/ref) a vendas,
-- óbitos ou parcelas apagadas; apague-as à parte se isso incomodar.
--
-- Ordem respeita as chaves estrangeiras (filhas antes das mães), sem desligar FOREIGN_KEY_CHECKS.
-- Os DELETEs rodam numa transação; os ALTER TABLE (zerar AUTO_INCREMENT) fazem COMMIT implícito
-- no MySQL, por isso vêm DEPOIS do COMMIT. Os códigos exibidos (CAR-2026-1001, OB-2026-1001,
-- EQP-…) são calculados pelo maior código existente, então também recomeçam sozinhos.
-- =====================================================================================

START TRANSACTION;

DELETE FROM pagamentos;
DELETE FROM carnes;
DELETE FROM contrato_parcelas;

DELETE FROM guia_historico;
DELETE FROM guias;
DELETE FROM obito_servicos;
DELETE FROM obitos;

DELETE FROM emprestimos;
DELETE FROM equipamentos_unidade;
DELETE FROM venda_itens;
DELETE FROM vendas_equipamento;
DELETE FROM equipamentos_produto;

COMMIT;

-- Zera os contadores de id das tabelas esvaziadas.
ALTER TABLE pagamentos          AUTO_INCREMENT = 1;
ALTER TABLE carnes              AUTO_INCREMENT = 1;
ALTER TABLE contrato_parcelas   AUTO_INCREMENT = 1;
ALTER TABLE guia_historico      AUTO_INCREMENT = 1;
ALTER TABLE guias               AUTO_INCREMENT = 1;
ALTER TABLE obito_servicos      AUTO_INCREMENT = 1;
ALTER TABLE obitos              AUTO_INCREMENT = 1;
ALTER TABLE emprestimos         AUTO_INCREMENT = 1;
ALTER TABLE equipamentos_unidade AUTO_INCREMENT = 1;
ALTER TABLE venda_itens         AUTO_INCREMENT = 1;
ALTER TABLE vendas_equipamento  AUTO_INCREMENT = 1;
ALTER TABLE equipamentos_produto AUTO_INCREMENT = 1;

-- Conferência: tudo abaixo deve dar 0; as tabelas preservadas continuam com seus dados.
SELECT 'pagamentos' AS tabela, COUNT(*) AS linhas FROM pagamentos
UNION ALL SELECT 'carnes', COUNT(*) FROM carnes
UNION ALL SELECT 'contrato_parcelas', COUNT(*) FROM contrato_parcelas
UNION ALL SELECT 'guias', COUNT(*) FROM guias
UNION ALL SELECT 'obitos', COUNT(*) FROM obitos
UNION ALL SELECT 'emprestimos', COUNT(*) FROM emprestimos
UNION ALL SELECT 'equipamentos_unidade', COUNT(*) FROM equipamentos_unidade
UNION ALL SELECT 'vendas_equipamento', COUNT(*) FROM vendas_equipamento
UNION ALL SELECT 'equipamentos_produto', COUNT(*) FROM equipamentos_produto
UNION ALL SELECT '(preservado) clientes', COUNT(*) FROM clientes
UNION ALL SELECT '(preservado) contratos', COUNT(*) FROM contratos;
