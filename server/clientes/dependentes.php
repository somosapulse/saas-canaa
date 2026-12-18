<?php
declare(strict_types=1);
require __DIR__ . '/../_bootstrap.php';

// Dependentes de um cliente já cadastrado: POST ?cliente=CLI-1001 (adiciona), DELETE ?id=DEP-0001 (remove).
$usuario = require_auth($pdo);
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'POST') {
    $clienteCodigo = $_GET['cliente'] ?? '';
    $stmt = $pdo->prepare('SELECT id FROM clientes WHERE codigo = ?');
    $stmt->execute([$clienteCodigo]);
    $clienteId = $stmt->fetchColumn();
    if (!$clienteId) json_error('Cliente não encontrado.', 404);

    $dep = read_json_body();
    $nome = trim($dep['nome'] ?? '');
    if ($nome === '') json_error('Nome do dependente é obrigatório.', 400);

    $pdo->beginTransaction();
    try {
        $codigo = gerar_codigo($pdo, 'dependentes', 'DEP', 4);
        $pdo->prepare(
            'INSERT INTO dependentes (codigo, cliente_id, nome, cpf, rg, telefone, parentesco, nascimento) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $codigo, $clienteId, $nome,
            only_digits($dep['cpf'] ?? '') ?: null,
            $dep['rg'] ?? null,
            only_digits($dep['telefone'] ?? '') ?: null,
            $dep['parentesco'] ?? null,
            ($dep['nascimento'] ?? '') ?: null,
        ]);
        $pdo->prepare('INSERT INTO cliente_historico (cliente_id, usuario_id, oque) VALUES (?, ?, ?)')
            ->execute([$clienteId, $usuario['id'], "Dependente adicionado: $nome"]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        json_error('Erro ao adicionar o dependente.', 500);
    }
    json_response(['id' => $codigo], 201);
}

if ($method === 'DELETE') {
    $stmt = $pdo->prepare('SELECT id, cliente_id, nome FROM dependentes WHERE codigo = ?');
    $stmt->execute([$_GET['id'] ?? '']);
    $dep = $stmt->fetch();
    if (!$dep) json_error('Dependente não encontrado.', 404);

    try {
        $pdo->prepare('DELETE FROM dependentes WHERE id = ?')->execute([$dep['id']]);
    } catch (PDOException $e) {
        json_error('Este dependente já está vinculado a um óbito e não pode ser removido.', 409);
    }
    $pdo->prepare('INSERT INTO cliente_historico (cliente_id, usuario_id, oque) VALUES (?, ?, ?)')
        ->execute([$dep['cliente_id'], $usuario['id'], 'Dependente removido: ' . $dep['nome']]);
    json_response(['ok' => true]);
}

json_error('Método não permitido.', 405);
