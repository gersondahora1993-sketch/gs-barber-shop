const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const LOJAS_SEED_NOME = 'GS Barber Shop';

function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    const now = new Date().toISOString();
    const seed = {
      usuarios: [
        { id: 'u1', user: 'admin', passHash: bcrypt.hashSync('1234', 10), nome: 'Administrador', telefone: '', perfil: 'admin', ativo: true, lojaId: 'l1', criadoEm: now },
        { id: 'u2', user: 'suporte', passHash: bcrypt.hashSync('suporte123', 10), nome: 'Suporte Geral', telefone: '', perfil: 'suporte', ativo: true, lojaId: null, criadoEm: now }
      ],
      lojas: [
        { id: 'l1', nome: LOJAS_SEED_NOME, logo: '', abertura: '09:00', fechamento: '19:00', donoUserId: 'u1', ativo: true, criadoEm: now }
      ],
      barbeiros: [
        { id: 'b1', lojaId: 'l1', nome: 'Gabriel Souza', telefone: '11999990001', especialidade: 'Degrade / Tesoura', ativo: true },
        { id: 'b2', lojaId: 'l1', nome: 'Diego Santos', telefone: '11999990002', especialidade: 'Barba / Acabamento', ativo: true }
      ],
      servicos: [
        { id: 's1', lojaId: 'l1', nome: 'Corte Masculino', preco: 50, duracaoMin: 40, ativo: true },
        { id: 's2', lojaId: 'l1', nome: 'Barba', preco: 35, duracaoMin: 30, ativo: true },
        { id: 's3', lojaId: 'l1', nome: 'Corte + Barba', preco: 80, duracaoMin: 70, ativo: true },
        { id: 's4', lojaId: 'l1', nome: 'Sobrancelha', preco: 15, duracaoMin: 15, ativo: true },
        { id: 's5', lojaId: 'l1', nome: 'Pezinho / Acabamento', preco: 20, duracaoMin: 15, ativo: true }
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

// Migra base antiga (1 barbearia global) para multi-tenant: cada conta tem sua loja e seus dados
function migrate(db) {
  let changed = false;
  db.usuarios = db.usuarios || [];
  db.lojas = db.lojas || [];
  db.barbeiros = db.barbeiros || [];
  db.servicos = db.servicos || [];
  db.agendamentos = db.agendamentos || [];

  db.usuarios.forEach(u => {
    if (u.pass && !u.passHash) { u.passHash = bcrypt.hashSync(String(u.pass), 10); delete u.pass; changed = true; }
    if (!u.perfil) { u.perfil = u.user === 'admin' ? 'admin' : (u.user === 'suporte' ? 'suporte' : 'cliente'); changed = true; }
    if (u.ativo === undefined) { u.ativo = true; changed = true; }
    if (u.lojaId === undefined) { u.lojaId = null; changed = true; }
  });
  if (!db.usuarios.some(u => (u.user || '').toLowerCase() === 'suporte')) {
    db.usuarios.push({ id: uid('u'), user: 'suporte', passHash: bcrypt.hashSync('suporte123', 10), nome: 'Suporte Geral', telefone: '', perfil: 'suporte', ativo: true, lojaId: null, criadoEm: new Date().toISOString() });
    changed = true;
  }
  // garante ao menos 1 loja (a original)
  if (db.lojas.length === 0) {
    const dono = db.usuarios.find(u => u.perfil === 'admin') || null;
    db.lojas.push({ id: 'l1', nome: LOJAS_SEED_NOME, logo: '', abertura: '09:00', fechamento: '19:00', donoUserId: dono ? dono.id : null, ativo: true, criadoEm: new Date().toISOString() });
    changed = true;
  }
  const primeira = db.lojas[0].id;
  const adminSemLoja = db.usuarios.filter(u => u.perfil === 'admin' && !u.lojaId);
  // se o admin ja e dono da primeira loja, so vincula (evita duplicar)
  adminSemLoja.forEach(u => {
    const propria = db.lojas.find(l => l.donoUserId === u.id);
    if (propria) { u.lojaId = propria.id; changed = true; return; }
    const lid = uid('l');
    db.lojas.push({ id: lid, nome: 'Barbearia ' + u.nome, logo: '', abertura: '09:00', fechamento: '19:00', donoUserId: u.id, ativo: true, criadoEm: new Date().toISOString() });
    u.lojaId = lid; changed = true;
  });
  // donoUserId faltante
  db.lojas.forEach(l => {
    if (!l.donoUserId) {
      const dono = db.usuarios.find(u => u.perfil === 'admin' && u.lojaId === l.id);
      if (dono) { l.donoUserId = dono.id; changed = true; }
    }
    if (l.ativo === undefined) { l.ativo = true; changed = true; }
  });
  // backfill lojaId nos registros antigos
  const donoDaPrimeira = (db.lojas.find(l => l.id === primeira) || {}).donoUserId;
  db.barbeiros.forEach(b => { if (!b.lojaId) { b.lojaId = primeira; changed = true; } });
  db.servicos.forEach(s => { if (!s.lojaId) { s.lojaId = primeira; changed = true; } });
  db.agendamentos.forEach(a => { if (!a.lojaId) { a.lojaId = primeira; changed = true; } });
  db.usuarios.filter(u => u.perfil === 'cliente' && !u.lojaId).forEach(u => { u.lojaId = primeira; changed = true; });
  if (donoDaPrimeira) {
    const d = db.usuarios.find(u => u.id === donoDaPrimeira);
    if (d && !d.lojaId) { d.lojaId = primeira; changed = true; }
  }
  if (changed) saveDB(db);
}

function publicUser(u) {
  if (!u) return null;
  const { pass, passHash, ...rest } = u;
  return rest;
}
function publicLoja(l) {
  if (!l) return null;
  return { id: l.id, nome: l.nome, logo: l.logo || '', abertura: l.abertura, fechamento: l.fechamento };
}
function findByLogin(db, login) {
  return db.usuarios.find(u => (u.user || '').toLowerCase() === String(login || '').toLowerCase());
}
function telDigitos(t) {
  const d = String(t || '').replace(/\D/g, '');
  return (d.length === 10 || d.length === 11) ? d : null;
}
function isStaff(u) { return u && (u.perfil === 'admin' || u.perfil === 'suporte'); }
// loja do usuario logado (suporte = null = todas)
function lojaDo(db, user) {
  if (!user || user.perfil === 'suporte') return null;
  const u = db.usuarios.find(x => x.id === user.id);
  if (u && u.lojaId) return u.lojaId;
  const lj = db.lojas.find(l => l.donoUserId === user.id);
  return lj ? lj.id : null;
}
function lojaAtiva(db, id) { return db.lojas.find(l => l.id === id && l.ativo !== false) || null; }
function validHHMM(v) { return /^\d{2}:\d{2}$/.test(String(v || '')); }
function validLogo(v) {
  if (!v) return true;
  if (typeof v !== 'string' || v.length > 700000) return false;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/.test(v);
}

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

// ---------- Auth: login + cadastro de cliente (vinculado a uma barbearia) ----------
app.post('/api/login', (req, res) => {
  const { user, pass } = req.body || {};
  const db = loadDB();
  const u = findByLogin(db, user);
  if (!u) return res.status(401).json({ error: 'Usuario ou senha invalidos.' });
  if (u.ativo === false) return res.status(403).json({ error: 'Conta desativada. Fale com o suporte.' });
  let ok = false;
  if (u.passHash) ok = bcrypt.compareSync(String(pass || ''), u.passHash);
  else if (u.pass) {
    ok = String(pass) === String(u.pass);
    if (ok) { u.passHash = bcrypt.hashSync(String(pass), 10); delete u.pass; saveDB(db); }
  }
  if (!ok) return res.status(401).json({ error: 'Usuario ou senha invalidos.' });
  const token = issueToken(u);
  res.json({ token, usuario: { ...publicUser(u), perfil: u.perfil } });
});

app.post('/api/clientes/cadastro', (req, res) => {
  const db = loadDB();
  const { nome, user, pass, telefone, lojaId } = req.body || {};
  if (!nome || String(nome).trim().length < 2) return res.status(400).json({ error: 'Informe seu nome.' });
  if (!user || !/^[a-zA-Z0-9._-]{3,20}$/.test(String(user))) return res.status(400).json({ error: 'Usuario invalido: 3-20 caracteres (letras, numeros, ponto, _ ou -).' });
  const errPass = checkSenha(pass);
  if (errPass) return res.status(400).json({ error: errPass });
  const tel = telDigitos(telefone);
  if (!tel) return res.status(400).json({ error: 'Telefone invalido. Use DDD + numero (10 ou 11 digitos).' });
  if (findByLogin(db, user)) return res.status(409).json({ error: 'Esse usuario ja esta em uso. Escolha outro.' });
  const loja = lojaAtiva(db, lojaId);
  if (!loja) return res.status(400).json({ error: 'Escolha a barbearia.' });
  const novo = {
    id: uid('u'), user: String(user).trim(),
    passHash: bcrypt.hashSync(String(pass), 10),
    nome: String(nome).trim(), telefone: tel,
    perfil: 'cliente', ativo: true, lojaId: loja.id, criadoEm: new Date().toISOString()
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
  const out = publicUser(u);
  if (u.lojaId) { const l = db.lojas.find(x => x.id === u.lojaId); if (l) out.loja = publicLoja(l); }
  res.json(out);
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
  const tok = (req.headers.authorization || '').replace('Bearer ', '');
  if (tok) TOKENS.set(tok, { id: u.id, user: u.user, nome: u.nome, perfil: u.perfil });
  res.json(publicUser(u));
});

// ---------- Lojas ----------
// lista publica (nomes + logos) para o cadastro / vitrine
app.get('/api/lojas/publicas', (req, res) => {
  const db = loadDB();
  res.json(db.lojas.filter(l => l.ativo !== false).map(publicLoja));
});
// marca publica de uma barbearia (nome, logo, horarios)
app.get('/api/loja/publica', (req, res) => {
  const db = loadDB();
  const l = lojaAtiva(db, req.query.lojaId);
  if (!l) return res.status(404).json({ error: 'Barbearia nao encontrada.' });
  res.json(publicLoja(l));
});
// suporte: todas as lojas com contadores
app.get('/api/lojas', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  res.json(db.lojas.map(l => ({
    ...l, logo: l.logo ? '[imagem]' : '',
    totalClientes: db.usuarios.filter(u => u.lojaId === l.id && u.perfil === 'cliente').length,
    totalAgendamentos: db.agendamentos.filter(a => a.lojaId === l.id).length
  })));
});
// loja propria (admin) ou informada (suporte)
app.get('/api/loja', auth, (req, res) => {
  const db = loadDB();
  let l = null;
  if (req.user.perfil === 'suporte') l = db.lojas.find(x => x.id === (req.query.lojaId || '')) || null;
  else { const lid = lojaDo(db, req.user); l = db.lojas.find(x => x.id === lid) || null; }
  if (!l) return res.status(404).json({ error: 'Barbearia nao encontrada.' });
  res.json({ id: l.id, nome: l.nome, logo: l.logo || '', abertura: l.abertura, fechamento: l.fechamento, ativo: l.ativo });
});
// configuracoes da barbearia: nome, logo, horarios (cada um tem a sua)
app.put('/api/loja', auth, (req, res) => {
  const db = loadDB();
  let l = null;
  if (req.user.perfil === 'suporte') {
    const id = req.body.lojaId || req.query.lojaId;
    l = db.lojas.find(x => x.id === id) || null;
  } else if (req.user.perfil === 'admin') {
    const lid = lojaDo(db, req.user);
    l = db.lojas.find(x => x.id === lid) || null;
  } else return res.status(403).json({ error: 'Acesso restrito a equipe.' });
  if (!l) return res.status(404).json({ error: 'Barbearia nao encontrada.' });
  const { nome, logo, abertura, fechamento } = req.body || {};
  if (nome !== undefined) {
    if (String(nome).trim().length < 2 || String(nome).length > 60) return res.status(400).json({ error: 'Nome da barbearia invalido (2-60 caracteres).' });
    l.nome = String(nome).trim();
  }
  if (abertura !== undefined) {
    if (!validHHMM(abertura)) return res.status(400).json({ error: 'Abertura invalida (HH:MM).' });
    l.abertura = abertura;
  }
  if (fechamento !== undefined) {
    if (!validHHMM(fechamento)) return res.status(400).json({ error: 'Fechamento invalido (HH:MM).' });
    l.fechamento = fechamento;
  }
  if (l.abertura && l.fechamento && toMin(l.abertura) >= toMin(l.fechamento))
    return res.status(400).json({ error: 'Abertura deve ser antes do fechamento.' });
  if (logo !== undefined) {
    if (logo && !validLogo(logo)) return res.status(400).json({ error: 'Logo invalida ou muito grande (max ~500KB, PNG/JPG/WebP).' });
    l.logo = logo || '';
  }
  saveDB(db);
  res.json({ id: l.id, nome: l.nome, logo: l.logo || '', abertura: l.abertura, fechamento: l.fechamento });
});
// suporte exclui barbearia + todos os dados dela (cascade)
app.delete('/api/lojas/:id', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const l = db.lojas.find(x => x.id === req.params.id);
  if (!l) return res.status(404).json({ error: 'Nao encontrada.' });
  const ids = new Set();
  db.usuarios.filter(u => u.lojaId === l.id).forEach(u => { ids.add(u.id); });
  db.usuarios = db.usuarios.filter(u => u.lojaId !== l.id);
  db.barbeiros = db.barbeiros.filter(b => b.lojaId !== l.id);
  db.servicos = db.servicos.filter(s => s.lojaId !== l.id);
  db.agendamentos = db.agendamentos.filter(a => a.lojaId !== l.id);
  db.lojas = db.lojas.filter(x => x.id !== l.id);
  for (const [tok, sess] of TOKENS) if (ids.has(sess.id)) TOKENS.delete(tok);
  saveDB(db);
  res.json({ ok: true, removidos: ids.size });
});

// ---------- Usuarios (suporte geral: acesso total) ----------
function criarLojaParaAdmin(db, user) {
  const l = { id: uid('l'), nome: 'Barbearia ' + user.nome, logo: '', abertura: '09:00', fechamento: '19:00', donoUserId: user.id, ativo: true, criadoEm: new Date().toISOString() };
  db.lojas.push(l);
  user.lojaId = l.id;
  return l;
}
app.get('/api/usuarios', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const out = db.usuarios.map(u => {
    const ags = db.agendamentos.filter(a => a.clienteUserId === u.id);
    const lj = db.lojas.find(l => l.id === u.lojaId);
    return { ...publicUser(u), lojaNome: lj ? lj.nome : (u.perfil === 'suporte' ? 'todas' : '-'), totalAgendamentos: ags.length };
  });
  res.json(out);
});

app.post('/api/usuarios', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const { nome, user, pass, telefone, perfil, lojaId } = req.body || {};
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
    perfil: perf, ativo: true, lojaId: null, criadoEm: new Date().toISOString()
  };
  if (perf === 'admin') {
    if (lojaId && lojaAtiva(db, lojaId)) novo.lojaId = lojaId;
    else { db.usuarios.push(novo); criarLojaParaAdmin(db, novo); saveDB(db); return res.status(201).json(publicUser(novo)); }
  } else if (perf === 'cliente') {
    const lj = lojaAtiva(db, lojaId) || db.lojas.find(l => l.ativo !== false);
    if (!lj) return res.status(400).json({ error: 'Nenhuma barbearia ativa.' });
    novo.lojaId = lj.id;
  }
  db.usuarios.push(novo); saveDB(db);
  res.status(201).json(publicUser(novo));
});

app.put('/api/usuarios/:id', auth, suporteOnly, (req, res) => {
  const db = loadDB();
  const i = db.usuarios.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado.' });
  const alvo = db.usuarios[i];
  const { nome, user, telefone, perfil, ativo, pass, lojaId } = req.body || {};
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
    if (perfil === 'suporte') alvo.lojaId = null;
    if (perfil === 'admin' && !alvo.lojaId) criarLojaParaAdmin(db, alvo);
    if (perfil === 'cliente' && !alvo.lojaId) {
      const lj = lojaAtiva(db, lojaId) || db.lojas.find(l => l.ativo !== false);
      if (lj) alvo.lojaId = lj.id;
    }
  }
  if (lojaId !== undefined && lojaId !== '' && alvo.perfil !== 'suporte') {
    const lj = lojaAtiva(db, lojaId);
    if (!lj) return res.status(400).json({ error: 'Barbearia invalida.' });
    alvo.lojaId = lj.id;
  }
  if (ativo !== undefined) {
    if (alvo.id === req.user.id && ativo === false) return res.status(400).json({ error: 'Voce nao pode desativar a propria conta de suporte.' });
    alvo.ativo = !!ativo;
  }
  if (pass !== undefined && pass !== '') {
    const e2 = checkSenha(pass);
    if (e2) return res.status(400).json({ error: e2 });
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
  if (db.lojas.some(l => l.donoUserId === alvo.id))
    return res.status(400).json({ error: 'Essa conta possui uma barbearia. Exclua a barbearia primeiro (secao Lojas).' });
  db.usuarios = db.usuarios.filter(x => x.id !== alvo.id);
  saveDB(db);
  for (const [tok, sess] of TOKENS) if (sess.id === alvo.id) TOKENS.delete(tok);
  res.json({ ok: true });
});

app.get('/api/config', (req, res) => {
  const db = loadDB();
  const l = req.query.lojaId ? lojaAtiva(db, req.query.lojaId) : null;
  if (l) return res.json({ nome: l.nome, logo: l.logo || '', abertura: l.abertura, fechamento: l.fechamento, intervaloMin: 30 });
  res.json({ nome: LOJAS_SEED_NOME, abertura: '09:00', fechamento: '19:00', intervaloMin: 30 });
});

// ---------- Barbeiros / Servicos (por barbearia) ----------
function lojaEscrita(db, user, body) {
  if (user.perfil === 'suporte') {
    const id = (body && body.lojaId) || null;
    if (id && lojaAtiva(db, id)) return id;
    const primeira = db.lojas.find(l => l.ativo !== false);
    return primeira ? primeira.id : null;
  }
  return lojaDo(db, user);
}
app.get('/api/barbeiros', (req, res) => {
  const db = loadDB();
  const h = req.headers.authorization || '';
  const tok = h.replace('Bearer ', '');
  const sess = tok && TOKENS.get(tok);
  if (sess && sess.perfil === 'suporte') {
    const q = req.query.lojaId;
    return res.json(q ? db.barbeiros.filter(b => b.lojaId === q) : db.barbeiros);
  }
  const lid = sess ? lojaDo(db, sess) : (req.query.lojaId || null);
  if (!lid || !lojaAtiva(db, lid)) return res.json([]);
  res.json(db.barbeiros.filter(b => b.lojaId === lid));
});
app.post('/api/barbeiros', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const lid = lojaEscrita(db, req.user, req.body);
  if (!lid) return res.status(400).json({ error: 'Barbearia invalida.' });
  const b = { id: uid('b'), ativo: true, ...req.body, lojaId: lid };
  if (!b.nome) return res.status(400).json({ error: 'Nome obrigatorio' });
  db.barbeiros.push(b); saveDB(db);
  res.status(201).json(b);
});
app.put('/api/barbeiros/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const i = db.barbeiros.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  if (req.user.perfil === 'admin' && db.barbeiros[i].lojaId !== lojaDo(db, req.user))
    return res.status(403).json({ error: 'Registro de outra barbearia.' });
  const body = { ...req.body }; delete body.lojaId; delete body.id;
  db.barbeiros[i] = { ...db.barbeiros[i], ...body };
  saveDB(db); res.json(db.barbeiros[i]);
});
app.delete('/api/barbeiros/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const b = db.barbeiros.find(x => x.id === req.params.id);
  if (!b) return res.status(404).json({ error: 'Nao encontrado' });
  if (req.user.perfil === 'admin' && b.lojaId !== lojaDo(db, req.user))
    return res.status(403).json({ error: 'Registro de outra barbearia.' });
  db.barbeiros = db.barbeiros.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

app.get('/api/servicos', (req, res) => {
  const db = loadDB();
  const h = req.headers.authorization || '';
  const tok = h.replace('Bearer ', '');
  const sess = tok && TOKENS.get(tok);
  if (sess && sess.perfil === 'suporte') {
    const q = req.query.lojaId;
    return res.json(q ? db.servicos.filter(s => s.lojaId === q) : db.servicos);
  }
  const lid = sess ? lojaDo(db, sess) : (req.query.lojaId || null);
  if (!lid || !lojaAtiva(db, lid)) return res.json([]);
  res.json(db.servicos.filter(s => s.lojaId === lid));
});
app.post('/api/servicos', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const lid = lojaEscrita(db, req.user, req.body);
  if (!lid) return res.status(400).json({ error: 'Barbearia invalida.' });
  const s = { id: uid('s'), ativo: true, ...req.body, lojaId: lid };
  if (!s.nome) return res.status(400).json({ error: 'Nome obrigatorio' });
  s.preco = Number(s.preco) || 0; s.duracaoMin = Number(s.duracaoMin) || 30;
  db.servicos.push(s); saveDB(db);
  res.status(201).json(s);
});
app.put('/api/servicos/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const i = db.servicos.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Nao encontrado' });
  if (req.user.perfil === 'admin' && db.servicos[i].lojaId !== lojaDo(db, req.user))
    return res.status(403).json({ error: 'Registro de outra barbearia.' });
  const body = { ...req.body }; delete body.lojaId; delete body.id;
  db.servicos[i] = { ...db.servicos[i], ...body };
  saveDB(db); res.json(db.servicos[i]);
});
app.delete('/api/servicos/:id', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const s = db.servicos.find(x => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'Nao encontrado' });
  if (req.user.perfil === 'admin' && s.lojaId !== lojaDo(db, req.user))
    return res.status(403).json({ error: 'Registro de outra barbearia.' });
  db.servicos = db.servicos.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

function toMin(hhmm) { const p = String(hhmm).split(':').map(Number); return p[0] * 60 + p[1]; }
function toHHMM(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function hojeISO() { const d = new Date(); return d.toISOString().slice(0, 10); }
function overlap(aIni, aDur, bIni, bDur) { return aIni < bIni + bDur && bIni < aIni + aDur; }
function duracaoDe(db, ag) {
  const s = db.servicos.find(x => x.id === ag.servicoId);
  if (ag.duracaoMin) return Number(ag.duracaoMin);
  return s ? Number(s.duracaoMin) || 30 : 30;
}
function donoDo(db, ag, user) {
  if (!user) return false;
  if (user.perfil === 'suporte') return true;
  if (user.perfil === 'admin') return ag.lojaId === lojaDo(db, user);
  if (ag.clienteUserId && ag.clienteUserId === user.id) return true;
  const conta = db.usuarios.find(u => u.id === user.id);
  if (!ag.clienteUserId && conta && conta.telefone && ag.clienteTelefone === conta.telefone && ag.lojaId === conta.lojaId) return true;
  return false;
}

app.get('/api/agendamentos', auth, (req, res) => {
  const db = loadDB();
  let list;
  if (req.user.perfil === 'suporte') {
    list = req.query.lojaId ? db.agendamentos.filter(a => a.lojaId === req.query.lojaId) : [...db.agendamentos];
  } else if (req.user.perfil === 'admin') {
    const lid = lojaDo(db, req.user);
    list = db.agendamentos.filter(a => a.lojaId === lid);
  } else {
    list = db.agendamentos.filter(a => donoDo(db, a, req.user));
  }
  const { data, barbeiroId, status } = req.query;
  if (data) list = list.filter(a => a.data === data);
  if (barbeiroId) list = list.filter(a => a.barbeiroId === barbeiroId);
  if (status) list = list.filter(a => a.status === status);
  list = [...list].sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const out = list.map(a => ({
    ...a,
    barbeiroNome: (db.barbeiros.find(b => b.id === a.barbeiroId) || {}).nome || '-',
    servicoNome: (db.servicos.find(s => s.id === a.servicoId) || {}).nome || '-',
    servicoPreco: (db.servicos.find(s => s.id === a.servicoId) || {}).preco || a.preco || 0,
    lojaNome: (db.lojas.find(l => l.id === a.lojaId) || {}).nome || '-'
  }));
  res.json(out);
});

app.get('/api/horarios-disponiveis', (req, res) => {
  const { data, barbeiroId, servicoId, lojaId } = req.query;
  if (!data || !barbeiroId) return res.status(400).json({ error: 'Informe data e barbeiroId' });
  const db = loadDB();
  const barb = db.barbeiros.find(b => b.id === barbeiroId);
  if (!barb) return res.status(400).json({ error: 'Barbeiro invalido.' });
  const loja = lojaAtiva(db, barb.lojaId);
  if (!loja) return res.status(400).json({ error: 'Barbearia invalida.' });
  if (lojaId && lojaId !== loja.id) return res.status(403).json({ error: 'Registro de outra barbearia.' });
  const durNovo = servicoId ? duracaoDe(db, { servicoId }) : 30;
  const doDia = db.agendamentos.filter(a => a.data === data && a.barbeiroId === barbeiroId && a.lojaId === loja.id && a.status !== 'cancelado');
  const slots = [];
  const ab = toMin(loja.abertura || '09:00'), fe = toMin(loja.fechamento || '19:00');
  for (let m = ab; m + durNovo <= fe; m += 30) {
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
  let lid = null;
  if (req.user.perfil === 'suporte') {
    const bb = db.barbeiros.find(b => b.id === barbeiroId);
    lid = (req.body && req.body.lojaId) || (bb ? bb.lojaId : null);
  } else lid = lojaDo(db, req.user);
  if (!lid || !lojaAtiva(db, lid)) return res.status(400).json({ error: 'Barbearia invalida.' });
  const nome = (clienteNome || (conta && conta.nome) || '').trim();
  const tel = telDigitos(clienteTelefone || (conta && conta.telefone) || '');
  if (!nome || !data || !hora || !barbeiroId || !servicoId)
    return res.status(400).json({ error: 'Preencha nome, data, hora, barbeiro e servico.' });
  if (!tel) return res.status(400).json({ error: 'Telefone invalido. Use DDD + numero (10 ou 11 digitos).' });
  if (data < hojeISO())
    return res.status(400).json({ error: 'Nao e possivel agendar em data passada.' });
  const barb = db.barbeiros.find(b => b.id === barbeiroId);
  const serv = db.servicos.find(s => s.id === servicoId);
  if (!barb || barb.lojaId !== lid) return res.status(400).json({ error: 'Barbeiro invalido para esta barbearia.' });
  if (!serv || serv.lojaId !== lid) return res.status(400).json({ error: 'Servico invalido para esta barbearia.' });
  const durNovo = duracaoDe(db, { servicoId });
  const conflito = db.agendamentos.find(a => {
    if (a.lojaId !== lid || a.data !== data || a.barbeiroId !== barbeiroId || a.status === 'cancelado') return false;
    return overlap(toMin(hora), durNovo, toMin(a.hora), duracaoDe(db, a));
  });
  if (conflito) return res.status(409).json({ error: 'Horario em conflito com outro agendamento (considere a duracao do servico).' });
  const ag = {
    id: uid('a'), lojaId: lid,
    clienteUserId: req.user.perfil === 'cliente' ? req.user.id : (req.body.clienteUserId || null),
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
  delete body.lojaId; delete body.id;
  if (req.user.perfil === 'cliente') {
    if (db.agendamentos[i].status !== 'pendente')
      return res.status(400).json({ error: 'So e possivel remarcar agendamento pendente.' });
    delete body.status; delete body.preco; delete body.clienteUserId;
  }
  if (body.barbeiroId || body.servicoId) {
    const nb = db.barbeiros.find(b => b.id === (body.barbeiroId || db.agendamentos[i].barbeiroId));
    const ns = db.servicos.find(s => s.id === (body.servicoId || db.agendamentos[i].servicoId));
    if (!nb || nb.lojaId !== db.agendamentos[i].lojaId || !ns || ns.lojaId !== db.agendamentos[i].lojaId)
      return res.status(400).json({ error: 'Barbeiro/servico de outra barbearia.' });
  }
  const next = { ...db.agendamentos[i], ...body };
  const conflito = db.agendamentos.find(a => {
    if (a.id === next.id || a.lojaId !== next.lojaId || a.data !== next.data || a.barbeiroId !== next.barbeiroId || a.status === 'cancelado') return false;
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
  if (req.user.perfil === 'admin' && db.agendamentos[i].lojaId !== lojaDo(db, req.user))
    return res.status(403).json({ error: 'Registro de outra barbearia.' });
  const { status } = req.body || {};
  if (!['pendente', 'confirmado', 'concluido', 'cancelado'].includes(status))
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
  const a = db.agendamentos.find(x => x.id === req.params.id);
  if (!a) return res.status(404).json({ error: 'Nao encontrado' });
  if (req.user.perfil === 'admin' && a.lojaId !== lojaDo(db, req.user))
    return res.status(403).json({ error: 'Registro de outra barbearia.' });
  db.agendamentos = db.agendamentos.filter(x => x.id !== req.params.id);
  saveDB(db); res.json({ ok: true });
});

app.get('/api/agendamentos/export', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const { mes, lojaId } = req.query;
  let list = [...db.agendamentos].sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  if (req.user.perfil === 'admin') list = list.filter(a => a.lojaId === lojaDo(db, req.user));
  else if (lojaId) list = list.filter(a => a.lojaId === lojaId);
  if (mes) list = list.filter(a => a.data.startsWith(mes));
  const nomeB = id => (db.barbeiros.find(b => b.id === id) || {}).nome || id;
  const nomeS = id => (db.servicos.find(s => s.id === id) || {}).nome || id;
  const nomeL = id => (db.lojas.find(l => l.id === id) || {}).nome || id;
  const linhas = ['data,hora,cliente,telefone,barbearia,barbeiro,servico,preco,status'];
  list.forEach(a => {
    linhas.push([a.data, a.hora, `"${a.clienteNome}"`, a.clienteTelefone, `"${nomeL(a.lojaId)}"`, `"${nomeB(a.barbeiroId)}"`, `"${nomeS(a.servicoId)}"`, a.preco, a.status].join(','));
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="agenda-gs.csv"');
  res.send('\ufeff' + linhas.join('\n'));
});

app.get('/api/relatorios/resumo', auth, staffOnly, (req, res) => {
  const db = loadDB();
  const { mes, lojaId } = req.query;
  let list = db.agendamentos.filter(a => a.status !== 'cancelado');
  if (req.user.perfil === 'admin') list = list.filter(a => a.lojaId === lojaDo(db, req.user));
  else if (lojaId) list = list.filter(a => a.lojaId === lojaId);
  if (mes) list = list.filter(a => a.data.startsWith(mes));
  const concl = list.filter(a => a.status === 'concluido');
  const fat = concl.reduce((s, a) => s + (Number(a.preco) || 0), 0);
  const porBarbeiro = {}; const porServico = {};
  concl.forEach(a => {
    const bn = (db.barbeiros.find(b => b.id === a.barbeiroId) || {}).nome || a.barbeiroId;
    const sn = (db.servicos.find(s => s.id === a.servicoId) || {}).nome || a.servicoId;
    porBarbeiro[bn] = porBarbeiro[bn] || { qtd: 0, total: 0 };
    porServico[sn] = porServico[sn] || { qtd: 0, total: 0 };
    porBarbeiro[bn].qtd++; porBarbeiro[bn].total += Number(a.preco) || 0;
    porServico[sn].qtd++; porServico[sn].total += Number(a.preco) || 0;
  });
  res.json({
    totalAgendamentos: list.length, concluidos: concl.length,
    pendentes: list.filter(a => a.status === 'pendente').length,
    confirmados: list.filter(a => a.status === 'confirmado').length,
    faturamento: fat,
    ticketMedio: concl.length ? +(fat / concl.length).toFixed(2) : 0,
    porBarbeiro, porServico
  });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log('GS Barber Shop rodando em http://localhost:' + PORT));
