import { useState } from 'react';

const semAcento = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
import { PageHeader } from '../../components/index.js';
import {
  Card, Tabs, DataTable, Badge, Button, Modal, Select, Input, StatCard,
} from '../../components/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import { apiFetch, useCarnesCacheState, useClientesCache, useContratosCacheState, usePlanosCache } from '../../lib/api.js';
import { money, dateTime, number, todayISO } from '../../lib/format.js';
import { abrirJanelaCarne, imprimirCarnes } from '../../lib/carnePrint.js';

const TABS = [
  { id: 'gerar', label: 'Gerar carnê' },
  { id: 'historico', label: 'Histórico' },
];

const PERIODOS = [
  { label: 'Anual (12 parcelas)', parcelas: 12 },
  { label: 'Semestral (6 parcelas)', parcelas: 6 },
  { label: 'Trimestral (3 parcelas)', parcelas: 3 },
];

export default function CarnesHome() {
  const { toast } = useToast();
  const [tab, setTab] = useState('gerar');
  const [lote, setLote] = useState(false);
  const clientes = useClientesCache();
  const clienteById = (id) => clientes.find((c) => c.id === id);
  const { rows: contratos, reload: reloadContratos } = useContratosCacheState();
  const planos = usePlanosCache();
  const { rows: carnes, reload: reloadCarnes } = useCarnesCacheState();

  const contratosAtivos = contratos.filter((c) => c.situacao !== 'Cancelado');
  const enviados = carnes.filter((c) => c.enviadoEm).length;

  const [contratoId, setContratoId] = useState('');
  const [buscaContrato, setBuscaContrato] = useState('');
  // Texto de cada opção da busca: "Nome do titular — CTR-…"; escolher uma opção define o contrato.
  const rotuloContrato = (c) => `${clienteById(c.clienteId)?.nome || 'Cliente não encontrado'} — ${c.id}`;
  const escolherContrato = (texto) => {
    setBuscaContrato(texto);
    setContratoId(contratosAtivos.find((c) => rotuloContrato(c) === texto)?.id || '');
  };
  // Sugestões só depois de digitar: titulares cujo nome começa com o texto (sem diferenciar acento/maiúscula),
  // ou contratos cujo número contém o texto.
  const sugestoes = (() => {
    const q = semAcento(buscaContrato.trim());
    if (!q || contratoId) return [];
    return contratosAtivos
      .filter((c) => semAcento(clienteById(c.clienteId)?.nome || '').startsWith(q) || semAcento(c.id).includes(q))
      .slice(0, 30);
  })();
  const [periodo, setPeriodo] = useState(PERIODOS[0].label);
  const [competencia, setCompetencia] = useState(todayISO().slice(0, 7));
  const [salvando, setSalvando] = useState(false);

  const parcelasSelecionadas = PERIODOS.find((p) => p.label === periodo)?.parcelas || 12;
  const pronto = Boolean(contratoId && competencia);

  const reimprimir = (r) => {
    imprimirCarnes(abrirJanelaCarne(), `id=${encodeURIComponent(r.id)}`).catch((err) => toast(err.message, { kind: 'danger' }));
  };

  const gerarCarne = async () => {
    if (!pronto || salvando) return;
    const win = abrirJanelaCarne();
    setSalvando(true);
    try {
      const { id } = await apiFetch('/carnes/index.php', {
        method: 'POST',
        body: { contratoId, competenciaInicial: competencia, parcelas: parcelasSelecionadas },
      });
      toast(`Carnê ${id} gerado.`);
      reloadCarnes();
      reloadContratos();
      escolherContrato('');
      await imprimirCarnes(win, `id=${encodeURIComponent(id)}`);
    } catch (err) {
      win?.close();
      toast(err.message, { kind: 'danger' });
    } finally {
      setSalvando(false);
    }
  };

  const [planoLote, setPlanoLote] = useState('');
  const [competenciaLote, setCompetenciaLote] = useState(todayISO().slice(0, 7));
  const [gerandoLote, setGerandoLote] = useState(false);

  const gerarLote = async () => {
    if (gerandoLote) return;
    const win = abrirJanelaCarne();
    setGerandoLote(true);
    try {
      const { total, lote: codigoLote } = await apiFetch('/carnes/lote.php', {
        method: 'POST',
        body: { competenciaInicial: competenciaLote, parcelas: 12, planoId: planoLote || null },
      });
      toast(`${total} carnês gerados em lote.`);
      reloadCarnes();
      reloadContratos();
      setLote(false);
      await imprimirCarnes(win, `lote=${encodeURIComponent(codigoLote)}`);
    } catch (err) {
      win?.close();
      toast(err.message, { kind: 'danger' });
    } finally {
      setGerandoLote(false);
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Início', to: '/' }, { label: 'Carnês' }]}
        title="Gerador de Carnês"
        subtitle="Carnês de pagamento impressos em A4 (via do cliente e via da empresa). As parcelas do contrato são criadas ao gerar o primeiro carnê."
        actions={<Button variant="secondary" icon="users" onClick={() => setLote(true)}>Gerar em lote</Button>}
      />

      <div className="grid cols-3">
        <StatCard label="Carnês gerados" value={number(carnes.length)} icon="receipt" />
        <StatCard label="Enviados por e-mail" value={number(enviados)} icon="mail" tone="success" />
        <StatCard label="Pendentes de envio" value={number(carnes.length - enviados)} icon="clock" tone="warning" />
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'gerar' && (
        <Card title="Gerar carnê individual">
          <div className="field-grid">
            <div className="busca-sugestoes">
            <Input
              label="Contrato"
              icon="search"
              placeholder="Digite o nome do titular ou o nº do contrato…"
              value={buscaContrato}
              onChange={(e) => escolherContrato(e.target.value)}
              autoComplete="off"
              onKeyDown={(e) => { if (e.key === 'Escape') escolherContrato(''); }}
              hint={buscaContrato && !contratoId && !sugestoes.length ? 'Nenhum titular começa com esse nome.' : undefined}
            />
            {sugestoes.length > 0 && (
              <ul className="sugestoes" role="listbox" aria-label="Contratos encontrados">
                {sugestoes.map((c) => (
                  <li key={c.id}>
                    <button type="button" role="option" aria-selected="false" onClick={() => escolherContrato(rotuloContrato(c))}>
                      {clienteById(c.clienteId)?.nome} <small>— {c.id}</small>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            </div>
            <Select label="Período" value={periodo} onChange={(e) => setPeriodo(e.target.value)} options={PERIODOS.map((p) => p.label)} />
            <Input label="Primeira competência" type="month" value={competencia} onChange={(e) => setCompetencia(e.target.value)} />
          </div>
          <div className="row" style={{ gap: 'var(--space-3)', marginTop: 'var(--space-3)' }}>
            <Button variant="primary" icon="receipt" disabled={!pronto} loading={salvando} onClick={gerarCarne}>Gerar e imprimir</Button>
          </div>
        </Card>
      )}

      {tab === 'historico' && (
        <Card title="Clique em um carnê para reimprimir">
          <DataTable
            rows={carnes}
            searchKeys={['id', 'clienteNome', 'contratoId', 'lote']}
            onRowClick={reimprimir}
            pageSize={12}
            columns={[
              { key: 'id', header: 'Carnê', sortable: true },
              { key: 'clienteNome', header: 'Cliente', sortable: true },
              { key: 'contratoId', header: 'Contrato' },
              { key: 'parcelas', header: 'Parcelas', align: 'right' },
              { key: 'valorParcela', header: 'Valor', align: 'right', render: (r) => money(r.valorParcela) },
              { key: 'geradoEm', header: 'Gerado em', sortable: true, render: (r) => dateTime(r.geradoEm) },
              { key: 'enviadoEm', header: 'Envio', render: (r) => r.enviadoEm ? <Badge variant="success">Enviado</Badge> : <Badge variant="warning">Pendente</Badge> },
            ]}
          />
        </Card>
      )}

      {lote && (
        <Modal title="Gerar carnês em lote" onClose={() => setLote(false)}
          footer={<>
            <Button size="sm" variant="secondary" onClick={() => setLote(false)}>Cancelar</Button>
            <Button size="sm" variant="primary" loading={gerandoLote} onClick={gerarLote}>Gerar e imprimir lote</Button>
          </>}>
          <div className="field-grid">
            <Select label="Filtro de contratos" value={planoLote} onChange={(e) => setPlanoLote(e.target.value)}>
              <option value="">Todos os ativos</option>
              {planos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </Select>
            <Input label="Primeira competência" type="month" value={competenciaLote} onChange={(e) => setCompetenciaLote(e.target.value)} />
          </div>
        </Modal>
      )}
    </>
  );
}
