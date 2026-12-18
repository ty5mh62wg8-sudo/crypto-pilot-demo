const $=id=>document.getElementById(id);
let running=false,timer=null,balance=100,positions=[],logs=[];
const symbols=["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT"];
const money=n=>"$"+n.toFixed(2);
function log(s){logs.unshift({t:new Date().toLocaleTimeString("ru-RU"),s});logs=logs.slice(0,20);$("log").innerHTML=logs.map(x=>`<div class="logline"><time>${x.t}</time>${x.s}</div>`).join("")}
function render(){
 $("balance").textContent=money(balance);
 $("positionCount").textContent=`${positions.length} / 3`;
 $("positions").innerHTML=positions.length?positions.map(p=>`<div class="position"><div><b>${p.side} · ${p.symbol}</b><small>Виртуальная позиция · плечо 5×</small><small>Вход: ${p.entry.toFixed(4)} · Стоп: ${p.stop.toFixed(4)} · Тейк: ${p.take.toFixed(4)}</small></div><b class="${p.pnl>=0?'gain':'loss'}">${p.pnl>=0?"+":""}${money(p.pnl)}</b></div>`).join(""):'<div class="empty">Пока нет открытых позиций</div>';
}
function tick(){
 // Deliberately synthetic paper-trading movements; not exchange prices or signals.
 positions=positions.filter(p=>{
   p.pnl+=(Math.random()-.49)*.16;
   if(p.pnl<=-.5||p.pnl>=.75){balance+=p.pnl;log(`Демо-закрытие ${p.side} ${p.symbol}: ${p.pnl>=0?"+":""}${money(p.pnl)} (виртуально)`);return false}
   return true;
 });
 if(positions.length<3 && Math.random()<.65){
   const symbol=symbols[Math.floor(Math.random()*symbols.length)];
   if(!positions.some(p=>p.symbol===symbol)){
    const side=Math.random()>.5?"LONG":"SHORT",entry=100+Math.random()*900;
    positions.push({symbol,side,entry,stop:entry*(side==="LONG"?.995:1.005),take:entry*(side==="LONG"?1.0075:.9925),pnl:0});
    log(`Открыта виртуальная позиция ${side} ${symbol}`);
   }
 }
 render();
}
function toggle(){
 running=!running;
 $("toggle").textContent=running?"Остановить симуляцию":"Запустить демо-симуляцию";
 $("toggle").classList.toggle("running",running);
 $("botState").textContent=running?"РАБОТАЕТ (ДЕМО)":"ОСТАНОВЛЕН";
 if(running){log("Демо-симуляция запущена. Все цены и сделки искусственные.");tick();timer=setInterval(tick,Number($("interval").value)*1000)}
 else{clearInterval(timer);timer=null;log("Демо-симуляция остановлена.")}
}
$("toggle").addEventListener("click",toggle);
$("interval").addEventListener("change",()=>{if(running){clearInterval(timer);timer=setInterval(tick,Number($("interval").value)*1000)}});
$("clear").addEventListener("click",()=>{$("log").innerHTML="";logs=[]});
render();
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));