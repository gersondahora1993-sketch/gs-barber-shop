const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    const seed = {
      usuarios: [{ id: 'u1', user: 'admin', pass: '1234', nome: 'Administrador', perfil: 'admin' }],
      barbeiros: [
        { id: 'b1', nome: 'Gabriel Souza', telefone: '11999990001', especialidade: 'Degrade / Tesoura', ativo: true },
        { id: 'b2', nome: 'Diego Santos', telefone: '11999990002', especialidade: 'Barba / Acabamento', ativo: true }
      ],
      servicos: [
        { id: 's1', nome: 'Corte Masculino', preco: 50, duracaoMin: 40, ativo: true },
        { id: 's2', nome: 'Barba', preco: 35, duracaoMin: 30, ativo: true },
        { id: 's3', nome: 'Corte + Barba', preco: 80, duracaoMin: 70, ativo: true },
        { id: 's4', nome: 'Sobrancelha', preco: 15, duracaoMin: 15, ativo: true },
        { id: 's5', nome: 'Pezinho / Acabamento', preco: 20, duracaoMin: 15, ativo: true }
      ],
      agendamentos: []
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2));
    return seed;
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}
function saveDB(db) { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }
function uid(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1000); }

const TOKENS = new Map();
function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.replace('Bearer ', '') || req.query.t || '';
  if (token && TOKENS.has(token)) { req.user = TOKENS.get(token); return next(); }
  return res.status(401).json({ error: 'Nao autorizado. Faca login.' });
}

app.post('/api/login', (req, res) => {
  const { user, pass } = req.body || {};
  const db = loadDB();
  const u = db.usuarios.find(x => x.user === user && x.pass === pass);
  if (!u) return res.status(401).json({ error: 'Usuario ou senha invalidos (tente admin / 1234)' });
  const token = 'tok_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  TOKENS.set(token, { id: u.id, user: u.user, nome: u.nome, perfil: u.perfil });
  res.json({ token, usuario: TOKENS.get(token) });
});

app.get('/api/config', (req, res) => {
  res.json({ nome: 'GS Barber Shop', abertura: '09:00', fechamento: '19:00', intervaloMin: 30 });
});

app.get('/api/barbeiros', (req, res) => res.json(loadDB().barbeiros));
app.post('/api/barbeiros', auth, (req, res) => {
  const db = loadDB();
  const b = { id: uid('b'), ativo: true, ...req.body };
  if (!b.nome) return res.status(400).json({ error: 'Nome obrigatorio' });
  db.barbeiros.push(b); saveDB(db);
  res.status(201).json(b);
});
app.put('/api/barbeiros/:id', auth, (req, res) => {
  const db = loadDB();
  const i = db.barbeiros.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  db.barbeiros[i] = { ...db.barbeiros[i], ...req.body };
  saveDB(db); res.json(db.barbeiros[i]);
});
app.delete('/api/barbeiros/:id', auth, (req, res) => {
  const db = loadDB();
  db.barbeiros = db.barbeiros.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

app.get('/api/servicos', (req, res) => res.json(loadDB().servicos));
app.post('/api/servicos', auth, (req, res) => {
  const db = loadDB();
  const s = { id: uid('s'), ativo: true, ...req.body };
  if (!s.nome) return res.status(400).json({ error: 'Nome obrigatorio' });
  s.preco = Number(s.preco) || 0; s.duracaoMin = Number(s.duracaoMin) || 30;
  db.servicos.push(s); saveDB(db);
  res.status(201).json(s);
});
app.put('/api/servicos/:id', auth, (req, res) => {
  const db = loadDB();
  const i = db.servicos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  db.servicos[i] = { ...db.servicos[i], ...req.body };
  saveDB(db); res.json(db.servicos[i]);
});
app.delete('/api/servicos/:id', auth, (req, res) => {
  const db = loadDB();
  db.servicos = db.servicos.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

function toMin(hhmm) { const p = hhmm.split(':').map(Number); return p[0]*60+p[1]; }
function toHHMM(m) { return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); }
function hojeISO() { const d = new Date(); return d.toISOString().slice(0,10); }
function overlap(aIni, aDur, bIni, bDur) { return aIni < bIni + bDur && bIni < aIni + aDur; }
function duracaoDe(db, ag) {
  const s = db.servicos.find(x => x.id === ag.servicoId);
  if (ag.duracaoMin) return Number(ag.duracaoMin);
  return s ? Number(s.duracaoMin) || 30 : 30;
}

app.get('/api/agendamentos', (req, res) => {
  const db = loadDB();
  let list = db.agendamentos;
  const { data, barbeiroId, status } = req.query;
  if (data) list = list.filter(a => a.data === data);
  if (barbeiroId) list = list.filter(a => a.barbeiroId === barbeiroId);
  if (status) list = list.filter(a => a.status === status);
  list = [...list].sort((a,b) => (a.data+a.hora).localeCompare(b.data+b.hora));
  const out = list.map(a => ({
    ...a,
    barbeiroNome: (db.barbeiros.find(b => b.id === a.barbeiroId) || {}).nome || '-',
    servicoNome: (db.servicos.find(s => s.id === a.servicoId) || {}).nome || '-',
    servicoPreco: (db.servicos.find(s => s.id === a.servicoId) || {}).preco || a.preco || 0
  }));
  res.json(out);
});

app.get('/api/horarios-disponiveis', (req, res) => {
  const { data, barbeiroId, servicoId } = req.query;
  if (!data || !barbeiroId) return res.status(400).json({ error: 'Informe data e barbeiroId' });
  const db = loadDB();
  const durNovo = servicoId ? duracaoDe(db, { servicoId }) : 30;
  const doDia = db.agendamentos.filter(a => a.data===data && a.barbeiroId===barbeiroId && a.status!=='cancelado');
  const slots = [];
  for (let m = toMin('09:00'); m + durNovo <= toMin('19:00'); m += 30) {
    const h = toHHMM(m);
    const conflita = doDia.some(a => overlap(m, durNovo, toMin(a.hora), duracaoDe(db, a)));
    if (!conflita) slots.push(h);
  }
  res.json({ data, barbeiroId, disponiveis: slots });
});

app.post('/api/agendamentos', (req, res) => {
  const db = loadDB();
  const { clienteNome, clienteTelefone, data, hora, barbeiroId, servicoId, observacao } = req.body || {};
  if (!clienteNome || !clienteTelefone || !data || !hora || !barbeiroId || !servicoId)
    return res.status(400).json({ error: 'Preencha nome, telefone, data, hora, barbeiro e servico.' });
  const tel = String(clienteTelefone).replace(/\D/g,'');
  if (tel.length < 10 || tel.length > 11)
    return res.status(400).json({ error: 'Telefone invalido. Use DDD + numero (10 ou 11 digitos).' });
  if (data < hojeISO())
    return res.status(400).json({ error: 'Nao e possivel agendar em data passada.' });
  if (!db.barbeiros.some(b => b.id === barbeiroId))
    return res.status(400).json({ error: 'Barbeiro invalido.' });
  if (!db.servicos.some(s => s.id === servicoId))
    return res.status(400).json({ error: 'Servico invalido.' });
  const durNovo = duracaoDe(db, { servicoId });
  const conflito = db.agendamentos.find(a => {
    if (a.data !== data || a.barbeiroId !== barbeiroId || a.status === 'cancelado') return false;
    return overlap(toMin(hora), durNovo, toMin(a.hora), duracaoDe(db, a));
  });
  if (conflito) return res.status(409).json({ error: 'Horario em conflito com outro agendamento (considere a duracao do servico).' });
  const serv = db.servicos.find(s => s.id === servicoId);
  const ag = {
    id: uid('a'), clienteNome: String(clienteNome).trim(),
    clienteTelefone: tel,
    data, hora, barbeiroId, servicoId,
    preco: serv ? serv.preco : 0,
    duracaoMin: serv ? serv.duracaoMin : durNovo,
    observacao: observacao || '', status: 'pendente',
    criadoEm: new Date().toISOString()
  };
  db.agendamentos.push(ag); saveDB(db);
  res.status(201).json(ag);
});

app.put('/api/agendamentos/:id', auth, (req, res) => {
  const db = loadDB();
  const i = db.agendamentos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  const next = { ...db.agendamentos[i], ...req.body };
  const conflito = db.agendamentos.find(a => {
    if (a.id === next.id || a.data !== next.data || a.barbeiroId !== next.barbeiroId || a.status === 'cancelado') return false;
    return overlap(toMin(next.hora), duracaoDe(db, next), toMin(a.hora), duracaoDe(db, a));
  });
  if (conflito) return res.status(409).json({ error: 'Novo horario em conflito.' });
  db.agendamentos[i] = next; saveDB(db);
  res.json(next);
});

app.patch('/api/agendamentos/:id/status', auth, (req, res) => {
  const db = loadDB();
  const i = db.agendamentos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  const { status } = req.body || {};
  if (!['pendente','confirmado','concluido','cancelado'].includes(status))
    return res.status(400).json({ error: 'Status invalido' });
  db.agendamentos[i].status = status; saveDB(db);
  res.json(db.agendamentos[i]);
});

app.post('/api/agendamentos/:id/cancelar', (req, res) => {
  const db = loadDB();
  const i = db.agendamentos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  const { clienteTelefone } = req.body || {};
  const tel = String(clienteTelefone || '').replace(/\D/g, '');
  if (!tel || db.agendamentos[i].clienteTelefone !== tel)
    return res.status(403).json({ error: 'Telefone nao confere com o agendamento.' });
  if (db.agendamentos[i].status !== 'pendente')
    return res.status(400).json({ error: 'So e possivel cancelar agendamento pendente.' });
  db.agendamentos[i].status = 'cancelado'; saveDB(db);
  res.json(db.agendamentos[i]);
});

app.delete('/api/agendamentos/:id', auth, (req, res) => {
  const db = loadDB();
  db.agendamentos = db.agendamentos.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

app.get('/api/agendamentos/export', auth, (req, res) => {
  const db = loadDB();
  const { mes } = req.query;
  let list = [...db.agendamentos].sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  if (mes) list = list.filter(a => a.data.startsWith(mes));
  const nomeB = id => (db.barbeiros.find(b => b.id === id) || {}).nome || id;
  const nomeS = id => (db.servicos.find(s => s.id === id) || {}).nome || id;
  const linhas = ['data,hora,cliente,telefone,barbeiro,servico,preco,status'];
  list.forEach(a => {
    linhas.push([a.data, a.hora, `"${a.clienteNome}"`, a.clienteTelefone, `"${nomeB(a.barbeiroId)}"`, `"${nomeS(a.servicoId)}"`, a.preco, a.status].join(','));
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="agenda-gs.csv"');
  res.send('\ufeff' + linhas.join('\n'));
});

app.get('/api/relatorios/resumo', auth, (req, res) => {
  const db = loadDB();
  const { mes } = req.query;
  let list = db.agendamentos.filter(a => a.status !== 'cancelado');
  if (mes) list = list.filter(a => a.data.startsWith(mes));
  const concl = list.filter(a => a.status === 'concluido');
  const fat = concl.reduce((s,a) => s + (Number(a.preco)||0), 0);
  const porBarbeiro = {}; const porServico = {};
  concl.forEach(a => {
    const bn = (db.barbeiros.find(b=>b.id===a.barbeiroId)||{}).nome || a.barbeiroId;
    const sn = (db.servicos.find(s=>s.id===a.servicoId)||{}).nome || a.servicoId;
    porBarbeiro[bn] = porBarbeiro[bn] || { qtd:0, total:0 };
    porServico[sn] = porServico[sn] || { qtd:0, total:0 };
    porBarbeiro[bn].qtd++; porBarbeiro[bn].total += Number(a.preco)||0;
    porServico[sn].qtd++; porServico[sn].total += Number(a.preco)||0;
  });
  res.json({
    totalAgendamentos: list.length, concluidos: concl.length,
    pendentes: list.filter(a=>a.status==='pendente').length,
    confirmados: list.filter(a=>a.status==='confirmado').length,
    faturamento: fat,
    ticketMedio: concl.length ? +(fat/concl.length).toFixed(2) : 0,
    porBarbeiro, porServico
  });
});

app.get('/', (req,res) => res.sendFile(path.join(__dirname,'public','index.html')));
app.listen(PORT, () => console.log('GS Barber Shop rodando em http://localhost:' + PORT));
