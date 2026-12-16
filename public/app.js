let token = localStorage.getItem('gs_cli') || '';
let eu = null;
let marca = null;
let servicos = [], barbeiros = [];
let servicoSel = null, horaSel = null;

function H() { return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token }; }
function toast(t, tipo) {
  const box = document.getElementById('toasts'); if (!box) return;
  const d = document.createElement('div');
  d.className = 'toast ' + (tipo || '');
  d.textContent = t; box.appendChild(d);
  setTimeout(() => d.remove(), 4200);
}
function authMsg(t, ok) { const m = document.getElementById('authMsg'); m.className = 'msg ' + (ok ? 'ok' : 'err'); m.textContent = t; }
function showMsg(t, ok, link) {
  const m = document.getElementById('msg');
  m.className = 'msg ' + (ok ? 'ok' : 'err');
  m.innerHTML = '';
  m.appendChild(document.createTextNode(t));
  if (link) { m.appendChild(document.createElement('br')); const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.textContent = 'Confirmar no WhatsApp →'; m.appendChild(a); }
}
function fmtData(iso) { const p = String(iso || '').split('-'); return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso; }
function step(n) {
  ['st1', 'st2', 'st3'].forEach((id, i) => {
    const el = document.getElementById(id); if (!el) return;
    el.classList.toggle('done', i + 1 < n);
    el.classList.toggle('now', i + 1 === n);
  });
}
/* Aplica nome + logo da barbearia do cliente em toda a tela */
function aplicaMarca() {
  if (!marca) return;
  document.querySelectorAll('[data-marca-nome]').forEach(e => e.textContent = marca.nome);
  document.querySelectorAll('.logo-mark').forEach(e => {
    if (marca.logo) { e.innerHTML = ''; e.style.backgroundImage = `url(${marca.logo})`; e.style.backgroundSize = 'cover'; e.style.backgroundPosition = 'center'; }
  });
  const wa = document.querySelectorAll('[data-marca-wa]');
  wa.forEach(e => e.textContent = marca.nome);
  const hs = document.getElementById('heroHorario'); if (hs) hs.textContent = `${marca.abertura || '09:00'}–${marca.fechamento || '19:00'}`;
  document.title = `${marca.nome} — Agende seu horário`;
}

function tab(q) {
  document.getElementById('boxLogin').style.display = q === 'login' ? 'block' : 'none';
  document.getElementById('boxCad').style.display = q === 'cad' ? 'block' : 'none';
  document.getElementById('tabLogin').classList.toggle('on', q === 'login');
  document.getElementById('tabCad').classList.toggle('on', q === 'cad');
  document.getElementById('authTitle').textContent = q === 'login' ? 'Entrar' : 'Criar conta';
}
async function carregarLojas() {
  const list = await fetch('/api/lojas/publicas').then(r => r.json()).catch(() => []);
  const sel = document.getElementById('cLoja');
  sel.innerHTML = list.map(l => `<option value="${l.id}">${l.nome}</option>`).join('') || '<option value="">Nenhuma barbearia ativa</option>';
}
async function fazerLogin() {
  const user = document.getElementById('lUser').value.trim();
  const pass = document.getElementById('lPass').value;
  if (!user || !pass) return authMsg('Informe usuário e senha.', false);
  const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user, pass }) });
  const j = await r.json();
  if (!r.ok) return authMsg(j.error || 'Falha no login', false);
  if (j.usuario.perfil !== 'cliente') return authMsg('Essa conta é da equipe. Use a página Equipe.', false);
  token = j.token; localStorage.setItem('gs_cli', token);
  toast('Bem-vindo de volta, ' + j.usuario.nome + '!', 'ok');
  entrar();
}
async function cadastrar() {
  const nome = document.getElementById('cNome').value.trim();
  const user = document.getElementById('cUser').value.trim();
  const telefone = document.getElementById('cTel').value.trim();
  const pass = document.getElementById('cPass').value;
  const lojaId = document.getElementById('cLoja').value;
  if (!lojaId) return authMsg('Escolha a barbearia.', false);
  const r = await fetch('/api/clientes/cadastro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome, user, telefone, pass, lojaId }) });
  const j = await r.json();
  if (!r.ok) return authMsg(j.error || 'Falha no cadastro', false);
  token = j.token; localStorage.setItem('gs_cli', token);
  toast('Conta criada! Vamos agendar seu primeiro horário.', 'ok');
  entrar();
}
function sair() { localStorage.removeItem('gs_cli'); token = ''; eu = null; marca = null; location.reload(); }
async function entrar() {
  const r = await fetch('/api/me', { headers: H() });
  if (!r.ok) { sair(); return; }
  eu = await r.json();
  marca = eu.loja || null;
  if (!marca && eu.lojaId) marca = await fetch('/api/loja/publica?lojaId=' + eu.lojaId).then(x => x.json()).catch(() => null);
  aplicaMarca();
  document.getElementById('authCard').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  document.getElementById('hello').textContent = eu.nome.split(' ')[0];
  document.getElementById('avatar').textContent = (eu.nome || '?').trim().charAt(0).toUpperCase();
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
  eu = { ...eu, ...j }; m.className = 'msg ok'; m.textContent = 'Dados salvos!';
  document.getElementById('hello').textContent = eu.nome.split(' ')[0];
  document.getElementById('avatar').textContent = (eu.nome || '?').trim().charAt(0).toUpperCase();
  document.getElementById('mePass').value = '';
  toast('Perfil atualizado.', 'ok');
}

async function load() {
  document.getElementById('servicos').innerHTML = '<div class="servico">Carregando…</div>'.repeat(3);
  const [s, b] = await Promise.all([
    fetch('/api/servicos', { headers: H() }).then(r => r.json()),
    fetch('/api/barbeiros', { headers: H() }).then(r => r.json())
  ]);
  servicos = (Array.isArray(s) ? s : []).filter(x => x.ativo !== false);
  barbeiros = (Array.isArray(b) ? b : []).filter(x => x.ativo !== false);
  const hs = document.getElementById('hsServ'); if (hs) hs.textContent = servicos.length;
  const sb = document.getElementById('barbeiro');
  sb.innerHTML = barbeiros.map(x => `<option value="${x.id}">${x.nome} — ${x.especialidade || 'corte'}</option>`).join('');
  document.getElementById('servicos').innerHTML = servicos.map(x => `
    <div class="servico" id="sv-${x.id}" onclick="selServ('${x.id}')" role="button" tabindex="0">
    <strong>${x.nome}</strong>
    <span class="preco">R$ ${x.preco}</span> <span class="dur">• ${x.duracaoMin} min</span>
    </div>`).join('') || '<p style="color:var(--muted)">Nenhum serviço ativo.</p>';
  const d = document.getElementById('data');
  const hoje = new Date().toISOString().slice(0, 10);
  d.min = hoje; d.value = hoje;
  d.onchange = loadHoras; sb.onchange = loadHoras;
  if (servicos.length) selServ(servicos[0].id); else loadHoras();
  verMeus();
}
function selServ(id) {
  servicoSel = id;
  document.querySelectorAll('.servico').forEach(e => e.classList.remove('sel'));
  document.getElementById('sv-' + id).classList.add('sel');
  step(2); loadHoras(); resumo();
}
async function loadHoras() {
  const data = document.getElementById('data').value;
  const barbeiroId = document.getElementById('barbeiro').value;
  if (!data || !barbeiroId) return;
  const div = document.getElementById('horas');
  div.innerHTML = '<span style="color:var(--muted);font-size:.85rem">Buscando horários…</span>';
  const r = await fetch(`/api/horarios-disponiveis?data=${data}&barbeiroId=${barbeiroId}&servicoId=${servicoSel || ''}`, { headers: H() }).then(x => x.json());
  const ini = marca ? marca.abertura || '09:00' : '09:00';
  const fim = marca ? marca.fechamento || '19:00' : '19:00';
  const [h0, m0] = ini.split(':').map(Number); const [h1] = fim.split(':').map(Number);
  const todas = []; for (let h = h0; h < h1; h++) { todas.push(String(h).padStart(2, '0') + ':00'); todas.push(String(h).padStart(2, '0') + ':30'); }
  if (m0 === 30) todas.shift();
  div.innerHTML = todas.map(h => {
    const ok = r.disponiveis.includes(h);
    return `<div class="hora ${ok ? '' : 'ocup'}" role="button" tabindex="0" onclick="selHora('${h}')">${h}</div>`;
  }).join('') || '<span style="color:var(--muted)">Sem horários neste dia.</span>';
  horaSel = null; resumo(); step(2);
  const lb = document.querySelector('[data-slot-range]'); if (lb) lb.textContent = `${ini} – ${fim}`;
}
function selHora(h) {
  horaSel = h;
  document.querySelectorAll('.hora').forEach(e => e.classList.remove('sel'));
  [...document.querySelectorAll('.hora')].find(e => e.textContent === h)?.classList.add('sel');
  step(3); resumo();
}
function resumo() {
  const box = document.getElementById('resumoBox');
  if (!servicoSel || !horaSel) { box.style.display = 'none'; return; }
  const serv = servicos.find(s => s.id === servicoSel);
  const barb = barbeiros.find(b => b.id === document.getElementById('barbeiro').value);
  const data = document.getElementById('data').value;
  document.getElementById('resumoTxt').textContent = `${serv?.nome} com ${barb?.nome} • ${fmtData(data)} às ${horaSel} • R$ ${serv?.preco}`;
  box.style.display = 'block';
}
async function agendar() {
  const btn = document.getElementById('btnAgendar');
  const data = document.getElementById('data').value;
  const barbeiroId = document.getElementById('barbeiro').value;
  const obs = document.getElementById('obs').value;
  if (!data || !horaSel || !servicoSel || !barbeiroId) return showMsg('Complete as 3 etapas: serviço, data/barbeiro e horário.', false);
  btn.disabled = true; btn.textContent = 'Agendando…';
  try {
    const res = await fetch('/api/agendamentos', { method: 'POST', headers: H(), body: JSON.stringify({ data, hora: horaSel, barbeiroId, servicoId: servicoSel, observacao: obs }) });
    const j = await res.json();
    if (!res.ok) { showMsg(j.error || 'Erro', false); return; }
    const serv = servicos.find(s => s.id === servicoSel);
    const barb = barbeiros.find(b => b.id === barbeiroId);
    const nomeLoja = marca ? marca.nome : 'nossa barbearia';
    const txt = encodeURIComponent(`Olá ${eu.nome}! Seu horário na ${nomeLoja} está marcado: ${serv?.nome} com ${barb?.nome} dia ${fmtData(data)} às ${horaSel}.`);
    const link = `https://wa.me/55${eu.telefone}?text=${txt}`;
    showMsg(`Agendado com sucesso! ${fmtData(data)} às ${horaSel}.`, true, link);
    window.open(link, '_blank');
    toast('Horário confirmado!', 'ok');
    document.getElementById('obs').value = '';
    step(2);
    loadHoras(); verMeus();
  } finally { btn.disabled = false; btn.textContent = '✓ Confirmar agendamento'; }
}
async function verMeus() {
  const r = await fetch('/api/agendamentos', { headers: H() });
  if (!r.ok) return;
  const meus = await r.json();
  const prox = meus.filter(a => a.status !== 'cancelado').sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora))[0];
  const pb = document.getElementById('proximoBox');
  if (prox) { pb.style.display = 'block'; document.getElementById('proximoTxt').textContent = `${prox.servicoNome} • ${fmtData(prox.data)} às ${prox.hora} com ${prox.barbeiroNome} (${prox.status})`; }
  else pb.style.display = 'none';
  document.getElementById('meus').innerHTML = meus.map(a => `<tr>
    <td>${fmtData(a.data)}</td><td><b>${a.hora}</b></td><td>${a.barbeiroNome}</td><td>${a.servicoNome}</td>
    <td><span class="badge ${a.status}">${a.status}</span></td>
    <td style="white-space:nowrap">${a.status === 'pendente' ? `<button class="ghost sm" onclick="remarcar('${a.id}')">Remarcar</button> <button class="danger sm" onclick="cancelar('${a.id}')">Cancelar</button>` : ''}</td>
  </tr>`).join('') || '<tr><td colspan=6 style="color:var(--muted)">Nenhum agendamento ainda — escolha um serviço acima.</td></tr>';
}
async function cancelar(id) {
  if (!confirm('Cancelar este agendamento?')) return;
  const r = await fetch('/api/agendamentos/' + id + '/cancelar', { method: 'POST', headers: H() });
  if (!r.ok) { const j = await r.json(); return showMsg(j.error || 'Erro ao cancelar', false); }
  toast('Agendamento cancelado.', 'ok');
  verMeus(); loadHoras();
}
async function remarcar(id) {
  const data = prompt('Nova data (AAAA-MM-DD):', document.getElementById('data').value);
  if (!data) return;
  const hora = prompt('Novo horário (HH:MM, ex 14:30):', '10:00');
  if (!hora) return;
  const r = await fetch('/api/agendamentos/' + id, { method: 'PUT', headers: H(), body: JSON.stringify({ data, hora }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return toast(j.error || 'Não foi possível remarcar.', 'err');
  toast('Horário remarcado!', 'ok');
  verMeus(); loadHoras();
}
carregarLojas();
if (token) entrar();
