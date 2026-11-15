const API = '';
let servicos = [], barbeiros = [];
let servicoSel = null, horaSel = null;

async function load() {
  const [s, b] = await Promise.all([
    fetch('/api/servicos').then(r=>r.json()),
    fetch('/api/barbeiros').then(r=>r.json())
  ]);
  servicos = s; barbeiros = b.filter(x=>x.ativo!==false);
  const sb = document.getElementById('barbeiro');
  sb.innerHTML = barbeiros.map(x=>`<option value="${x.id}">${x.nome} - ${x.especialidade||''}</option>`).join('');
  document.getElementById('servicos').innerHTML = servicos.filter(x=>x.ativo!==false).map(x=>`
    <div class="servico" id="sv-${x.id}" onclick="selServ('${x.id}')">
    <strong>${x.nome}</strong><br>R$ ${x.preco} • ${x.duracaoMin}min
    </div>`).join('');
  const d = document.getElementById('data');
  const hoje = new Date().toISOString().slice(0,10);
  d.min = hoje;
  d.value = hoje;
  d.addEventListener('change', loadHoras);
  sb.addEventListener('change', loadHoras);
  if (servicos.length) selServ(servicos[0].id);
  loadHoras();
}
function selServ(id){ servicoSel=id; document.querySelectorAll('.servico').forEach(e=>e.classList.remove('sel')); document.getElementById('sv-'+id).classList.add('sel'); loadHoras(); }
async function loadHoras(){
  const data = document.getElementById('data').value;
  const barbeiroId = document.getElementById('barbeiro').value;
  if(!data||!barbeiroId) return;
  const r = await fetch(`/api/horarios-disponiveis?data=${data}&barbeiroId=${barbeiroId}&servicoId=${servicoSel||''}`).then(x=>x.json());
  const div = document.getElementById('horas');
  const todas = []; for(let h=9;h<19;h++){ todas.push(String(h).padStart(2,'0')+':00'); todas.push(String(h).padStart(2,'0')+':30'); }
  div.innerHTML = todas.map(h=>{
    const ok = r.disponiveis.includes(h);
    return `<div class="hora ${ok?'':'ocup'}" onclick="selHora('${h}')">${h}</div>`;
  }).join('');
  horaSel=null;
}
function selHora(h){ horaSel=h; document.querySelectorAll('.hora').forEach(e=>e.classList.remove('sel')); [...document.querySelectorAll('.hora')].find(e=>e.textContent===h)?.classList.add('sel'); }
function showMsg(t,ok){ const m=document.getElementById('msg'); m.className='msg '+(ok?'ok':'err'); m.textContent=t; }
async function agendar(){
  const nome=document.getElementById('nome').value.trim();
  const tel=document.getElementById('tel').value.trim().replace(/\D/g,'');
  const data=document.getElementById('data').value;
  const barbeiroId=document.getElementById('barbeiro').value;
  const obs=document.getElementById('obs').value;
  if(!nome||!tel||!data||!horaSel||!servicoSel||!barbeiroId) return showMsg('Preencha nome, telefone, serviço, data e horário.',false);
  if(tel.length<10||tel.length>11) return showMsg('Telefone inválido. Use DDD + número.',false);
  const res = await fetch('/api/agendamentos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clienteNome:nome,clienteTelefone:tel,data,hora:horaSel,barbeiroId,servicoId:servicoSel,observacao:obs})});
  const j = await res.json();
  if(!res.ok) return showMsg(j.error||'Erro',false);
  const serv = servicos.find(s=>s.id===servicoSel);
  const barb = barbeiros.find(b=>b.id===barbeiroId);
  showMsg(`Agendado! ${data} às ${horaSel} com ${barb?.nome} - ${serv?.nome}`,true);
  const txt = encodeURIComponent(`Olá ${nome}! Seu horário na GS Barber Shop está marcado: ${serv?.nome} com ${barb?.nome} dia ${data} às ${horaSel}.`);
  const link = `https://wa.me/55${tel}?text=${txt}`;
  showMsg(`Agendado! ${data} às ${horaSel}. Confirmar no WhatsApp: ${link}`,true);
  window.open(link,'_blank');
  document.getElementById('nome').value=''; document.getElementById('obs').value='';
  loadHoras(); verMeus();
}
async function verMeus(){
  const tel=document.getElementById('tel').value.trim().replace(/\D/g,'');
  if(!tel) return showMsg('Digite seu telefone para buscar.',false);
  const all = await fetch('/api/agendamentos').then(r=>r.json());
  const meus = all.filter(a=>a.clienteTelefone===tel);
  document.getElementById('meusCard').style.display='block';
  document.getElementById('meus').innerHTML = meus.map(a=>`<tr><td>${a.data}</td><td>${a.hora}</td><td>${a.barbeiroNome}</td><td>${a.servicoNome}</td><td><span class="badge ${a.status}">${a.status}</span></td><td>${a.status==='pendente'?`<button class="danger" onclick="cancelar('${a.id}')">Cancelar</button>`:''}</td></tr>`).join('') || '<tr><td colspan=6>Nenhum encontrado</td></tr>';
}
async function cancelar(id){
  const tel=document.getElementById('tel').value.trim().replace(/\D/g,'');
  const r = await fetch('/api/agendamentos/'+id+'/cancelar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({clienteTelefone:tel})});
  if(!r.ok){ const j=await r.json(); return showMsg(j.error||'Erro ao cancelar',false); }
  verMeus(); loadHoras();
}
load();
