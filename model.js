'use strict';
const Model = (() => {
  const priceRows = [
    ['foam','Лента · пенопласт, ₽/м',72],['acrylic','Лента · оргстекло, ₽/м',72],['osb','Лента · ОСБ, ₽/м',108],
    ['assembled22','Сборный коннектор 2×2',72],['assembled44','Сборный коннектор 4×4',144],
    ['fixed22','Неразъёмное соединение 2×2',36],['fixed44','Неразъёмное соединение 4×4',72],
    ['factory22','Заводской коннектор 2×2',36],['factory44','Заводской коннектор 4×4',72],
    ['diode','Диод',45],['cord','Провод с вилкой',90],['dimmer','Блок с диммером',90],['battery','Батарейка',100],['install','Установка (один раз за заказ)',180]
  ];
  const prices = Object.fromEntries(priceRows.map(([k,,v])=>[k,v]));
  const minutes = time => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Укажи начало и конец смены.');
    const [h,m]=time.split(':').map(Number); return h*60+m;
  };
  function shift(s) {
    const duration = minutes(s.end)-minutes(s.start);
    if(duration<=0) throw Error('Окончание должно быть позже начала. Смена должна укладываться в один день.');
    const day=new Date(s.date+'T00:00:00Z');
    if(!/^\d{4}-\d\d-\d\d$/.test(s.date)||isNaN(day)||day.toISOString().slice(0,10)!==s.date) throw Error('Укажи дату смены.');
    const lunch=Math.min(duration,s.lunch?30:0), paid=duration-lunch;
    const regular=[0,6].includes(day.getUTCDay())?0:Math.min(480,paid), extra=paid-regular;
    const regularPay=Math.round(regular*50000/60), extraPay=Math.round(extra*50000/60);
    return {lunch,regular,extra,regularPay,extraPay,total:regularPay+extraPay};
  }
  function order(o,p) {
    const suffix=o.color==='RGB'?'44':'22', dim=suffix==='44'?'4×4':'2×2';
    const rows=[];
    const add=(k,label,n,unit='шт.')=>{if(n>0)rows.push({label,n,unit,rate:p[k],sum:Math.round(n*p[k]*100+1e-7)});};
    add(o.base,'Лента',o.length,'м');
    add(o.connector+suffix,(o.connector==='factory'?'Заводские':'Сборные')+' коннекторы '+dim,o.connectors);
    add('fixed'+suffix,'Неразъёмные соединения '+dim,o.fixed);
    add('diode','Диоды',o.diode);
    if(o.power==='wireless') add('battery','Батарейки',o.battery);
    else {add('cord','Провода с вилкой',o.cord);add('dimmer','Блоки с диммером',o.dimmer);}
    add('install','Установка',1);
    return {rows,total:rows.reduce((a,r)=>a+r.sum,0)};
  }
  function month(state, ym) {
    const pick=items=>items.filter(x=>x.date.slice(0,7)===ym).sort((a,b)=>b.date.localeCompare(a.date));
    const shifts=pick(state.shifts).map(x=>({...x,calc:shift(x)})), orders=pick(state.orders);
    const sum=(list,fn)=>list.reduce((n,x)=>n+fn(x),0);
    const regular=sum(shifts,x=>x.calc.regular), extra=sum(shifts,x=>x.calc.extra);
    const regularPay=sum(shifts,x=>x.calc.regularPay), extraPay=sum(shifts,x=>x.calc.extraPay), ordersPay=sum(orders,x=>x.bill.total);
    return {shifts,orders,regular,extra,regularPay,extraPay,ordersPay,total:regularPay+extraPay+ordersPay};
  }
  return {priceRows,prices,shift,order,month};
})();
if(typeof module!=='undefined') module.exports=Model;
