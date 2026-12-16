let token = localStorage.getItem('gs_token') || '';
let perfil = '';
let editId = null;
function H() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }; }
function toast(t, tipo) {
  const box = document.getElementById('toasts'); if (!box) return;
  const d = document.createElement('div');
  d.className = 'toast ' + (tipo || '');
  d.textContent = t; box.appendChild(d);
  setTimeout(() => d.remove(), 4200);
}
function fmtData(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso; }

async function login() {
  const user = document.getElementById('user').value, pass = document.getElementById('pass').value;
  const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, pass }) });
  const j = await r.json();
  if (!r.ok) { const m = document.getElementById('loginMsg'); m.className = 'msg err'; m.textContent = j.error; return; }
  if (j.usuario.perfil === 'cliente') { const m = document.getElementById('loginMsg'); m.className = 'msg err'; m.textContent = 'Conta de cliente: use a página Agendar.'; return; }
  token = j.token; localStorage.setItem('gs_token', token);
  toast('Bem-vindo, ' + j.usuario.nome + '!', 'ok');
  show(j.usuario);
}
function logout() { localStorage.removeItem('gs_token'); token = ''; location.reload(); }
async function show(u) {
  if (!token) return;
  if (!u) {
    const r = await fetch('/api/me', { headers: H() });
    if (!r.ok) return logout();
    u = await r.json();
  }
  perfil = u.perfil;
  document.getElementById('loginCard').style.display = 'none';
  document.getElementById('painel').style.display = 'block';
  document.getElementById('who').textContent = u.nome;
  document.getElementById('whoPerfil').textContent = u.user + ' • ' + perfil;
  document.getElementById('avatarEq').textContent = (u.nome || '?').trim().charAt(0).toUpperCase();
  document.getElementById('filtroData').value = new Date().toISOString().slice(0, 10);
  document.getElementById('mesRel').value = new Date().toISOString().slice(0, 7);
  const ehSup = perfil === 'suporte';
  document.getElementById('usersCard').style.display = ehSup ? 'block' : 'none';
  document.getElementById('navUsers').style.display = ehSup ? 'inline-block' : 'none';
  carregar(); carregarCad(); relatorio();
  if (ehSup) carregarUsers();
}
async function carregar(todos) {
  const params = new URLSearchParams();
  if (!todos) {
    const d = document.getElementById('filtroData').value; if (d) params.set('data', d);
    const b = document.getElementById('filtroBarb')?.value; if (b) params.set('barbeiroId', b);
    const s = document.getElementById('filtroStatus')?.value; if (s) params.set('status', s);
  }
  const qs = params.toString() ? '?' + params.toString() : '';
  const el = document.getElementById('lista');
  el.innerHTML = '<tr><td colspan=9 style="color:var(--muted)">Carregando agenda…</td></tr>';
  const list = await fetch('/api/agendamentos' + qs, { headers: H() }).then(r => r.json());
  el.innerHTML = list.map(a => `<tr>
    <td>${fmtData(a.data)}</td><td><b>${a.hora}</b></td><td>${a.clienteNome}</td>
    <td><a target="_blank" style="color:var(--green)" href="https://wa.me/55${a.clienteTelefone}?text=${encodeURIComponent('Olá ' + a.clienteNome + '! Aqui é da GS Barber Shop sobre seu horário ' + fmtData(a.data) + ' às ' + a.hora + '.')}">📲 ${a.clienteTelefone}</a></td>
    <td>${a.barbeiroNome}</td><td>${a.servicoNome}</td><td><b>R$ ${a.preco}</b></td>
    <td><span class="badge ${a.status}">${a.status}</span></td>
    <td style="white-space:nowrap">
      <button class="ghost sm" title="Confirmar" onclick="setStatus('${a.id}','confirmado')">✓</button>
      <button class="ghost sm" title="Concluir" onclick="setStatus('${a.id}','concluido')">🏁</button>
      <button class="danger sm" title="Cancelar" onclick="setStatus('${a.id}','cancelado')">✕</button>
    </td></tr>`).join('') || '<tr><td colspan=9 style="color:var(--muted)">Sem agendamentos para este filtro.</td></tr>';
}
async function setStatus(id, status) {
  const r = await fetch('/api/agendamentos/' + id + '/status', { method: 'PATCH', headers: H(), body: JSON.stringify({ status }) });
  if (!r.ok) return toast('Falha ao atualizar.', 'err');
  toast('Status: ' + status, 'ok');
  carregar(); relatorio();
}
async function carregarCad() {
  const b = await fetch('/api/barbeiros').then(r => r.json());
  const s = await fetch('/api/servicos').then(r => r.json());
  document.getElementById('barbList').innerHTML = b.map(x => `<div><span>💈 <b>${x.nome}</b> <small style="color:var(--muted)">${x.especialidade || ''}</small></span><button class="danger sm" onclick="delB('${x.id}')">excluir</button></div>`).join('') || '<div>Nenhum barbeiro.</div>';
  document.getElementById('servList').innerHTML = s.map(x => `<div><span>✂️ <b>${x.nome}</b> <small style="color:var(--gold)">R$ ${x.preco}</small></span><button class="danger sm" onclick="delS('${x.id}')">excluir</button></div>`).join('') || '<div>Nenhum serviço.</div>';
  const fb = document.getElementById('filtroBarb');
  if (fb) fb.innerHTML = '<option value="">Todos</option>' + b.map(x => `<option value="${x.id}">${x.nome}</option>`).join('');
}
async function addBarbeiro() {
  const nome = document.getElementById('nbNome').value.trim(), especialidade = document.getElementById('nbEsp').value.trim(), telefone = document.getElementById('nbTel').value.trim();
  if (!nome) return toast('Informe o nome.', 'err');
  const r = await fetch('/api/barbeiros', { method: 'POST', headers: H(), body: JSON.stringify({ nome, especialidade, telefone }) });
  if (!r.ok) return toast('Falha ao adicionar.', 'err');
  document.getElementById('nbNome').value = ''; document.getElementById('nbEsp').value = ''; document.getElementById('nbTel').value = '';
  toast('Barbeiro adicionado.', 'ok'); carregarCad();
}
async function delB(id) { if (!confirm('Excluir barbeiro?')) return; await fetch('/api/barbeiros/' + id, { method: 'DELETE', headers: H() }); toast('Barbeiro excluído.', 'ok'); carregarCad(); }
async function addServico() {
  const nome = document.getElementById('nsNome').value.trim(), preco = Number(document.getElementById('nsPreco').value), duracaoMin = Number(document.getElementById('nsDur').value);
  if (!nome) return toast('Informe o nome.', 'err');
  const r = await fetch('/api/servicos', { method: 'POST', headers: H(), body: JSON.stringify({ nome, preco, duracaoMin }) });
  if (!r.ok) return toast('Falha ao adicionar.', 'err');
  document.getElementById('nsNome').value = '';
  toast('Serviço adicionado.', 'ok'); carregarCad();
}
async function delS(id) { if (!confirm('Excluir serviço?')) return; await fetch('/api/servicos/' + id, { method: 'DELETE', headers: H() }); toast('Serviço excluído.', 'ok'); carregarCad(); }
function exportar() {
  const mes = document.getElementById('mesRel').value;
  window.open('/api/agendamentos/export?mes=' + mes + '&t=' + encodeURIComponent(token), '_blank');
  toast('CSV exportado.', 'ok');
}
async function relatorio() {
  const mes = document.getElementById('mesRel').value;
  const r = await fetch('/api/relatorios/resumo?mes=' + mes, { headers: H() }).then(x => x.json());
  document.getElementById('kTotal').textContent = r.totalAgendamentos;
  document.getElementById('kTotSub').textContent = `${r.pendentes} pend • ${r.confirmados} conf`;
  document.getElementById('kFat').textContent = 'R$ ' + r.faturamento;
  document.getElementById('kConc').textContent = r.concluidos;
  document.getElementById('kConcSub').textContent = `${r.totalAgendamentos ? Math.round(r.concluidos / r.totalAgendamentos * 100) : 0}% conversão`;
  document.getElementById('kTicket').textContent = 'R$ ' + r.ticketMedio;
  const rank = (obj) => Object.entries(obj || {}).sort((a, b) => b[1].total - a[1].total).map(([k, v]) => `• ${k}: ${v.qtd}x → R$ ${v.total}`).join('\n') || '—';
  document.getElementById('relOut').textContent =
    `Mês: ${mes}\nFaturamento: R$ ${r.faturamento} | Ticket médio: R$ ${r.ticketMedio}\n` +
    `Agendamentos: ${r.totalAgendamentos} (${r.pendentes} pendentes, ${r.confirmados} confirmados, ${r.concluidos} concluídos)\n\n` +
    `POR BARBEIRO\n${rank(r.porBarbeiro)}\n\nPOR SERVIÇO\n${rank(r.porServico)}`;
}
// ---- Gestão de usuários (suporte) ----
async function carregarUsers() {
  const list = await fetch('/api/usuarios', { headers: H() }).then(r => r.json());
  document.getElementById('users').innerHTML = list.map(u => `<tr>
    <td><b>${u.user}</b></td><td>${u.nome}</td><td>${u.telefone || '—'}</td>
    <td><span class="badge ${u.perfil}">${u.perfil}</span></td>
    <td>${u.ativo === false ? '❌ não' : '✅ sim'}</td><td>${u.totalAgendamentos || 0}</td>
    <td><button class="ghost sm" onclick="editUser('${u.id}')">Editar</button></td>
  </tr>`).join('') || '<tr><td colspan=7>Sem usuários</td></tr>';
  window._users = list;
}
async function addUser() {
  const body = { nome: document.getElementById('nuNome').value, user: document.getElementById('nuUser').value, telefone: document.getElementById('nuTel').value, pass: document.getElementById('nuPass').value, perfil: document.getElementById('nuPerfil').value };
  const r = await fetch('/api/usuarios', { method: 'POST', headers: H(), body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) return toast(j.error || 'Erro', 'err');
  document.getElementById('nuNome').value = ''; document.getElementById('nuUser').value = ''; document.getElementById('nuTel').value = ''; document.getElementById('nuPass').value = '';
  toast('Usuário criado.', 'ok'); carregarUsers();
}
function editUser(id) {
  const u = (window._users || []).find(x => x.id === id);
  if (!u) return;
  editId = id;
  document.getElementById('euId').value = u.id;
  document.getElementById('euNome').value = u.nome;
  document.getElementById('euTel').value = u.telefone || '';
  document.getElementById('euPerfil').value = u.perfil;
  document.getElementById('euAtivo').value = String(u.ativo !== false);
  document.getElementById('euPass').value = '';
  document.getElementById('usersCard').scrollIntoView({ behavior: 'smooth' });
}
async function saveUser() {
  if (!editId) return toast('Escolha um usuário em Editar.', 'err');
  const body = { nome: document.getElementById('euNome').value, telefone: document.getElementById('euTel').value, perfil: document.getElementById('euPerfil').value, ativo: document.getElementById('euAtivo').value === 'true' };
  const p = document.getElementById('euPass').value;
  if (p) body.pass = p;
  const r = await fetch('/api/usuarios/' + editId, { method: 'PUT', headers: H(), body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) return toast(j.error || 'Erro', 'err');
  editId = null; toast('Usuário salvo.', 'ok'); carregarUsers();
}
async function delUser() {
  if (!editId) return toast('Escolha um usuário em Editar.', 'err');
  if (!confirm('Excluir esta conta? O histórico fica, mas o login para de funcionar.')) return;
  const r = await fetch('/api/usuarios/' + editId, { method: 'DELETE', headers: H() });
  const j = await r.json();
  if (!r.ok) return toast(j.error || 'Erro', 'err');
  editId = null;
  document.getElementById('euId').value = ''; document.getElementById('euNome').value = ''; document.getElementById('euTel').value = '';
  toast('Conta excluída.', 'ok'); carregarUsers();
}
if (token) show();
