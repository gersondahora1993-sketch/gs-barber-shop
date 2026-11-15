let token = localStorage.getItem('gs_token')||'';
function H(){ return {'Content-Type':'application/json','Authorization':'Bearer '+token}; }
async function login(){
  const user=document.getElementById('user').value, pass=document.getElementById('pass').value;
  const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user,pass})});
  const j=await r.json();
  if(!r.ok){ const m=document.getElementById('loginMsg'); m.className='msg err'; m.textContent=j.error; return; }
  token=j.token; localStorage.setItem('gs_token',token); show();
}
function logout(){ localStorage.removeItem('gs_token'); token=''; location.reload(); }
function show(){
  if(!token) return;
  document.getElementById('loginCard').style.display='none';
  document.getElementById('painel').style.display='block';
  document.getElementById('filtroData').value=new Date().toISOString().slice(0,10);
  document.getElementById('mesRel').value=new Date().toISOString().slice(0,7);
  carregar(); carregarCad(); relatorio();
}
async function carregar(todos){
  const params = new URLSearchParams();
  if(!todos){
    const d=document.getElementById('filtroData').value; if(d) params.set('data',d);
    const b=document.getElementById('filtroBarb')?.value; if(b) params.set('barbeiroId',b);
    const s=document.getElementById('filtroStatus')?.value; if(s) params.set('status',s);
  }
  const qs = params.toString() ? '?'+params.toString() : '';
  const list=await fetch('/api/agendamentos'+qs).then(r=>r.json());
  document.getElementById('lista').innerHTML=list.map(a=>`<tr>
    <td>${a.data}</td><td>${a.hora}</td><td>${a.clienteNome}</td>
    <td><a target="_blank" style="color:#4ade80" href="https://wa.me/55${a.clienteTelefone}?text=${encodeURIComponent('Olá '+a.clienteNome+'! Aqui é da GS Barber Shop sobre seu horário '+a.data+' às '+a.hora+'.')}">${a.clienteTelefone}</a></td>
    <td>${a.barbeiroNome}</td><td>${a.servicoNome}</td><td>R$ ${a.preco}</td>
    <td><span class="badge ${a.status}">${a.status}</span></td>
    <td>
      <button class="ghost" onclick="setStatus('${a.id}','confirmado')">OK</button>
      <button class="ghost" onclick="setStatus('${a.id}','concluido')">Fim</button>
      <button class="danger" onclick="setStatus('${a.id}','cancelado')">X</button>
    </td></tr>`).join('')||'<tr><td colspan=9>Sem agendamentos</td></tr>';
}
async function setStatus(id,status){
  await fetch('/api/agendamentos/'+id+'/status',{method:'PATCH',headers:H(),body:JSON.stringify({status})});
  carregar(); relatorio();
}
async function carregarCad(){
  const b=await fetch('/api/barbeiros').then(r=>r.json());
  const s=await fetch('/api/servicos').then(r=>r.json());
  document.getElementById('barbList').innerHTML=b.map(x=>`<div>${x.nome} (${x.especialidade||'-'}) <button class="danger" onclick="delB('${x.id}')">excluir</button></div>`).join('');
  document.getElementById('servList').innerHTML=s.map(x=>`<div>${x.nome} - R$ ${x.preco} <button class="danger" onclick="delS('${x.id}')">excluir</button></div>`).join('');
  const fb=document.getElementById('filtroBarb');
  if(fb) fb.innerHTML='<option value="">Todos barbeiros</option>'+b.map(x=>`<option value="${x.id}">${x.nome}</option>`).join('');
}
async function addBarbeiro(){
  const nome=document.getElementById('nbNome').value.trim(), especialidade=document.getElementById('nbEsp').value.trim(), telefone=document.getElementById('nbTel').value.trim();
  if(!nome) return alert('Informe o nome');
  await fetch('/api/barbeiros',{method:'POST',headers:H(),body:JSON.stringify({nome,especialidade,telefone})}); carregarCad();
}
async function delB(id){ if(!confirm('Excluir barbeiro?')) return; await fetch('/api/barbeiros/'+id,{method:'DELETE',headers:H()}); carregarCad(); }
async function addServico(){
  const nome=document.getElementById('nsNome').value.trim(), preco=Number(document.getElementById('nsPreco').value), duracaoMin=Number(document.getElementById('nsDur').value);
  if(!nome) return alert('Informe o nome');
  await fetch('/api/servicos',{method:'POST',headers:H(),body:JSON.stringify({nome,preco,duracaoMin})}); carregarCad();
}
async function delS(id){ if(!confirm('Excluir serviço?')) return; await fetch('/api/servicos/'+id,{method:'DELETE',headers:H()}); carregarCad(); }
function exportar(){
  const mes=document.getElementById('mesRel').value;
  window.open('/api/agendamentos/export?mes='+mes+'&t='+encodeURIComponent(token),'_blank');
}
async function relatorio(){
  const mes=document.getElementById('mesRel').value;
  const r=await fetch('/api/relatorios/resumo?mes='+mes,{headers:H()}).then(x=>x.json());
  document.getElementById('kTotal').textContent=r.totalAgendamentos;
  document.getElementById('kFat').textContent='R$ '+r.faturamento;
  document.getElementById('kConc').textContent=r.concluidos;
  document.getElementById('kTicket').textContent='R$ '+r.ticketMedio;
  document.getElementById('relOut').textContent=JSON.stringify(r,null,2);
}
if(token) show();
