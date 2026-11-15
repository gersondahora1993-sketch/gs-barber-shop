# GS Barber Shop - Sistema de Agendamento - PRONTO

Sistema web completo para barbearia com agendamento online, painel admin e integracao WhatsApp.

## Entrega
Pasta: `D:\barbearia-gs`
- `server.js` - backend Express + banco `db.json`
- `public/index.html` + `app.js` - agendamento cliente
- `public/admin.html` + `admin.js` - painel admin
- `public/style.css` - tema preto/ouro
- `iniciar.bat` - duplo clique para rodar
- `README.md` - este arquivo

## Como rodar
Opcao 1 (facil): duplo clique em `D:\barbearia-gs\iniciar.bat`
Opcao 2 (terminal):
```powershell
cd D:\barbearia-gs
npm install --cache D:\npm-cache
node server.js
```
Acesse: http://localhost:3000
- Cliente: `/` ou `index.html`
- Admin: `/admin.html` (login `admin` / `1234`)

Nota: projeto fica no D: porque o disco C: esta cheio (0 bytes livres).

## Funcionalidades entregues
- Agendamento por barbeiro/data/hora (09:00-19:00, slots 30min, bloqueio por duracao)
- Barbeiros CRUD + Servicos CRUD (nome, preco, duracao)
- Status: pendente / confirmado / concluido / cancelado
- WhatsApp automatico (wa.me) na criacao e na lista admin
- Cliente: ver meus agendamentos por telefone + cancelar com validacao
- Admin: filtros data/barbeiro/status, KPIs, relatorio mensal, exportar CSV
- Validacoes: telefone 10-11 digitos, sem data passada, anti-conflito por overlap
- Auth: login token, PUT/PATCH/DELETE protegidos

## API
- POST /api/login
- GET/POST/PUT/DELETE /api/barbeiros, /api/servicos
- GET /api/agendamentos, POST, PUT /:id (auth), POST /:id/cancelar (cliente+telefone), PATCH /:id/status (auth), DELETE /:id (auth)
- GET /api/horarios-disponiveis?data=&barbeiroId=&servicoId=
- GET /api/relatorios/resumo?mes=YYYY-MM
- GET /api/agendamentos/export?mes=YYYY-MM (CSV)
