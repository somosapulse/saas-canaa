-- Diagnóstico: "o sistema não puxou nenhum dependente — tudo aparece como cliente".
-- SOMENTE LEITURA (só SELECT). Rode no phpMyAdmin / mysql e compare os resultados.
--
-- Hipótese: o código do sistema só grava dependentes na tabela `dependentes` quando o cliente é
-- cadastrado pelo assistente (POST /clientes/index.php com `dependentes`) — não existe nenhum
-- import/planilha no repositório. Se a base antiga foi carregada direto em `clientes` (por SQL,
-- CSV ou planilha), cada pessoa — titular ou dependente — virou uma linha em `clientes` e a
-- tabela `dependentes` ficou vazia (ou quase). As consultas abaixo mostram sinais disso.

-- 1) Quantos clientes x quantos dependentes existem de verdade?
SELECT (SELECT COUNT(*) FROM clientes)    AS total_clientes,
       (SELECT COUNT(*) FROM dependentes) AS total_dependentes,
       (SELECT COUNT(DISTINCT cliente_id) FROM contratos) AS clientes_com_contrato,
       (SELECT COUNT(*) FROM clientes c WHERE NOT EXISTS (SELECT 1 FROM contratos ct WHERE ct.cliente_id = c.id)) AS clientes_sem_contrato;

-- 2) Clientes que NÃO foram criados pela tela (a tela sempre grava "Cadastro criado" no histórico).
--    Se quase todos aparecem aqui, a carga foi direta no banco.
SELECT COUNT(*) AS clientes_sem_historico_de_cadastro
FROM clientes c
WHERE NOT EXISTS (SELECT 1 FROM cliente_historico h WHERE h.cliente_id = c.id AND h.oque = 'Cadastro criado');

-- 3) Pessoas que dividem o mesmo endereço (CEP + número + logradouro): normalmente uma família,
--    ou seja, 1 titular + dependentes carregados como clientes.
SELECT cep, logradouro, numero, COUNT(*) AS pessoas,
       GROUP_CONCAT(nome ORDER BY id SEPARATOR ' | ') AS nomes,
       SUM(EXISTS (SELECT 1 FROM contratos ct WHERE ct.cliente_id = clientes.id)) AS com_contrato
FROM clientes
WHERE cep IS NOT NULL AND cep <> '' AND logradouro IS NOT NULL AND logradouro <> ''
GROUP BY cep, logradouro, numero
HAVING COUNT(*) > 1
ORDER BY pessoas DESC, cep;

-- 4) Pessoas que dividem o mesmo telefone.
SELECT telefone, COUNT(*) AS pessoas, GROUP_CONCAT(nome ORDER BY id SEPARATOR ' | ') AS nomes
FROM clientes
WHERE telefone IS NOT NULL AND telefone <> ''
GROUP BY telefone
HAVING COUNT(*) > 1
ORDER BY pessoas DESC;

-- 5) Clientes SEM contrato que moram no mesmo endereço de um cliente COM contrato
--    (candidatos fortes a dependente: titular = quem tem contrato).
SELECT dep.id AS cliente_id, dep.codigo, dep.nome AS possivel_dependente, dep.nascimento,
       tit.id AS titular_id, tit.codigo AS titular_codigo, tit.nome AS possivel_titular
FROM clientes dep
JOIN clientes tit
  ON tit.id <> dep.id
 AND tit.cep = dep.cep AND tit.logradouro = dep.logradouro AND IFNULL(tit.numero, '') = IFNULL(dep.numero, '')
 AND EXISTS (SELECT 1 FROM contratos ct WHERE ct.cliente_id = tit.id)
WHERE NOT EXISTS (SELECT 1 FROM contratos ct WHERE ct.cliente_id = dep.id)
  AND dep.cep IS NOT NULL AND dep.cep <> ''
ORDER BY tit.id, dep.id;

-- 6) CPFs "fabricados" (coluna é NOT NULL UNIQUE: quem importou dependente sem CPF teve de inventar um).
SELECT id, codigo, nome, cpf
FROM clientes
WHERE cpf REGEXP '^(0{11}|1{11}|2{11}|3{11}|4{11}|5{11}|6{11}|7{11}|8{11}|9{11})$'
   OR cpf LIKE '000%'
   OR cpf IN ('12345678909', '01234567890');

-- 7) Cargas em lote: muitos clientes criados no mesmo segundo / mesma data de cadastro.
SELECT criado_em, COUNT(*) AS linhas FROM clientes GROUP BY criado_em HAVING COUNT(*) > 5 ORDER BY linhas DESC LIMIT 20;
SELECT cadastrado_em, COUNT(*) AS linhas FROM clientes GROUP BY cadastrado_em ORDER BY linhas DESC LIMIT 10;

-- 8) Mesmo sobrenome + mesmo endereço (família) sem contrato: lista pronta para revisão manual.
SELECT SUBSTRING_INDEX(nome, ' ', -1) AS sobrenome, cep, COUNT(*) AS pessoas,
       GROUP_CONCAT(CONCAT(codigo, ' ', nome) ORDER BY id SEPARATOR ' | ') AS pessoas_lista
FROM clientes
GROUP BY sobrenome, cep
HAVING COUNT(*) > 1 AND cep IS NOT NULL AND cep <> ''
ORDER BY pessoas DESC LIMIT 100;

-- 9) Se os dependentes existem mas "somem" na tela: dependentes órfãos de cliente/contrato.
SELECT d.id, d.codigo, d.nome, d.cliente_id, c.nome AS titular
FROM dependentes d LEFT JOIN clientes c ON c.id = d.cliente_id
ORDER BY d.id DESC LIMIT 50;
