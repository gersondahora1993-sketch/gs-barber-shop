# GS Barber Shop - Sistema de Agendamento - PRONTO

Sistema web completo para barbearia com contas de cliente, login e suporte geral com acesso total.

## Entrega
Pasta: `D:\barbearia-gs`
- `server.js` - backend Express + banco `db.json` (bcryptjs p/ senhas)
- `public/index.html` + `app.js` - area do cliente (cadastro, login, perfil, agendamento)
- `public/admin.html` + `admin.js` - equipe + suporte (agenda, relatorios, usuarios)
- `public/style.css` - tema preto/ouro
- `iniciar.bat` - duplo clique para rodar

## Como rodar
Opcao 1 (facil): duplo clique em `D:\barbearia-gs\iniciar.bat`
Opcao 2 (terminal):
```powershell
cd D:\barbearia-gs
npm install --cache D:\npm-cache
node server.js
```
Acesse: http://localhost:3000
- Cliente: `/` - criar conta, entrar, agendar, ver so os proprios horarios
- Equipe: `/admin.html`
  - admin / 1234 (gerencia agenda, barbeiros, servicos, relatorios)
  - suporte / suporte123 (tudo do admin + criar/editar/desativar/excluir usuarios)

Nota: projeto fica no D: porque o disco C: esta cheio.

## Contas e privacidade
- Cliente: cadastro com nome, usuario, senha (hash bcrypt) e WhatsApp. Login proprio.
- Isolamento: cliente so lista/altera/cancela os proprios agendamentos (por `clienteUserId`, com fallback p/ telefone legado).
- Suporte geral: lista todos os usuarios (+nº agendamentos), cria, edita (nome/login/telefone/perfil/ativo/senha), desativa (bloqueia login) e exclui (remove login, mantem historico). Protecoes: nao exclui a si mesmo nem o ultimo suporte ativo.
- Admin (barbearia): agenda completa, status, relatorios, CSV, CRUD barbeiros/servicos.

## Funcionalidades
- Agendamento por barbeiro/data/hora (09:00-19:00, bloqueio por duracao do servico)
- WhatsApp automatico na criacao e na lista da equipe
- Cliente edita perfil (nome/telefone/senha) e remarca pendente
- Filtros data/barbeiro/status, KPIs, relatorio mensal, exportar CSV
- Validacoes: telefone 10-11 digitos, sem data passada, anti-conflito por overlap
- Auth por token; rotas de equipe exigem admin/suporte; usuarios exigem suporte

## API
- POST /api/login, POST /api/clientes/cadastro
- GET /api/me, PUT /api/me
- GET/POST /api/usuarios, PUT/DELETE /api/usuarios/:id (suporte)
- GET/POST/PUT/DELETE /api/barbeiros, /api/servicos (equipe)
- GET /api/agendamentos (isolado p/ cliente), POST (auth), PUT /:id (dono ou equipe), POST /:id/cancelar (dono), PATCH /:id/status (equipe), DELETE /:id (equipe)
- GET /api/horarios-disponiveis?data=&barbeiroId=&servicoId=
- GET /api/relatorios/resumo?mes=YYYY-MM (equipe), GET /api/agendamentos/export?mes= (equipe)
