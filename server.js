const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    const now = new Date().toISOString();
    const seed = {
      usuarios: [
        { id: 'u1', user: 'admin', passHash: bcrypt.hashSync('1234', 10), nome: 'Administrador', telefone: '', perfil: 'admin', ativo: true, criadoEm: now },
        { id: 'u2', user: 'suporte', passHash: bcrypt.hashSync('suporte123', 10), nome: 'Suporte Geral', telefone: '', perfil: 'suporte', ativo: true, criadoEm: now }
      ],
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
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  migrate(db);
  return db;
}
function saveDB(db) { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }
function uid(p) { return p + Date.now().toString(36) + Math.floor(Math.random() * 1000); }

// Migra base antiga: cria hash, garante perfil/ativo e conta suporte
function migrate(db) {
  let changed = false;
  db.usuarios = db.usuarios || [];
  db.usuarios.forEach(u => {
    if (u.pass && !u.passHash) { u.passHash = bcrypt.hashSync(String(u.pass), 10); delete u.pass; changed = true; }
    if (!u.perfil) { u.perfil = u.user === 'admin' ? 'admin' : (u.user === 'suporte' ? 'suporte' : 'cliente'); changed = true; }
    if (u.ativo === undefined) { u.ativo = true; changed = true; }
  });
  if (!db.usuarios.some(u => (u.user || '').toLowerCase() === 'suporte')) {
    db.usuarios.push({ id: uid('u'), user: 'suporte', passHash: bcrypt.hashSync('suporte123', 10), nome: 'Suporte Geral', telefone: '', perfil: 'suporte', ativo: true, criadoEm: new Date().toISOString() });
    changed = true;
  }
  if (changed) saveDB(db);
}

function publicUser(u) {
  if (!u) return null;
  const { pass, passHash, ...rest } = u;
  return rest;
}
function findByLogin(db, login) {
  return db.usuarios.find(u => (u.user || '').toLowerCase() === String(login || '').toLowerCase());
}
function telDigitos(t) {
  const d = String(t || '').replace(/\D/g, '');
  return (d.length === 10 || d.length === 11) ? d : null;
}
function isStaff(u) { return u && (u.perfil === 'admin' || u.perfil === 'suporte'); }

const TOKENS = new Map(); // token -> {id,user,nome,perfil}
function issueToken(u) {
  const token = 'tok_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  TOKENS.set(token, { id: u.id, user: u.user, nome: u.nome, perfil: u.perfil });
  return token;
}
function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.replace('Bearer ', '') || req.query.t || '';
  if (token && TOKENS.has(token)) { req.user = TOKENS.get(token); return next(); }
  return res.status(401).json({ error: 'Nao autorizado. Faca login.' });
}
function staffOnly(req, res, next) {
  if (isStaff(req.user)) return next();
  return res.status(403).json({ error: 'Acesso restrito a equipe (admin/suporte).' });
}
function suporteOnly(req, res, next) {
  if (req.user && req.user.perfil === 'suporte') return next();
  return res.status(403).json({ error: 'Acesso restrito ao suporte geral.' });
}
function checkSenha(pass) {
  if (!pass || String(pass).length < 4) return 'Senha deve ter ao menos 4 caracteres.';
  return null;
}

// ---------- Auth: login + cadastro de cliente ----------
app.post('/api/login', (req, res) => {
  const { user, pass } = req.body || {};
  const db = loadDB();
  const u = findByLogin(db, user);
  if (!u) return res.status(401).json({ error: 'Usuario ou senha invalidos.' });
  if (u.ativo === false) return res.status(403).json({ error: 'Conta desativada. Fale com o suporte.' });
  let ok = false;
  if (u.passHash) ok = bcrypt.compareSync(String(pass || ''), u.passHash);
  else if (u.pass) { // legado: confere e migra para hash
    ok = String(pass) === String(u.pass);
    if (ok) { u.passHash = bcrypt.hashSync(String(pass), 10); delete u.pass; saveDB(db); }
  }
  if (!ok) return res.status(401).json({ error: 'Usuario ou senha invalidos.' });
  const token = issueToken(u);
  res.json({ token, usuario: { ...publicUser(u), perfil: u.perfil } });
});

app.post('/api/clientes/cadastro', (req, res) => {
  const db = loadDB();
  const { nome, user, pass, telefone } = req.body || {};
  if (!nome || String(nome).trim().length < 2) return res.status(400).json({ error: 'Informe seu nome.' });
  if (!user || !/^[a-zA-Z0-9._-]{3,20}$/.test(String(user))) return res.status(400).json({ error: 'Usuario invalido: 3-20 caracteres (letras, numeros, ponto, _ ou -).' });
  const errPass = checkSenha(pass);
  if (errPass) return res.status(400).json({ error: errPass });
  const tel = telDigitos(telefone);
  if (!tel) return res.status(400).json({ error: 'Telefone invalido. Use DDD + numero (10 ou 11 digitos).' });
  if (findByLogin(db, user)) return res.status(409).json({ error: 'Esse usuario ja esta em uso. Escolha outro.' });
  const novo = {
    id: uid('u'), user: String(user).trim(),
    passHash: bcrypt.hashSync(String(pass), 10),
    nome: String(nome).trim(), telefone: tel,
    perfil: 'cliente', ativo: true, criadoEm: new Date().toISOString()
  };
  db.usuarios.push(novo); saveDB(db);
  const token = issueToken(novo);
  res.status(201).json({ token, usuario: publicUser(novo) });
});

app.get('/api/me', auth, (req, res) => {
  const db = loadDB();
  const u = db.usuarios.find(x => x.id === req.user.id);
  if (!u) return res.status(404).json({ error: 'Conta nao encontrada.' });
  if (u.ativo === false) return res.status(403).json({ error: 'Conta desativada.' });
  res.json(publicUser(u));
});

app.put('/api/me', auth, (req, res) => {
  const db = loadDB();
  const i = db.usuarios.findIndex(x => x.id === req.user.id);
  if (i < 0) return res.status(404).json({ error: 'Conta nao encontrada.' });
  const { nome, telefone, pass } = req.body || {};
  if (nome !== undefined) {
    if (String(nome).trim().length < 2) return res.status(400).json({ error: 'Nome invalido.' });
    db.usuarios[i].nome = String(nome).trim();
  }
  if (telefone !== undefined) {
    const tel = telDigitos(telefone);
    if (!tel) return res.status(400).json({ error: 'Telefone invalido.' });
    db.usuarios[i].telefone = tel;
  }
  if (pass !== undefined && pass !== '') {
    const e = checkSenha(pass);
    if (e) return res.status(400).json({ error: e });
    db.usuarios[i].passHash = bcrypt.hashSync(String(pass), 10);
  }
  saveDB(db);
  const u = db.usuarios[i];
  TOKENS.set(req.headers.authorization.replace('Bearer ', ''), { id: u.id, user: u.user, nome: u.nome, perfil: u.perfil });
  res.json(publicUser(u));
});

// ---------- Usuarios (suporte geral: acesso total) ----------
app.get('/api/usuarios', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const out = db.usuarios.map(u => {
    const ags = db.agendamentos.filter(a => a.clienteUserId === u.id);
    return { ...publicUser(u), totalAgendamentos: ags.length };
  });
  res.json(out);
});

app.post('/api/usuarios', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const { nome, user, pass, telefone, perfil } = req.body || {};
  if (!nome || String(nome).trim().length < 2) return res.status(400).json({ error: 'Nome obrigatorio.' });
  if (!user || !/^[a-zA-Z0-9._-]{3,20}$/.test(String(user))) return res.status(400).json({ error: 'Usuario invalido (3-20 caracteres).' });
  const e = checkSenha(pass);
  if (e) return res.status(400).json({ error: e });
  if (findByLogin(db, user)) return res.status(409).json({ error: 'Usuario ja em uso.' });
  const perf = ['cliente', 'admin', 'suporte'].includes(perfil) ? perfil : 'cliente';
  const novo = {
    id: uid('u'), user: String(user).trim(),
    passHash: bcrypt.hashSync(String(pass), 10),
    nome: String(nome).trim(), telefone: telefone ? (telDigitos(telefone) || '') : '',
    perfil: perf, ativo: true, criadoEm: new Date().toISOString()
  };
  db.usuarios.push(novo); saveDB(db);
  res.status(201).json(publicUser(novo));
});

app.put('/api/usuarios/:id', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const i = db.usuarios.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado.' });
  const alvo = db.usuarios[i];
  const { nome, user, telefone, perfil, ativo, pass } = req.body || {};
  if (user && user.toLowerCase() !== alvo.user.toLowerCase() && findByLogin(db, user))
    return res.status(409).json({ error: 'Usuario ja em uso.' });
  if (nome !== undefined) {
    if (String(nome).trim().length < 2) return res.status(400).json({ error: 'Nome invalido.' });
    alvo.nome = String(nome).trim();
  }
  if (user !== undefined) {
    if (!/^[a-zA-Z0-9._-]{3,20}$/.test(String(user))) return res.status(400).json({ error: 'Usuario invalido.' });
    alvo.user = String(user).trim();
  }
  if (telefone !== undefined) {
    if (telefone === '') alvo.telefone = '';
    else { const t = telDigitos(telefone); if (!t) return res.status(400).json({ error: 'Telefone invalido.' }); alvo.telefone = t; }
  }
  if (perfil !== undefined) {
    if (!['cliente', 'admin', 'suporte'].includes(perfil)) return res.status(400).json({ error: 'Perfil invalido.' });
    alvo.perfil = perfil;
  }
  if (ativo !== undefined) {
    if (alvo.id === req.user.id && ativo === false) return res.status(400).json({ error: 'Voce nao pode desativar a propria conta de suporte.' });
    alvo.ativo = !!ativo;
  }
  if (pass !== undefined && pass !== '') {
    const e = checkSenha(pass);
    if (e) return res.status(400).json({ error: e });
    alvo.passHash = bcrypt.hashSync(String(pass), 10);
  }
  saveDB(db);
  res.json(publicUser(alvo));
});

app.delete('/api/usuarios/:id', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const alvo = db.usuarios.find(x => x.id === req.params.id);
  if (!alvo) return res.status(404).json({ error: 'Nao encontrado.' });
  if (alvo.id === req.user.id) return res.status(400).json({ error: 'Voce nao pode excluir a propria conta de suporte.' });
  const outrosSuporte = db.usuarios.filter(x => x.perfil === 'suporte' && x.id !== alvo.id && x.ativo !== false);
  if (alvo.perfil === 'suporte' && outrosSuporte.length === 0)
    return res.status(400).json({ error: 'Nao e possivel excluir o ultimo suporte ativo.' });
  db.usuarios = db.usuarios.filter(x => x.id !== alvo.id);
  saveDB(db);
  for (const [tok, sess] of TOKENS) if (sess.id === alvo.id) TOKENS.delete(tok);
  res.json({ ok: true });
});

app.get('/api/config', (req, res) => {
  res.json({ nome: 'GS Barber Shop', abertura: '09:00', fechamento: '19:00', intervaloMin: 30 });
});

// ---------- Barbeiros / Servicos (equipe) ----------
app.get('/api/barbeiros', (req, res) => res.json(loadDB().barbeiros));
app.post('/api/barbeiros', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const b = { id: uid('b'), ativo: true, ...req.body };
  if (!b.nome) return res.status(400).json({ error: 'Nome obrigatorio' });
  db.barbeiros.push(b); saveDB(db);
  res.status(201).json(b);
});
app.put('/api/barbeiros/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const i = db.barbeiros.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  db.barbeiros[i] = { ...db.barbeiros[i], ...req.body };
  saveDB(db); res.json(db.barbeiros[i]);
});
app.delete('/api/barbeiros/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  db.barbeiros = db.barbeiros.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

app.get('/api/servicos', (req, res) => res.json(loadDB().servicos));
app.post('/api/servicos', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const s = { id: uid('s'), ativo: true, ...req.body };
  if (!s.nome) return res.status(400).json({ error: 'Nome obrigatorio' });
  s.preco = Number(s.preco) || 0; s.duracaoMin = Number(s.duracaoMin) || 30;
  db.servicos.push(s); saveDB(db);
  res.status(201).json(s);
});
app.put('/api/servicos/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const i = db.servicos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  db.servicos[i] = { ...db.servicos[i], ...req.body };
  saveDB(db); res.json(db.servicos[i]);
});
app.delete('/api/servicos/:id', auth, staffOnly, (req, res) => {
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
// Dono do agendamento: staff ve tudo; cliente ve so o proprio (por id ou telefone legado)
function donoDo(db, ag, user) {
  if (isStaff(user)) return true;
  if (ag.clienteUserId && ag.clienteUserId === user.id) return true;
  const conta = db.usuarios.find(u => u.id === user.id);
  if (!ag.clienteUserId && conta && conta.telefone && ag.clienteTelefone === conta.telefone) return true;
  return false;
}

app.get('/api/agendamentos', auth, (req, res) => {
  const db = loadDB();
  let list = db.agendamentos.filter(a => donoDo(db, a, req.user));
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

app.post('/api/agendamentos', auth, (req, res) => {
  const db = loadDB();
  const conta = db.usuarios.find(u => u.id === req.user.id);
  const { clienteNome, clienteTelefone, data, hora, barbeiroId, servicoId, observacao } = req.body || {};
  const nome = (clienteNome || (conta && conta.nome) || '').trim();
  const tel = telDigitos(clienteTelefone || (conta && conta.telefone) || '');
  if (!nome || !data || !hora || !barbeiroId || !servicoId)
    return res.status(400).json({ error: 'Preencha nome, data, hora, barbeiro e servico.' });
  if (!tel) return res.status(400).json({ error: 'Telefone invalido. Use DDD + numero (10 ou 11 digitos).' });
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
    id: uid('a'), clienteUserId: req.user.perfil === 'cliente' ? req.user.id : (req.body.clienteUserId || null),
    clienteNome: nome, clienteTelefone: tel,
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
  if (!donoDo(db, db.agendamentos[i], req.user))
    return res.status(403).json({ error: 'Voce so pode alterar seus proprios agendamentos.' });
  const body = { ...req.body };
  if (!isStaff(req.user)) {
    if (db.agendamentos[i].status !== 'pendente')
      return res.status(400).json({ error: 'So e possivel remarcar agendamento pendente.' });
    delete body.status; delete body.preco; delete body.clienteUserId; delete body.id;
  }
  const next = { ...db.agendamentos[i], ...body };
  const conflito = db.agendamentos.find(a => {
    if (a.id === next.id || a.data !== next.data || a.barbeiroId !== next.barbeiroId || a.status === 'cancelado') return false;
    return overlap(toMin(next.hora), duracaoDe(db, next), toMin(a.hora), duracaoDe(db, a));
  });
  if (conflito) return res.status(409).json({ error: 'Novo horario em conflito.' });
  db.agendamentos[i] = next; saveDB(db);
  res.json(next);
});

app.patch('/api/agendamentos/:id/status', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const i = db.agendamentos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  const { status } = req.body || {};
  if (!['pendente','confirmado','concluido','cancelado'].includes(status))
    return res.status(400).json({ error: 'Status invalido' });
  db.agendamentos[i].status = status; saveDB(db);
  res.json(db.agendamentos[i]);
});

app.post('/api/agendamentos/:id/cancelar', auth, (req, res) => {
  const db = loadDB();
  const i = db.agendamentos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  if (!donoDo(db, db.agendamentos[i], req.user))
    return res.status(403).json({ error: 'Voce so pode cancelar seus proprios agendamentos.' });
  if (db.agendamentos[i].status === 'concluido')
    return res.status(400).json({ error: 'Agendamento ja concluido.' });
  if (db.agendamentos[i].status === 'cancelado')
    return res.status(400).json({ error: 'Agendamento ja cancelado.' });
  db.agendamentos[i].status = 'cancelado'; saveDB(db);
  res.json(db.agendamentos[i]);
});

app.delete('/api/agendamentos/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  db.agendamentos = db.agendamentos.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

app.get('/api/agendamentos/export', auth, staffOnly, (req, res) => {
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

app.get('/api/relatorios/resumo', auth, staffOnly, (req, res) => {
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
