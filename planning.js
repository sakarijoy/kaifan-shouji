'use strict';

let selectedMenuDate = '';
const menuDate = () => selectedMenuDate || date();
const dayMenu = (day = menuDate()) => data.menus?.[day] || [];
const menuRecipes = (day = menuDate()) => dayMenu(day).map(id => data.recipes.find(r => r.id === id)).filter(Boolean);

function migrateMenus(source) {
  if (source.menus !== undefined) {
    if (!source.menus || typeof source.menus !== 'object' || Array.isArray(source.menus) ||
      Object.entries(source.menus).some(([day,ids]) => !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(ids) || ids.some(id=>typeof id!=='string'))) throw Error('菜单日期或菜品格式不正确');
    if(source.diners && (typeof source.diners!=='object'||Array.isArray(source.diners)||
      Object.values(source.diners).some(ids=>!Array.isArray(ids)||ids.some(id=>typeof id!=='string')))) throw Error('用餐成员格式不正确');
    if(source.cooks && (!Array.isArray(source.cooks)||source.cooks.some(c=>!c||typeof c.day!=='string'||typeof c.recipeId!=='string'))) throw Error('用料记录格式不正确');
    return source;
  }
  return {...source, menus:source.plan.length ? {[date()]:[...new Set(source.plan)]} : {}, plan:[]};
}
function changeMenu(ids) {
  const next={...data,menus:{...data.menus,[menuDate()]:[...new Set(ids)]}};
  if (save(next)) { data=next; render(); }
}
function previousMenuDay() {
  const d=new Date(menuDate()+'T12:00:00'); d.setDate(d.getDate()-1); return date(d);
}
function menuDiners() {
  const selected=data.diners?.[menuDate()];
  return Array.isArray(selected) ? data.members.filter(m=>selected.includes(m.id)) : data.members;
}
function dinerForm() {
  if (!data.members.length) {memberForm(); return;}
  const ids=menuDiners().map(m=>m.id);
  modal('用餐成员',data.members.map((m,i)=>`<label class="check-person"><input type="checkbox" name="person${i}" ${ids.includes(m.id)?'checked':''}>${esc(m.name)}</label>`).join(''),v=>{
    const diners=data.members.filter((m,i)=>v['person'+i]).map(m=>m.id);
    if(!diners.length) throw Error('请选择至少一位用餐成员');
    return {...data,diners:{...data.diners,[menuDate()]:diners}};
  });
}
function menuControls() {
  return `<div class="menu-controls"><label>菜单日期<input aria-label="菜单日期" type="date" id="menu-date" value="${esc(menuDate())}"></label>
    ${btn('用餐成员 · '+esc(menuDiners().map(m=>m.name).join('、') || '待选'),'diners','','quiet')}</div>`;
}
function unitMeasure(unit) {
  const u=String(unit || '').trim();
  if (['克','g','千克','kg','斤'].includes(u)) return {type:'克',scale:({千克:1000,kg:1000,斤:500})[u] || 1};
  if (['升','毫升','L','ml'].includes(u)) return {type:'毫升',scale:['升','L'].includes(u)?1000:1};
  return {type:u,scale:1};
}
function comparable(item,lot) {
  const unit=unitMeasure(item.unit);
  if (!unit.type || unit.type!==unitMeasure(lot.unit).type) return false;
  if(unit.type!=='克') return true;
  const weightState=state=>['其他','待核对'].includes(state)?'':String(state||'').trim();
  const need=weightState(item.state), stock=weightState(lot.state);
  if(need===stock) return true;
  // Unqualified recipe weights can use weighed raw edible stock directly.
  return !need && stock==='生重可食部';
}
// Allocate each inventory batch only once, even when several dishes use the same ingredient.
function stockEstimate(ingredients) {
  const balances=new Map(data.inventory.map(l=>[l.id,Number(l.quantity)||0]));
  const deductions=new Map();
  const results=ingredients.map(item=>{
    const lots=data.inventory.filter(l=>norm(l.name)===norm(item.name) && Number(l.quantity)>0)
      .sort((a,b)=>(a.expiry || '9999').localeCompare(b.expiry || '9999'));
    const wanted=Number(item.quantity), measure=unitMeasure(item.unit);
    let remainder=wanted*measure.scale;
    if (!(remainder>0 && Number.isFinite(remainder)) || !measure.type)
      return {item,status:lots.length?'check':'missing'};
    for (const lot of lots.filter(l=>comparable(item,l))) {
      const scale=unitMeasure(lot.unit).scale;
      const take=Math.min(balances.get(lot.id),remainder/scale);
      if(take<=0) continue;
      balances.set(lot.id,balances.get(lot.id)-take);
      deductions.set(lot.id,(deductions.get(lot.id)||0)+take);
      remainder=Math.max(0,remainder-take*scale);
    }
    const status=remainder<1e-8?'enough':lots.some(l=>!comparable(item,l))?'check':'missing';
    return {item,status,short:Number((remainder/measure.scale).toFixed(6))};
  });
  return {results,deductions};
}
function quantityList(rows) {
  const totals=new Map();
  for(const {item,short} of rows) {
    const key=JSON.stringify([norm(item.name),short ? item.unit : '']);
    const entry=totals.get(key) || {name:item.name,quantity:0,unit:item.unit};
    entry.quantity+=short || 0;
    totals.set(key,entry);
  }
  return [...totals.values()].map(x=>x.name+(x.quantity?' '+Number(x.quantity.toFixed(6))+x.unit:'')).join('、');
}
function restrictionHits(recipe,fieldName) {
  return menuDiners().flatMap(m=>{
    const hits=String(m[fieldName]||'').split(/[、，,；;]/).map(x=>x.trim()).filter(x=>x && x!=='无' &&
      recipe.ingredients.some(i=>norm(i.name) && (norm(i.name).includes(norm(x)) || norm(x).includes(norm(i.name)))));
    return hits.length ? [m.name+' · '+[...new Set(hits)].join('、')] : [];
  });
}
function shoppingList() {
  const rows=stockEstimate(menuRecipes().flatMap(r=>r.ingredients.filter(i=>ingredientType(i)==='food'))).results;
  const missing=quantityList(rows.filter(x=>x.status==='missing'));
  const check=rows.filter(x=>x.status==='check').map(x=>x.item.name).join('、');
  return [missing,check && '用量待核对：'+check].filter(Boolean).join('；') || (rows.length?'暂无待购主料':'暂无待购项目');
}

function cookForm(id) {
  const recipe=data.recipes.find(r=>r.id===id), day=menuDate();
  if(!recipe) return;
  const batchId=crypto.randomUUID();
  const prior=(data.cooks || []).filter(c=>c.day===day && c.recipeId===id).length;
  const {deductions}=stockEstimate(recipe.ingredients);
  const lots=data.inventory.filter(l=>Number(l.quantity)>0 && recipe.ingredients.some(i=>norm(i.name)===norm(l.name)));
  if (!lots.length) {toast('冰箱里暂无这道菜的用料');return;}
  const fields=`<p>${esc(day)} · ${esc(recipe.name)} · 第 ${prior+1} 锅</p>`+
    lots.map((l,i)=>field('lot'+i,l.name+' · '+(l.location||'库存')+' · 剩 '+l.quantity+l.unit+(l.expiry?' · '+l.expiry:'')+'（本次用量）',
      Number((deductions.get(l.id)||0).toFixed(6)),null,'number')).join('');
  modal('更新本锅用料',fields,v=>{
    if((data.cooks||[]).some(c=>c.id===batchId)) return data;
    const changes=new Map();
    lots.forEach((lot,i)=>{
      const used=Number(v['lot'+i]), current=data.inventory.find(l=>l.id===lot.id);
      if(!current || !Number.isFinite(used) || used<0 || used>Number(current.quantity)+1e-8) throw Error(lot.name+'用量超出库存');
      if(used>0) changes.set(lot.id,used);
    });
    if(!changes.size) throw Error('请填写至少一种食材的实际用量');
    return {...data, inventory:data.inventory.map(l=>changes.has(l.id)?{...l,quantity:Math.max(0,Number((Number(l.quantity)-changes.get(l.id)).toFixed(6)))}:l),
      cooks:[...(data.cooks||[]),{day,recipeId:id,id:batchId,used:Object.fromEntries(changes)}]};
  });
}

function logMenuForm() {
  const day=menuDate(), recipes=menuRecipes(), diners=menuDiners();
  if(!data.members.length) {memberForm(null,logMenuForm);return;}
  if(!diners.length) {dinerForm();return;}
  if(!recipes.length) {toast('请先安排菜单');return;}
  const sideOptions=availableFoods().map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('');
  const hour=new Date().getHours();
  const meal=day===date() && hour<10 ? '早餐' : day===date() && hour<15 ? '午餐' : '晚餐';
  const fields=`<p>${esc(day)}</p>`+field('meal','餐次',meal,Object.values(mealSlots))+
    `<label>配餐食物（选填）<select name="side"><option value="">无</option>${sideOptions}</select></label>`+
    diners.map((m,i)=>`<section class="shared-person"><label class="check-person"><input type="checkbox" checked data-eater="${i}">${esc(m.name)}</label>
      <fieldset>${recipes.map((r,j)=>`<div class="serving-line"><label class="check-person"><input type="checkbox" data-serving="q${i}_${j}" checked>${esc(r.name)}</label><input name="q${i}_${j}" type="number" min="0" step="any" value="1" aria-label="${esc(m.name+' · '+r.name+' 实吃份数')}"></div>`).join('')}
      <label class="serving-line side-serving" hidden><span>配餐可食部（克）</span><input name="side${i}" type="number" min="0" step="any" placeholder="0"></label></fieldset></section>`).join('')+
      '<small>菜品按实吃份数填写。</small>';
  modal('记下这顿饭',fields,v=>{
    const records=[], side=availableFoods().find(f=>String(f.id)===v.side);
    function add(member,quantity,food,extra) {
      if(!Number.isFinite(quantity)||quantity<0) throw Error('实吃数量须为非负数');
      if(!quantity) return;
      const existing=data.logs.some(l=>l.fromMenu && l.date===day && l.meal===v.meal && l.member===member &&
        (extra.recipeId ? l.recipeId===extra.recipeId : l.foodId===extra.foodId));
      if(existing) return;
      records.push({id:crypto.randomUUID(),fromMenu:true,date:day,meal:v.meal,member,mealKind:'recipe',food,quantity,
        unit:extra.recipeId?'份':'克',basis:'估算',...extra});
    }
    diners.forEach((m,i)=>{
      recipes.forEach((r,j)=>add(m.name,Number(v['q'+i+'_'+j]||0),r.name,{recipeId:r.id,formula:recipeSnapshot(r)}));
      if(side) add(m.name,Number(v['side'+i]||0),side.name,{foodId:side.id});
    });
    if(!records.length) throw Error('没有新增份量；已记菜品可在饮食记录中编辑');
    return {...data,logs:[...data.logs,...records]};
  });
  const form=$('#form');
  function syncRecorded() {
    const meal=form.elements.meal.value, side=form.elements.side.value;
    diners.forEach((m,i)=>{
      const logs=data.logs.filter(l=>l.fromMenu && l.date===day && l.meal===meal && l.member===m.name);
      function mark(input,record) {
        const toggle=input.parentElement.querySelector('[data-serving]');
        if(toggle) toggle.disabled=Boolean(record);
        input.disabled=Boolean(record) || Boolean(toggle && !toggle.checked);
        let note=input.parentElement.querySelector('small');
        if(record) {
          input.value=record.quantity;
          if(!note) {note=document.createElement('small');input.parentElement.append(note);}
          note.textContent='已记录';
        } else if(note) {note.remove();input.value=input.defaultValue;}
      }
      recipes.forEach((r,j)=>mark(form.elements['q'+i+'_'+j],logs.find(l=>l.recipeId===r.id)));
      const input=form.elements['side'+i];
      input.parentElement.hidden=!side;
      mark(input,side && logs.find(l=>String(l.foodId)===side));
    });
  }
  form.elements.side.onchange=syncRecorded;
  form.elements.meal.onchange=syncRecorded;
  form.querySelectorAll('[data-serving]').forEach(input=>input.onchange=()=>{form.elements[input.dataset.serving].disabled=!input.checked;});
  syncRecorded();
  form.querySelectorAll('[data-eater]').forEach(input=>input.onchange=()=>{input.closest('section').querySelector('fieldset').disabled=!input.checked;});
}
