<?php
declare(strict_types=1);
require __DIR__ . '/../_bootstrap.php';

$usuario = require_auth($pdo);
$codigo = $_GET['id'] ?? '';
if ($codigo === '') json_error('ID inválido.', 400);

$stmt = $pdo->prepare('SELECT * FROM clientes WHERE codigo = ?');
$stmt->execute([$codigo]);
$cliente = $stmt->fetch();
if (!$cliente) json_error('Cliente não encontrado.', 404);

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $dep = $pdo->prepare('SELECT codigo, nome, cpf, rg, telefone, parentesco, nascimento FROM dependentes WHERE cliente_id = ?');
    $dep->execute([$cliente['id']]);
    $dependentes = array_map(function ($d) {
        return [
            'id' => $d['codigo'], 'nome' => $d['nome'], 'cpf' => $d['cpf'], 'rg' => $d['rg'],
            'telefone' => $d['telefone'], 'parentesco' => $d['parentesco'], 'nascimento' => $d['nascimento'],
        ];
    }, $dep->fetchAll());

    $hist = $pdo->prepare(
        'SELECT h.quando, h.oque, u.nome AS quem
         FROM cliente_historico h LEFT JOIN usuarios u ON u.id = h.usuario_id
         WHERE h.cliente_id = ? ORDER BY h.quando DESC'
    );
    $hist->execute([$cliente['id']]);

    // ---- Planos e pagamento: contratos do cliente, com parcelas e baixas ----
    $ct = $pdo->prepare(
        'SELECT c.id, c.codigo, c.inicio, c.dia_vencimento, c.forma_pagamento, c.situacao,
            p.nome AS plano_nome, p.valor_mensal, u.nome AS vendedor_nome
         FROM contratos c
         JOIN planos_produto p ON p.id = c.plano_id
         LEFT JOIN usuarios u ON u.id = c.vendedor_usuario_id
         WHERE c.cliente_id = ? ORDER BY c.id DESC'
    );
    $ct->execute([$cliente['id']]);
    $parcStmt = $pdo->prepare(
        'SELECT numero, competencia, vencimento, valor, status, pago_em, forma FROM contrato_parcelas
         WHERE contrato_id = ? ORDER BY numero'
    );
    $contratos = [];
    $codigosContrato = [];
    foreach ($ct->fetchAll() as $c) {
        $parcStmt->execute([$c['id']]);
        $codigosContrato[] = $c['codigo'];
        $contratos[] = [
            'id' => $c['codigo'], 'plano' => $c['plano_nome'], 'valorMensal' => (float) $c['valor_mensal'],
            'inicio' => $c['inicio'], 'diaVencimento' => (int) $c['dia_vencimento'],
            'formaPagamento' => $c['forma_pagamento'], 'situacao' => $c['situacao'], 'vendedor' => $c['vendedor_nome'],
            'parcelas' => array_map(fn ($p) => [
                'numero' => (int) $p['numero'], 'competencia' => formatar_competencia($p['competencia']),
                'vencimento' => $p['vencimento'], 'valor' => (float) $p['valor'],
                'status' => status_parcela_exibido($p['status'], $p['vencimento']),
                'pagoEm' => $p['pago_em'], 'forma' => $p['forma'],
            ], $parcStmt->fetchAll()),
        ];
    }

    $pg = $pdo->prepare(
        'SELECT pg.codigo, pg.valor, pg.meio, pg.recebido_em, pg.status, c.codigo AS contrato_codigo, pc.competencia
         FROM pagamentos pg
         JOIN contrato_parcelas pc ON pc.id = pg.parcela_id
         JOIN contratos c ON c.id = pc.contrato_id
         WHERE c.cliente_id = ? ORDER BY pg.recebido_em DESC, pg.id DESC'
    );
    $pg->execute([$cliente['id']]);
    $pagamentos = array_map(fn ($p) => [
        'id' => $p['codigo'], 'contratoId' => $p['contrato_codigo'], 'competencia' => formatar_competencia($p['competencia']),
        'valor' => (float) $p['valor'], 'meio' => $p['meio'], 'recebidoEm' => $p['recebido_em'], 'status' => $p['status'],
    ], $pg->fetchAll());

    // ---- Atendimentos: óbitos e guias ligados ao cliente ----
    $ob = $pdo->prepare(
        'SELECT codigo, status, falecido_nome, falecido_obito_em, vinculo_tipo, valor_total
         FROM obitos WHERE cliente_id = ? ORDER BY id DESC'
    );
    $ob->execute([$cliente['id']]);
    $obitos = array_map(fn ($o) => [
        'id' => $o['codigo'], 'status' => $o['status'], 'falecido' => $o['falecido_nome'],
        'obitoEm' => $o['falecido_obito_em'], 'vinculo' => $o['vinculo_tipo'], 'valorTotal' => (float) $o['valor_total'],
    ], $ob->fetchAll());
    $codigosObito = array_column($obitos, 'id');

    $gu = $pdo->prepare('SELECT codigo, servico, valor_acordado, emitida_em, status FROM guias WHERE cliente_id = ? ORDER BY id DESC');
    $gu->execute([$cliente['id']]);
    $guias = array_map(fn ($g) => [
        'id' => $g['codigo'], 'servico' => $g['servico'], 'valorAcordado' => (float) $g['valor_acordado'],
        'emitidaEm' => $g['emitida_em'], 'status' => $g['status'],
    ], $gu->fetchAll());

    // ---- Equipamentos: empréstimos e vendas ----
    $em = $pdo->prepare(
        'SELECT e.codigo, e.saida_em, e.previsao_devolucao, e.devolucao_em, e.status, e.vinculo_tipo,
            un.patrimonio, pr.descricao
         FROM emprestimos e
         JOIN equipamentos_unidade un ON un.id = e.unidade_id
         JOIN equipamentos_produto pr ON pr.id = un.produto_id
         WHERE e.cliente_id = ? ORDER BY e.id DESC'
    );
    $em->execute([$cliente['id']]);
    $emprestimos = array_map(fn ($e) => [
        'id' => $e['codigo'], 'equipamento' => $e['descricao'], 'patrimonio' => $e['patrimonio'],
        'saidaEm' => $e['saida_em'], 'previsaoDevolucao' => $e['previsao_devolucao'],
        'devolucaoEm' => $e['devolucao_em'], 'status' => $e['status'], 'vinculo' => $e['vinculo_tipo'],
    ], $em->fetchAll());

    $ve = $pdo->prepare(
        'SELECT v.id, v.codigo, v.data, v.forma_pagamento, v.desconto,
            (SELECT GROUP_CONCAT(CONCAT(i.qtd, \'x \', i.descricao) SEPARATOR \', \') FROM venda_itens i WHERE i.venda_id = v.id) AS itens,
            (SELECT COALESCE(SUM(i.qtd * i.valor_unit), 0) FROM venda_itens i WHERE i.venda_id = v.id) AS bruto
         FROM vendas_equipamento v WHERE v.cliente_id = ? ORDER BY v.id DESC'
    );
    $ve->execute([$cliente['id']]);
    $vendas = array_map(fn ($v) => [
        'id' => $v['codigo'], 'data' => $v['data'], 'itens' => $v['itens'], 'formaPagamento' => $v['forma_pagamento'],
        'total' => (float) $v['bruto'] - (float) $v['desconto'],
    ], $ve->fetchAll());
    $codigosVenda = array_column($vendas, 'id');

    // ---- Notas fiscais: pelo nome do cliente ou pela origem (contrato, venda, atendimento) ----
    $refs = array_merge($codigosContrato, $codigosVenda, $codigosObito);
    $sqlNf = 'SELECT codigo, tipo, valor, status, emitida_em FROM notas_fiscais WHERE cliente_nome = ?';
    $paramsNf = [$cliente['nome']];
    if ($refs) {
        $sqlNf .= ' OR origem_ref IN (' . implode(',', array_fill(0, count($refs), '?')) . ')';
        $paramsNf = array_merge($paramsNf, $refs);
    }
    $nf = $pdo->prepare($sqlNf . ' ORDER BY id DESC');
    $nf->execute($paramsNf);
    $notas = array_map(fn ($n) => [
        'id' => $n['codigo'], 'tipo' => $n['tipo'], 'valor' => (float) $n['valor'], 'status' => $n['status'], 'emitidaEm' => $n['emitida_em'],
    ], $nf->fetchAll());

    json_response([
        'id' => $cliente['codigo'],
        'nome' => $cliente['nome'],
        'cpf' => $cliente['cpf'],
        'rg' => $cliente['rg'],
        'nascimento' => $cliente['nascimento'],
        'telefone' => $cliente['telefone'],
        'email' => $cliente['email'],
        'status' => $cliente['status'],
        'cadastradoEm' => $cliente['cadastrado_em'],
        'endereco' => [
            'logradouro' => $cliente['logradouro'], 'numero' => $cliente['numero'],
            'bairro' => $cliente['bairro'], 'cidade' => $cliente['cidade'],
            'uf' => $cliente['uf'], 'cep' => $cliente['cep'],
        ],
        'dependentes' => $dependentes,
        'contratos' => $contratos,
        'pagamentos' => $pagamentos,
        'atendimentos' => ['obitos' => $obitos, 'guias' => $guias],
        'equipamentos' => ['emprestimos' => $emprestimos, 'vendas' => $vendas],
        'notasFiscais' => $notas,
        'historico' => $hist->fetchAll(),
    ]);
}

if ($method === 'PUT') {
    $body = read_json_body();
    $endereco = $body['endereco'] ?? [];

    $pdo->prepare(
        'UPDATE clientes SET nome=?, rg=?, nascimento=?, telefone=?, email=?,
            logradouro=?, numero=?, bairro=?, cidade=?, uf=?, cep=? WHERE id=?'
    )->execute([
        trim($body['nome'] ?? $cliente['nome']),
        $body['rg'] ?? $cliente['rg'],
        ($body['nascimento'] ?? '') ?: $cliente['nascimento'],
        only_digits($body['telefone'] ?? '') ?: $cliente['telefone'],
        $body['email'] ?? $cliente['email'],
        $endereco['logradouro'] ?? $cliente['logradouro'],
        $endereco['numero'] ?? $cliente['numero'],
        $endereco['bairro'] ?? $cliente['bairro'],
        $endereco['cidade'] ?? $cliente['cidade'],
        $endereco['uf'] ?? $cliente['uf'],
        $endereco['cep'] ?? $cliente['cep'],
        $cliente['id'],
    ]);

    $pdo->prepare('INSERT INTO cliente_historico (cliente_id, usuario_id, oque) VALUES (?, ?, ?)')
        ->execute([$cliente['id'], $usuario['id'], 'Dados atualizados']);

    json_response(['ok' => true]);
}

json_error('Método não permitido.', 405);
