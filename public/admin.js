let token = localStorage.getItem('gs_token') || '';
let perfil = '';
let editId = null;
function H() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }; }
async function login() {
  const user = document.getElementById('user').value, pass = document.getElementById('pass').value;
  const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, pass }) });
  const j = await r.json();
  if (!r.ok) { const m = document.getElementById('loginMsg'); m.className = 'msg err'; m.textContent = j.error; return; }
  if (j.usuario.perfil === 'cliente') { const m = document.getElementById('loginMsg'); m.className = 'msg err'; m.textContent = 'Conta de cliente: use a página Agendar.'; return; }
  token = j.token; localStorage.setItem('gs_token', token); show(j.usuario);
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
  document.getElementById('who').textContent = u.nome + ' (' + u.user + ')';
  document.getElementById('whoPerfil').textContent = perfil;
  document.getElementById('filtroData').value = new Date().toISOString().slice(0, 10);
  document.getElementById('mesRel').value = new Date().toISOString().slice(0, 7);
  const ehSup = perfil === 'suporte';
  document.getElementById('usersCard').style.display = ehSup ? 'block' : 'none';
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
  const list = await fetch('/api/agendamentos' + qs, { headers: H() }).then(r => r.json());
  document.getElementById('lista').innerHTML = list.map(a => `<tr>
    <td>${a.data}</td><td>${a.hora}</td><td>${a.clienteNome}</td>
    <td><a target="_blank" style="color:#4ade80" href="https://wa.me/55${a.clienteTelefone}?text=${encodeURIComponent('Olá ' + a.clienteNome + '! Aqui é da GS Barber Shop sobre seu horário ' + a.data + ' às ' + a.hora + '.')}">${a.clienteTelefone}</a></td>
    <td>${a.barbeiroNome}</td><td>${a.servicoNome}</td><td>R$ ${a.preco}</td>
    <td><span class="badge ${a.status}">${a.status}</span></td>
    <td>
      <button class="ghost" onclick="setStatus('${a.id}','confirmado')">OK</button>
      <button class="ghost" onclick="setStatus('${a.id}','concluido')">Fim</button>
      <button class="danger" onclick="setStatus('${a.id}','cancelado')">X</button>
    </td></tr>`).join('') || '<tr><td colspan=9>Sem agendamentos</td></tr>';
}
async function setStatus(id, status) {
  await fetch('/api/agendamentos/' + id + '/status', { method: 'PATCH', headers: H(), body: JSON.stringify({ status }) });
  carregar(); relatorio();
}
async function carregarCad() {
  const b = await fetch('/api/barbeiros').then(r => r.json());
  const s = await fetch('/api/servicos').then(r => r.json());
  document.getElementById('barbList').innerHTML = b.map(x => `<div>${x.nome} (${x.especialidade || '-'}) <button class="danger" onclick="delB('${x.id}')">excluir</button></div>`).join('');
  document.getElementById('servList').innerHTML = s.map(x => `<div>${x.nome} - R$ ${x.preco} <button class="danger" onclick="delS('${x.id}')">excluir</button></div>`).join('');
  const fb = document.getElementById('filtroBarb');
  if (fb) fb.innerHTML = '<option value="">Todos barbeiros</option>' + b.map(x => `<option value="${x.id}">${x.nome}</option>`).join('');
}
async function addBarbeiro() {
  const nome = document.getElementById('nbNome').value.trim(), especialidade = document.getElementById('nbEsp').value.trim(), telefone = document.getElementById('nbTel').value.trim();
  if (!nome) return alert('Informe o nome');
  await fetch('/api/barbeiros', { method: 'POST', headers: H(), body: JSON.stringify({ nome, especialidade, telefone }) }); carregarCad();
}
async function delB(id) { if (!confirm('Excluir barbeiro?')) return; await fetch('/api/barbeiros/' + id, { method: 'DELETE', headers: H() }); carregarCad(); }
async function addServico() {
  const nome = document.getElementById('nsNome').value.trim(), preco = Number(document.getElementById('nsPreco').value), duracaoMin = Number(document.getElementById('nsDur').value);
  if (!nome) return alert('Informe o nome');
  await fetch('/api/servicos', { method: 'POST', headers: H(), body: JSON.stringify({ nome, preco, duracaoMin }) }); carregarCad();
}
async function delS(id) { if (!confirm('Excluir serviço?')) return; await fetch('/api/servicos/' + id, { method: 'DELETE', headers: H() }); carregarCad(); }
function exportar() {
  const mes = document.getElementById('mesRel').value;
  window.open('/api/agendamentos/export?mes=' + mes + '&t=' + encodeURIComponent(token), '_blank');
}
async function relatorio() {
  const mes = document.getElementById('mesRel').value;
  const r = await fetch('/api/relatorios/resumo?mes=' + mes, { headers: H() }).then(x => x.json());
  document.getElementById('kTotal').textContent = r.totalAgendamentos;
  document.getElementById('kFat').textContent = 'R$ ' + r.faturamento;
  document.getElementById('kConc').textContent = r.concluidos;
  document.getElementById('kTicket').textContent = 'R$ ' + r.ticketMedio;
  document.getElementById('relOut').textContent = JSON.stringify(r, null, 2);
}
// ---- Gestão de usuários (suporte) ----
async function carregarUsers() {
  const list = await fetch('/api/usuarios', { headers: H() }).then(r => r.json());
  document.getElementById('users').innerHTML = list.map(u => `<tr>
    <td>${u.user}</td><td>${u.nome}</td><td>${u.telefone || '-'}</td>
    <td><span class="badge ${u.perfil === 'suporte' ? 'confirmado' : u.perfil === 'admin' ? 'concluido' : 'pendente'}">${u.perfil}</span></td>
    <td>${u.ativo === false ? 'não' : 'sim'}</td><td>${u.totalAgendamentos || 0}</td>
    <td><button class="ghost" onclick="editUser('${u.id}')">Editar</button></td>
  </tr>`).join('') || '<tr><td colspan=7>Sem usuários</td></tr>';
  window._users = list;
}
async function addUser() {
  const body = { nome: document.getElementById('nuNome').value, user: document.getElementById('nuUser').value, telefone: document.getElementById('nuTel').value, pass: document.getElementById('nuPass').value, perfil: document.getElementById('nuPerfil').value };
  const r = await fetch('/api/usuarios', { method: 'POST', headers: H(), body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) return alert(j.error || 'Erro');
  document.getElementById('nuNome').value = ''; document.getElementById('nuUser').value = ''; document.getElementById('nuTel').value = ''; document.getElementById('nuPass').value = '';
  carregarUsers();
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
  document.getElementById('usersCard').scrollIntoView();
}
async function saveUser() {
  if (!editId) return alert('Escolha um usuário em Editar.');
  const body = { nome: document.getElementById('euNome').value, telefone: document.getElementById('euTel').value, perfil: document.getElementById('euPerfil').value, ativo: document.getElementById('euAtivo').value === 'true' };
  const p = document.getElementById('euPass').value;
  if (p) body.pass = p;
  const r = await fetch('/api/usuarios/' + editId, { method: 'PUT', headers: H(), body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) return alert(j.error || 'Erro');
  editId = null; carregarUsers();
}
async function delUser() {
  if (!editId) return alert('Escolha um usuário em Editar.');
  if (!confirm('Excluir esta conta? Os agendamentos dela ficam no histórico, mas o login para de funcionar.')) return;
  const r = await fetch('/api/usuarios/' + editId, { method: 'DELETE', headers: H() });
  const j = await r.json();
  if (!r.ok) return alert(j.error || 'Erro');
  editId = null;
  document.getElementById('euId').value = ''; document.getElementById('euNome').value = ''; document.getElementById('euTel').value = '';
  carregarUsers();
}
if (token) show();
