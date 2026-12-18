const $=id=>document.getElementById(id);
const map=L.map('map',{zoomControl:true}).setView([-18.9186,-48.2772],13);
// Camada clara, com nomes de ruas, bairros e pontos de referência.
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{
  attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom:19
}).addTo(map);
let events=JSON.parse(localStorage.getItem('youfast-events')||'[]'), active=null, userMarker=null, destinationMarker=null, routeLine=null, userPosition=null;
function save(){localStorage.setItem('youfast-events',JSON.stringify(events));}
function render(){
  $('events').innerHTML='';
  events.sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  events.forEach(e=>{
    const el=document.createElement('div');el.className='event'+(active===e.id?' active':'');
    const title=document.createElement('strong');title.textContent=e.name;
    const meta=document.createElement('small');meta.textContent=`${e.date} · ${e.time} · ${e.address}`;
    const del=document.createElement('button');del.textContent='Excluir';del.onclick=ev=>{ev.stopPropagation();events=events.filter(x=>x.id!==e.id);if(active===e.id)active=null;save();render();};
    el.append(del,title,meta);el.onclick=()=>selectEvent(e.id);$('events').append(el);
  });
}
async function geocode(q){
 const r=await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q='+encodeURIComponent(q));
 if(!r.ok)throw Error('Não foi possível pesquisar esse endereço.');
 const data=await r.json();if(!data.length)throw Error('Endereço não encontrado. Tente informar rua, número, bairro e cidade.');
 return [Number(data[0].lat),Number(data[0].lon)];
}
async function selectEvent(id){
 active=id;render();const e=events.find(x=>x.id===id);$('map-status').textContent='Localizando destino no mapa…';$('route-info').textContent='Buscando endereço…';
 try{
  const dest=await geocode(e.address);
  if(destinationMarker)map.removeLayer(destinationMarker);
  destinationMarker=L.marker(dest).addTo(map).bindPopup(e.name).openPopup();
  if(userPosition){await drawRoute(userPosition,dest);}
  else{map.setView(dest,15);$('map-status').textContent='Destino encontrado. Ative sua localização para traçar a rota.';$('route-info').textContent='O destino está marcado no mapa.';}
 }catch(err){$('map-status').textContent=err.message;$('route-info').textContent='Confira o endereço e tente novamente.';}
}
async function drawRoute(from,to){
 $('map-status').textContent='Calculando rota de carro…';
 try{
  const url=`https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
  const r=await fetch(url);const j=await r.json();if(!j.routes?.length)throw Error('Rota não encontrada.');
  if(routeLine)map.removeLayer(routeLine);
  routeLine=L.geoJSON(j.routes[0].geometry,{style:{color:'#1769e0',weight:6,opacity:.9}}).addTo(map);
  map.fitBounds(routeLine.getBounds(),{padding:[35,35]});
  const km=(j.routes[0].distance/1000).toFixed(1),min=Math.round(j.routes[0].duration/60);
  $('map-status').textContent='Rota encontrada';$('route-info').textContent=`${km} km · aproximadamente ${min} min de carro (estimativa sem trânsito em tempo real).`;
 }catch(err){$('map-status').textContent=err.message;}
}
function locate(){
 if(!navigator.geolocation){$('map-status').textContent='Seu navegador não oferece localização.';return;}
 $('map-status').textContent='Aguardando permissão de localização…';
 navigator.geolocation.getCurrentPosition(async p=>{
  userPosition=[p.coords.latitude,p.coords.longitude];
  if(userMarker)map.removeLayer(userMarker);
  userMarker=L.circleMarker(userPosition,{radius:8,color:'#fff',weight:3,fillColor:'#1769e0',fillOpacity:1}).addTo(map).bindPopup('Você está aqui');
  map.setView(userPosition,15);
  if(active){const e=events.find(x=>x.id===active);try{const dest=await geocode(e.address);await drawRoute(userPosition,dest);}catch(err){$('map-status').textContent=err.message;}}
  else $('map-status').textContent='Sua localização foi encontrada.';
 },()=>{$('map-status').textContent='Não foi possível acessar sua localização. Verifique a permissão do navegador.';},{enableHighAccuracy:true,timeout:12000});
}
$('locate').onclick=locate;
$('event-form').onsubmit=ev=>{ev.preventDefault();const e={id:crypto.randomUUID(),name:$('name').value.trim(),address:$('address').value.trim(),date:$('date').value,time:$('time').value};events.push(e);save();ev.target.reset();render();selectEvent(e.id);};
render();setTimeout(()=>map.invalidateSize(),250);
if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
