<?php
declare(strict_types=1);
require __DIR__ . '/../_bootstrap.php';

require_auth($pdo);
if ($_SERVER['REQUEST_METHOD'] !== 'GET') json_error('Método não permitido.', 405);

// Dados para imprimir um carnê (?id=CAR-2026-1001) ou um lote inteiro (?lote=LOTE-AAAAMMDD-HHMMSS).
$id = trim($_GET['id'] ?? '');
$lote = trim($_GET['lote'] ?? '');
if ($id === '' && $lote === '') json_error('Informe o carnê ou o lote.', 400);

$stmt = $pdo->prepare(
    'SELECT c.id, c.codigo, c.competencia_inicial, c.parcelas, c.valor_parcela,
        ct.id AS contrato_id, cl.nome AS cliente_nome, cl.logradouro, cl.numero, cl.bairro, cl.cidade, cl.cep,
        cl.telefone, pp.nome AS plano_nome
     FROM carnes c
     JOIN contratos ct ON ct.id = c.contrato_id
     JOIN clientes cl ON cl.id = ct.cliente_id
     JOIN planos_produto pp ON pp.id = ct.plano_id
     WHERE ' . ($id !== '' ? 'c.codigo = ?' : 'c.lote = ?') . '
     ORDER BY c.id'
);
$stmt->execute([$id !== '' ? $id : $lote]);
$carnes = $stmt->fetchAll();
if (!$carnes) json_error('Carnê não encontrado.', 404);

// Parcelas do carnê: uma por mês do período (competência inicial + `parcelas` meses).
$parcelasStmt = $pdo->prepare(
    'SELECT MIN(id) AS id, competencia, MIN(vencimento) AS vencimento, MAX(status) AS status, MAX(pago_em) AS pago_em
     FROM contrato_parcelas
     WHERE contrato_id = ? AND competencia >= ? AND competencia < DATE_ADD(?, INTERVAL ? MONTH)
     GROUP BY competencia ORDER BY competencia'
);

$out = [];
foreach ($carnes as $c) {
    $parcelasStmt->bindValue(1, $c['contrato_id'], PDO::PARAM_INT);
    $parcelasStmt->bindValue(2, $c['competencia_inicial']);
    $parcelasStmt->bindValue(3, $c['competencia_inicial']);
    $parcelasStmt->bindValue(4, (int) $c['parcelas'], PDO::PARAM_INT);
    $parcelasStmt->execute();
    $rowsParcelas = $parcelasStmt->fetchAll();

    $out[] = [
        'id' => $c['codigo'],
        'carneNumero' => (int) $c['id'],
        'contratoNumero' => str_pad((string) $c['contrato_id'], 6, '0', STR_PAD_LEFT),
        'clienteNome' => $c['cliente_nome'],
        'logradouro' => $c['logradouro'], 'numero' => $c['numero'], 'bairro' => $c['bairro'],
        'cidade' => $c['cidade'], 'cep' => $c['cep'], 'telefone' => $c['telefone'],
        'plano' => $c['plano_nome'],
        'ano' => (int) substr($c['competencia_inicial'], 0, 4),
        'valor' => (float) $c['valor_parcela'],
        'totalParcelas' => (int) $c['parcelas'],
        'parcelas' => array_map(fn ($p, $i) => [
            'numero' => $i + 1,
            // Número único da parcela: é o que o código de barras codifica.
            'codigo' => str_pad((string) $p['id'], 8, '0', STR_PAD_LEFT),
            'vencimento' => $p['vencimento'],
            'pagoEm' => $p['status'] === 'Pago' ? $p['pago_em'] : null,
        ], $rowsParcelas, array_keys($rowsParcelas)),
    ];
}

$cta = $pdo->prepare('SELECT valor FROM parametros WHERE chave = ?');
$cta->execute(['Conta para depósito (Cta Dep) do carnê']);

json_response(['ctaDep' => trim((string) $cta->fetchColumn()), 'carnes' => $out]);
