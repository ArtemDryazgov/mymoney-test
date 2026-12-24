'use strict';
const Backup=(()=>{
  const format='moj-zarabotok-web-backup', version=1;
  const fail=()=>{throw Error('Файл не является действительной резервной копией «Мой заработок». Текущие данные не изменены.');};
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const need=x=>{if(!x)fail();};
  const text=(x,max)=>typeof x==='string'&&x.length<=max;
  const num=(x,max)=>Number.isFinite(x)&&x>=0&&x<=max;
  const whole=(x,max)=>Number.isSafeInteger(x)&&num(x,max);
  const validDate=s=>typeof s==='string'&&/^(?:19\d{2}|[2-9]\d{3})-\d\d-\d\d$/.test(s)&&(()=>{const d=new Date(s+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===s;})();
  const wrap=data=>JSON.stringify({format,version,createdAt:new Date().toISOString(),data},null,2);
  function parse(raw,model,options){
    let file;try{file=JSON.parse(raw);}catch{fail();}
    need(obj(file)&&file.format===format);
    if(file.version!==version)throw Error('Эта версия резервной копии не поддерживается. Текущие данные не изменены.');
    const d=file.data;need(obj(d)&&obj(d.prices)&&['shifts','orders','templates'].every(k=>Array.isArray(d[k])));
    const prices=Object.fromEntries(model.priceRows.map(([k])=>{const v=d.prices[k];need(num(v,100000));return [k,v];}));
    const ids=new Set(), dates=new Set(), names=new Set();
    function base(x){need(obj(x)&&text(x.id,100)&&x.id.length&&!ids.has(x.id));ids.add(x.id);return {id:x.id};}
    const shifts=d.shifts.map(x=>{
      const id=base(x).id;need(validDate(x.date)&&!dates.has(x.date)&&typeof x.lunch==='boolean'&&text(x.start,5)&&text(x.end,5));
      const shift={id,date:x.date,start:x.start,end:x.end,lunch:x.lunch};
      try{model.shift(shift);}catch{fail();}dates.add(shift.date);return shift;
    });
    function order(x){
      const o=base(x);
      need(text(x.name,120)&&x.name.trim()&&text(x.note,180)&&num(x.size,100000)&&x.size>0&&num(x.length,100000));
      for(const [key,values] of Object.entries(options)){
        need(typeof x[key]==='string'&&Object.prototype.hasOwnProperty.call(values,x[key]));o[key]=x[key];
      }
      for(const k of ['connectors','fixed','diode','cord','dimmer','battery','wirelessBlocks']){need(whole(x[k],1000000));o[k]=x[k];}
      if(Object.hasOwn(x,'blocks')||Object.hasOwn(x,'hookup')){
        need(whole(x.blocks,1000000)&&['','plug','wago'].includes(x.hookup));
        need(o.power==='wired'?x.blocks===o.dimmer&&(x.hookup==='plug'?o.cord===x.blocks:x.hookup==='wago'?o.cord===0:true):x.hookup===''&&x.blocks===o.wirelessBlocks);
        o.blocks=x.blocks;o.hookup=x.hookup;
      }
      return {...o,name:x.name,note:x.note,size:x.size,length:x.length};
    }
    const orders=d.orders.map(x=>{
      const o=order(x), name=o.name.toLowerCase();need(validDate(x.date)&&!names.has(name));names.add(name);
      const bill=x.bill;need(obj(bill)&&Array.isArray(bill.rows)&&bill.rows.length>=1&&bill.rows.length<=7&&whole(bill.total,Number.MAX_SAFE_INTEGER));
      const reference=model.order(o,model.prices).rows;need(bill.rows.length===reference.length);
      const rows=bill.rows.map((r,i)=>{
        const ref=reference[i];need(obj(r)&&r.label===ref.label&&r.unit===ref.unit&&r.n===ref.n&&num(r.rate,100000)&&whole(r.sum,Number.MAX_SAFE_INTEGER)&&r.sum===Math.round(r.n*r.rate*100+1e-7));
        return {label:r.label,n:r.n,unit:r.unit,rate:r.rate,sum:r.sum};
      });
      need(rows.reduce((sum,r)=>sum+r.sum,0)===bill.total);
      return {...o,date:x.date,bill:{rows,total:bill.total}};
    });
    return {prices,shifts,orders,templates:d.templates.map(order)};
  }
  return {wrap,parse};
})();
