import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { PageHeader } from '../../components/index.js';
import {
  Card, Badge, Button, Tabs, DefList, DataTable, Avatar, EmptyState, Icon, ConfirmDialog, Modal, Input, Select, FieldRow,
} from '../../components/index.js';
import { useToast } from '../../context/ToastContext.jsx';
import { apiFetch, reloadClientesCache } from '../../lib/api.js';
import { maskCPF, maskRG, maskPhone } from '../../lib/masks.js';
import { cpf, phone, date, dateTime, money } from '../../lib/format.js';
import { statusVariant } from '../../lib/status.js';
import ClienteFormModal from './ClienteFormModal.jsx';
import ContratarModal from '../planos/ContratarModal.jsx';

const TABS = [
  { id: 'geral', label: 'Visão geral' },
  { id: 'dependentes', label: 'Dependentes' },
  { id: 'planos', label: 'Planos e pagamento' },
  { id: 'atendimentos', label: 'Atendimentos' },
  { id: 'equipamentos', label: 'Equipamentos' },
  { id: 'notas', label: 'Notas fiscais' },
  { id: 'historico', label: 'Histórico' },
];

const PARENTESCOS = ['Cônjuge', 'Filho(a)', 'Mãe', 'Pai', 'Irmão(ã)', 'Neto(a)', 'Outro'];

// Pop-up para incluir um dependente num cliente já cadastrado.
function DependenteModal({ clienteId, onClose, onSaved }) {
  const { toast } = useToast();
  const [salvando, setSalvando] = useState(false);
  const [f, setF] = useState({ nome: '', cpf: '', rg: '', telefone: '', nascimento: '', parentesco: PARENTESCOS[0] });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.nome.trim() || salvando) return;
    setSalvando(true);
    try {
      await apiFetch(`/clientes/dependentes.php?cliente=${encodeURIComponent(clienteId)}`, { method: 'POST', body: f });
      toast('Dependente adicionado.');
      onSaved();
    } catch (err) {
      toast(err.message, { kind: 'danger' });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal
      title="Novo dependente"
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" type="button" onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="dependente-form" loading={salvando} disabled={!f.nome.trim()}>Adicionar</Button>
        </>
      )}
    >
      <form id="dependente-form" onSubmit={submit}>
        <FieldRow>
          <Input label="Nome completo" value={f.nome} onChange={(e) => set('nome', e.target.value)} required />
          <Select label="Parentesco" value={f.parentesco} onChange={(e) => set('parentesco', e.target.value)} options={PARENTESCOS} />
          <Input label="CPF" value={f.cpf} onChange={(e) => set('cpf', maskCPF(e.target.value))} placeholder="000.000.000-00" />
          <Input label="RG" value={f.rg} onChange={(e) => set('rg', maskRG(e.target.value))} placeholder="00.000.000-0" />
          <Input label="Telefone" value={f.telefone} onChange={(e) => set('telefone', maskPhone(e.target.value))} placeholder="(00) 00000-0000" />
          <Input label="Data de nascimento" type="date" value={f.nascimento} onChange={(e) => set('nascimento', e.target.value)} />
        </FieldRow>
      </form>
    </Modal>
  );
}

export default function ClienteDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [tab, setTab] = useState('geral');
  const [confirmInativar, setConfirmInativar] = useState(false);
  const [editing, setEditing] = useState(false);
  const [contratando, setContratando] = useState(false);
  const [novoDependente, setNovoDependente] = useState(false);
  const [removendo, setRemovendo] = useState(null);
  const [cliente, setCliente] = useState(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(null);

  const carregar = useCallback(() => {
    setLoading(true);
    apiFetch(`/clientes/detail.php?id=${encodeURIComponent(id)}`)
      .then((c) => { setCliente(c); setErro(null); })
      .catch((e) => setErro(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { carregar(); }, [carregar]);

  if (loading && !cliente) return null;
  if (erro || !cliente) {
    return <EmptyState icon="users" title="Cliente não encontrado" action={<Button to="/clientes">Voltar à lista</Button>} />;
  }

  const dependentes = cliente.dependentes || [];
  const contratos = cliente.contratos || [];
  const pagamentos = cliente.pagamentos || [];
  const obitos = cliente.atendimentos?.obitos || [];
  const guias = cliente.atendimentos?.guias || [];
  const emprestimos = cliente.equipamentos?.emprestimos || [];
  const vendas = cliente.equipamentos?.vendas || [];
  const notas = cliente.notasFiscais || [];
  const historico = cliente.historico || [];
  const end = cliente.endereco || {};

  const removerDependente = async () => {
    try {
      await apiFetch(`/clientes/dependentes.php?id=${encodeURIComponent(removendo.id)}`, { method: 'DELETE' });
      toast('Dependente removido.', { kind: 'warning' });
      carregar();
      reloadClientesCache();
    } catch (e) {
      toast(e.message, { kind: 'danger' });
    } finally {
      setRemovendo(null);
    }
  };

  const inativar = async () => {
    try {
      await apiFetch(`/clientes/status.php?id=${encodeURIComponent(cliente.id)}`, { method: 'PATCH', body: { status: 'Inativo' } });
      toast('Cadastro inativado.', { kind: 'warning' });
      carregar();
      reloadClientesCache();
    } catch (e) {
      toast(e.message, { kind: 'danger' });
    } finally {
      setConfirmInativar(false);
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Início', to: '/' }, { label: 'Clientes', to: '/clientes' }, { label: cliente.nome }]}
        title={cliente.nome}
        subtitle={[cpf(cliente.cpf), cliente.telefone && phone(cliente.telefone), cliente.email].filter(Boolean).join(' · ')}
        actions={
          <>
            <Button variant="secondary" icon="pencil" onClick={() => setEditing(true)}>Editar</Button>
            <Button variant="ghost" onClick={() => setConfirmInativar(true)} disabled={cliente.status === 'Inativo'}>
              {cliente.status === 'Inativo' ? 'Inativo' : 'Inativar cadastro'}
            </Button>
          </>
        }
      />

      <div className="row" style={{ gap: 'var(--space-3)', alignItems: 'center' }}>
        <Avatar name={cliente.nome} size="lg" />
        <div>
          <Badge variant={cliente.status === 'Ativo' ? 'success' : 'neutral'}>{cliente.status}</Badge>{' '}
          <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
            Cliente desde {date(cliente.cadastradoEm)} · {dependentes.length} dependente(s)
          </span>
        </div>
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === 'geral' && (
        <>
          <Card title="Dados do titular">
            <DefList
              items={[
                { label: 'Nome', value: cliente.nome },
                { label: 'CPF', value: cpf(cliente.cpf) },
                { label: 'RG', value: cliente.rg },
                { label: 'Nascimento', value: date(cliente.nascimento) },
                { label: 'Telefone', value: phone(cliente.telefone) },
                { label: 'E-mail', value: cliente.email },
                { label: 'Endereço', value: [[end.logradouro, end.numero].filter(Boolean).join(', '), end.bairro].filter(Boolean).join(' — ') || '—' },
                { label: 'Cidade/UF', value: [end.cidade, end.uf].filter(Boolean).join('/') || '—' },
                { label: 'CEP', value: end.cep || '—' },
              ]}
            />
          </Card>

          <Card title="Documentos anexados">
            <div className="row" style={{ gap: 'var(--space-3)' }}>
              {['RG (frente e verso).pdf', 'Contrato assinado.pdf', 'Comprovante de residência.pdf'].map((doc) => (
                <span key={doc} className="tag-chip"><Icon name="doc" size={13} /> {doc}</span>
              ))}
            </div>
          </Card>
        </>
      )}

      {tab === 'dependentes' && (
        dependentes.length === 0 ? (
          <EmptyState icon="users" title="Nenhum dependente vinculado" action={<Button variant="primary" icon="plus" onClick={() => setNovoDependente(true)}>Adicionar dependente</Button>} />
        ) : (
          <Card title="Dependentes" action={<Button size="sm" variant="secondary" icon="plus" onClick={() => setNovoDependente(true)}>Adicionar</Button>}>
            <DataTable
              searchable={false}
              pageSize={10}
              columns={[
                { key: 'nome', header: 'Nome' },
                { key: 'parentesco', header: 'Parentesco' },
                { key: 'cpf', header: 'CPF', render: (r) => (r.cpf ? cpf(r.cpf) : '—') },
                { key: 'nascimento', header: 'Nascimento', render: (r) => date(r.nascimento) },
                { key: 'telefone', header: 'Telefone', render: (r) => (r.telefone ? phone(r.telefone) : '—') },
                { key: 'acoes', header: '', align: 'right', render: (r) => (
                  <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remover ${r.nome}`} onClick={() => setRemovendo(r)}>
                    <Icon name="trash" size={14} />
                  </button>
                ) },
              ]}
              rows={dependentes}
              getKey={(r) => r.id}
            />
          </Card>
        )
      )}

      {tab === 'planos' && (
        <>
          {contratos.length === 0 ? (
            <EmptyState icon="shield" title="Sem planos contratados" action={<Button variant="primary" onClick={() => setContratando(true)}>Contratar plano</Button>} />
          ) : contratos.map((ct) => (
            <Card key={ct.id} title={`${ct.plano} — ${ct.id}`}
              action={<Link className="link" to={`/planos/contratos/${ct.id}`}>Abrir contrato <Icon name="chevron-right" size={12} /></Link>}>
              <DefList items={[
                { label: 'Situação', value: <Badge variant={statusVariant(ct.situacao)}>{ct.situacao}</Badge> },
                { label: 'Mensalidade', value: money(ct.valorMensal) },
                { label: 'Início', value: date(ct.inicio) },
                { label: 'Vencimento', value: `dia ${ct.diaVencimento}` },
                { label: 'Forma de pagamento', value: ct.formaPagamento },
                { label: 'Vendedor', value: ct.vendedor || '—' },
              ]} />
              <div style={{ marginTop: 'var(--space-4)' }}>
                {ct.parcelas.length === 0 ? (
                  <EmptyState icon="receipt" title="Nenhuma parcela gerada ainda" action={<Button to="/carnes">Gerar carnê</Button>}>
                    As parcelas deste contrato são criadas quando o carnê é gerado.
                  </EmptyState>
                ) : (
                  <DataTable
                    searchable={false}
                    pageSize={4}
                    columns={[
                      { key: 'competencia', header: 'Competência' },
                      { key: 'vencimento', header: 'Vencimento', render: (r) => date(r.vencimento) },
                      { key: 'valor', header: 'Valor', align: 'right', render: (r) => money(r.valor) },
                      { key: 'pagoEm', header: 'Pago em', render: (r) => (r.pagoEm ? date(r.pagoEm) : '—') },
                      { key: 'status', header: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
                    ]}
                    rows={ct.parcelas}
                    getKey={(r) => r.numero}
                  />
                )}
              </div>
            </Card>
          ))}
          {contratos.length > 0 && (
            <Card title="Pagamentos recebidos">
              {pagamentos.length === 0 ? (
                <EmptyState icon="cash" title="Nenhum pagamento registrado" />
              ) : (
                <DataTable
                  searchable={false}
                  pageSize={6}
                  columns={[
                    { key: 'id', header: 'Pagamento' },
                    { key: 'contratoId', header: 'Contrato' },
                    { key: 'competencia', header: 'Competência' },
                    { key: 'meio', header: 'Meio' },
                    { key: 'recebidoEm', header: 'Recebido em', render: (r) => date(r.recebidoEm) },
                    { key: 'valor', header: 'Valor', align: 'right', render: (r) => money(r.valor) },
                  ]}
                  rows={pagamentos}
                  getKey={(r) => r.id}
                />
              )}
            </Card>
          )}
        </>
      )}

      {tab === 'atendimentos' && (
        obitos.length === 0 && guias.length === 0 ? (
          <EmptyState icon="doc" title="Nenhum atendimento registrado" />
        ) : (
          <>
            {obitos.length > 0 && (
              <Card title="Registros de óbito">
                <DataTable
                  searchable={false}
                  onRowClick={(r) => navigate(`/obitos/${r.id}`)}
                  columns={[
                    { key: 'id', header: 'Atendimento' },
                    { key: 'falecido', header: 'Falecido' },
                    { key: 'obitoEm', header: 'Data do óbito', render: (r) => date(r.obitoEm) },
                    { key: 'status', header: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
                    { key: 'valorTotal', header: 'Valor cobrado', align: 'right', render: (r) => money(r.valorTotal) },
                  ]}
                  rows={obitos}
                  getKey={(r) => r.id}
                />
              </Card>
            )}
            {guias.length > 0 && (
              <Card title="Guias de atendimento">
                <DataTable
                  searchable={false}
                  onRowClick={(r) => navigate(`/guias/${r.id}`)}
                  columns={[
                    { key: 'id', header: 'Guia' },
                    { key: 'servico', header: 'Serviço' },
                    { key: 'emitidaEm', header: 'Emissão', render: (r) => dateTime(r.emitidaEm) },
                    { key: 'status', header: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
                    { key: 'valorAcordado', header: 'Valor', align: 'right', render: (r) => money(r.valorAcordado) },
                  ]}
                  rows={guias}
                  getKey={(r) => r.id}
                />
              </Card>
            )}
          </>
        )
      )}

      {tab === 'equipamentos' && (
        emprestimos.length === 0 && vendas.length === 0 ? (
          <EmptyState icon="wheelchair" title="Nenhum equipamento em uso, emprestado ou comprado" />
        ) : (
          <>
            {emprestimos.length > 0 && (
              <Card title="Empréstimos e locações">
                <DataTable
                  searchable={false}
                  columns={[
                    { key: 'id', header: 'Empréstimo' },
                    { key: 'equipamento', header: 'Equipamento' },
                    { key: 'patrimonio', header: 'Patrimônio' },
                    { key: 'saidaEm', header: 'Saída', render: (r) => date(r.saidaEm) },
                    { key: 'previsaoDevolucao', header: 'Prev. devolução', render: (r) => date(r.previsaoDevolucao) },
                    { key: 'status', header: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
                  ]}
                  rows={emprestimos}
                  getKey={(r) => r.id}
                />
              </Card>
            )}
            {vendas.length > 0 && (
              <Card title="Vendas de equipamento">
                <DataTable
                  searchable={false}
                  columns={[
                    { key: 'id', header: 'Venda' },
                    { key: 'data', header: 'Data', render: (r) => date(r.data) },
                    { key: 'itens', header: 'Itens' },
                    { key: 'formaPagamento', header: 'Pagamento' },
                    { key: 'total', header: 'Total', align: 'right', render: (r) => money(r.total) },
                  ]}
                  rows={vendas}
                  getKey={(r) => r.id}
                />
              </Card>
            )}
          </>
        )
      )}

      {tab === 'notas' && (
        notas.length === 0 ? (
          <EmptyState icon="receipt" title="Nenhuma nota fiscal emitida para este cliente" />
        ) : (
          <Card>
            <DataTable
              searchable={false}
              onRowClick={() => navigate('/notas-fiscais')}
              columns={[
                { key: 'id', header: 'Nota' },
                { key: 'tipo', header: 'Tipo' },
                { key: 'valor', header: 'Valor', align: 'right', render: (r) => money(r.valor) },
                { key: 'status', header: 'Status', render: (r) => <Badge variant={statusVariant(r.status)}>{r.status}</Badge> },
                { key: 'emitidaEm', header: 'Emissão', render: (r) => (r.emitidaEm ? dateTime(r.emitidaEm) : '—') },
              ]}
              rows={notas}
              getKey={(r) => r.id}
            />
          </Card>
        )
      )}

      {tab === 'historico' && (
        historico.length === 0 ? (
          <EmptyState icon="doc" title="Nenhum registro no histórico ainda" />
        ) : (
          <Card title="Histórico de alterações">
            <div className="stack gap-sm">
              {historico.map((h, i) => (
                <div key={i} className="row" style={{ gap: 'var(--space-3)', alignItems: 'baseline', borderBottom: '1px solid var(--color-border)', paddingBottom: 'var(--space-3)' }}>
                  <span className="num" style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', minWidth: 130 }}>{dateTime(h.quando)}</span>
                  <span style={{ fontSize: 'var(--text-sm)' }}>{h.oque} <span style={{ color: 'var(--color-text-secondary)' }}>— {h.quem || 'sistema'}</span></span>
                </div>
              ))}
            </div>
          </Card>
        )
      )}

      {confirmInativar && (
        <ConfirmDialog
          title="Inativar cadastro?"
          message="O cadastro deixa de aparecer nas listas operacionais, mas os dados e o histórico são preservados (sem exclusão física)."
          confirmLabel="Inativar"
          onConfirm={inativar}
          onClose={() => setConfirmInativar(false)}
        />
      )}

      {contratando && <ContratarModal clienteId={cliente.id} onClose={() => setContratando(false)} onSaved={carregar} />}

      {novoDependente && (
        <DependenteModal
          clienteId={cliente.id}
          onClose={() => setNovoDependente(false)}
          onSaved={() => { setNovoDependente(false); carregar(); reloadClientesCache(); }}
        />
      )}

      {removendo && (
        <ConfirmDialog
          title="Remover dependente?"
          message={`${removendo.nome} deixa de constar como dependente deste cliente.`}
          confirmLabel="Remover"
          onConfirm={removerDependente}
          onClose={() => setRemovendo(null)}
        />
      )}

      {editing && (
        <ClienteFormModal
          cliente={cliente}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); carregar(); reloadClientesCache(); }}
        />
      )}
    </>
  );
}
