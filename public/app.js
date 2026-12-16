let token = localStorage.getItem('gs_cli') || '';
let eu = null;
let servicos = [], barbeiros = [];
let servicoSel = null, horaSel = null;

function H() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }; }
function authMsg(t, ok) { const m = document.getElementById('authMsg'); m.className = 'msg ' + (ok ? 'ok' : 'err'); m.textContent = t; }
function showMsg(t, ok) { const m = document.getElementById('msg'); m.className = 'msg ' + (ok ? 'ok' : 'err'); m.textContent = t; }

function tab(q) {
  document.getElementById('boxLogin').style.display = q === 'login' ? 'block' : 'none';
  document.getElementById('boxCad').style.display = q === 'cad' ? 'block' : 'none';
  document.getElementById('authTitle').textContent = q === 'login' ? 'Entrar' : 'Criar conta';
}
async function fazerLogin() {
  const user = document.getElementById('lUser').value.trim();
  const pass = document.getElementById('lPass').value;
  if (!user || !pass) return authMsg('Informe usuário e senha.', false);
  const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, pass }) });
  const j = await r.json();
  if (!r.ok) return authMsg(j.error || 'Falha no login', false);
  if (j.usuario.perfil !== 'cliente') return authMsg('Essa conta é da equipe. Use a página Equipe / Admin.', false);
  token = j.token; localStorage.setItem('gs_cli', token);
  entrar();
}
async function cadastrar() {
  const nome = document.getElementById('cNome').value.trim();
  const user = document.getElementById('cUser').value.trim();
  const telefone = document.getElementById('cTel').value.trim();
  const pass = document.getElementById('cPass').value;
  const r = await fetch('/api/clientes/cadastro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome, user, telefone, pass }) });
  const j = await r.json();
  if (!r.ok) return authMsg(j.error || 'Falha no cadastro', false);
  token = j.token; localStorage.setItem('gs_cli', token);
  entrar();
}
function sair() { localStorage.removeItem('gs_cli'); token = ''; eu = null; location.reload(); }
async function entrar() {
  const r = await fetch('/api/me', { headers: H() });
  if (!r.ok) { sair(); return; }
  eu = await r.json();
  document.getElementById('authCard').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  document.getElementById('hello').textContent = eu.nome;
  document.getElementById('meNome').value = eu.nome || '';
  document.getElementById('meTel').value = eu.telefone || '';
  load();
}
async function salvarPerfil() {
  const nome = document.getElementById('meNome').value;
  const telefone = document.getElementById('meTel').value;
  const pass = document.getElementById('mePass').value;
  const r = await fetch('/api/me', { method: 'PUT', headers: H(), body: JSON.stringify({ nome, telefone, ...(pass ? { pass } : {}) }) });
  const j = await r.json();
  const m = document.getElementById('perfilMsg');
  if (!r.ok) { m.className = 'msg err'; m.textContent = j.error; return; }
  eu = j; m.className = 'msg ok'; m.textContent = 'Dados salvos!';
  document.getElementById('hello').textContent = eu.nome;
  document.getElementById('mePass').value = '';
}

async function load() {
  const [s, b] = await Promise.all([
    fetch('/api/servicos').then(r => r.json()),
    fetch('/api/barbeiros').then(r => r.json())
  ]);
  servicos = s.filter(x => x.ativo !== false); barbeiros = b.filter(x => x.ativo !== false);
  const sb = document.getElementById('barbeiro');
  sb.innerHTML = barbeiros.map(x => `<option value="${x.id}">${x.nome} - ${x.especialidade || ''}</option>`).join('');
  document.getElementById('servicos').innerHTML = servicos.map(x => `
    <div class="servico" id="sv-${x.id}" onclick="selServ('${x.id}')">
    <strong>${x.nome}</strong><br>R$ ${x.preco} • ${x.duracaoMin}min
    </div>`).join('');
  const d = document.getElementById('data');
  const hoje = new Date().toISOString().slice(0, 10);
  d.min = hoje; d.value = hoje;
  d.onchange = loadHoras; sb.onchange = loadHoras;
  if (servicos.length) selServ(servicos[0].id);
  else loadHoras();
  verMeus();
}
function selServ(id) { servicoSel = id; document.querySelectorAll('.servico').forEach(e => e.classList.remove('sel')); document.getElementById('sv-' + id).classList.add('sel'); loadHoras(); }
async function loadHoras() {
  const data = document.getElementById('data').value;
  const barbeiroId = document.getElementById('barbeiro').value;
  if (!data || !barbeiroId) return;
  const r = await fetch(`/api/horarios-disponiveis?data=${data}&barbeiroId=${barbeiroId}&servicoId=${servicoSel || ''}`).then(x => x.json());
  const div = document.getElementById('horas');
  const todas = []; for (let h = 9; h < 19; h++) { todas.push(String(h).padStart(2, '0') + ':00'); todas.push(String(h).padStart(2, '0') + ':30'); }
  div.innerHTML = todas.map(h => {
    const ok = r.disponiveis.includes(h);
    return `<div class="hora ${ok ? '' : 'ocup'}" onclick="selHora('${h}')">${h}</div>`;
  }).join('');
  horaSel = null;
}
function selHora(h) { horaSel = h; document.querySelectorAll('.hora').forEach(e => e.classList.remove('sel')); [...document.querySelectorAll('.hora')].find(e => e.textContent === h)?.classList.add('sel'); }
async function agendar() {
  const data = document.getElementById('data').value;
  const barbeiroId = document.getElementById('barbeiro').value;
  const obs = document.getElementById('obs').value;
  if (!data || !horaSel || !servicoSel || !barbeiroId) return showMsg('Escolha serviço, data e horário.', false);
  const res = await fetch('/api/agendamentos', { method: 'POST', headers: H(), body: JSON.stringify({ data, hora: horaSel, barbeiroId, servicoId: servicoSel, observacao: obs }) });
  const j = await res.json();
  if (!res.ok) return showMsg(j.error || 'Erro', false);
  const serv = servicos.find(s => s.id === servicoSel);
  const barb = barbeiros.find(b => b.id === barbeiroId);
  const txt = encodeURIComponent(`Olá ${eu.nome}! Seu horário na GS Barber Shop está marcado: ${serv?.nome} com ${barb?.nome} dia ${data} às ${horaSel}.`);
  const link = `https://wa.me/55${eu.telefone}?text=${txt}`;
  showMsg(`Agendado! ${data} às ${horaSel}. Confirmar no WhatsApp: ${link}`, true);
  window.open(link, '_blank');
  document.getElementById('obs').value = '';
  loadHoras(); verMeus();
}
async function verMeus() {
  const r = await fetch('/api/agendamentos', { headers: H() });
  if (!r.ok) return;
  const meus = await r.json();
  document.getElementById('meus').innerHTML = meus.map(a => `<tr><td>${a.data}</td><td>${a.hora}</td><td>${a.barbeiroNome}</td><td>${a.servicoNome}</td><td><span class="badge ${a.status}">${a.status}</span></td><td>${a.status === 'pendente' ? `<button class="danger" onclick="cancelar('${a.id}')">Cancelar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan=6>Nenhum agendamento ainda</td></tr>';
}
async function cancelar(id) {
  if (!confirm('Cancelar este agendamento?')) return;
  const r = await fetch('/api/agendamentos/' + id + '/cancelar', { method: 'POST', headers: H() });
  if (!r.ok) { const j = await r.json(); return showMsg(j.error || 'Erro ao cancelar', false); }
  verMeus(); loadHoras();
}
if (token) entrar();
