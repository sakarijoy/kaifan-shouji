'use strict';

const nutrientLabels = ['能量', '蛋白质', '脂肪', '碳水化合物', '钙', '铁', '钠'];
const nutrientUnits = ['千焦', '克', '克', '克', '毫克', '毫克', '毫克'];
function availableFoods() {
  return foodCatalog.concat(data.extraFoods || []);
}
function lookupIngredient(name) {
  const key=String(name).trim();
  return availableFoods().find(f=>f.name===key || f.aliases.includes(key));
}

function addFoodEntry() {
  const formFields=field('name','食物名称（包装食品可写品牌和品名）')+
    field('source','数据来源（包装营养标签或成分表条目）')+
    field('group','食物类别','其他',['其他',...foodTargets.map(([key])=>key)])+
    '<p class="note">按每 100 克可食部填写，缺项留空。奶类仅计液态奶。</p>'+
    nutrientLabels.map((label,i)=>field('n'+i,label+'（'+nutrientUnits[i]+'）','',null,'number')).join('');
  modal('补充食物成分',formFields,v=>{
    const name=v.name.trim(),source=v.source.trim();
    requireText(name,'名称');requireText(source,'来源');
    if(lookupIngredient(name)) throw Error('已有同名食物，可用品牌与品名区分');
    const values=nutrientLabels.map((_,i)=>v['n'+i].trim()===''?null:Number(v['n'+i]));
    if(values.every(x=>x===null)) throw Error('请至少填写一项成分');
    if(values.some(x=>x!==null && (!Number.isFinite(x)||x<0))) throw Error('成分值应为非负数');
    const food={id:crypto.randomUUID(),name,source,group:v.group,aliases:[],values};
    return {...data,extraFoods:[...(data.extraFoods||[]),food]};
  });
}
const foodTargets = [
  ['蔬菜',300,Infinity,1], ['水果',200,350,1], ['奶类',300,500,1],
  ['烹调油',25,30,1], ['畜禽肉',300,500,7], ['水产品',300,500,7], ['蛋',300,350,7]
];
const mealSlots = {breakfast:'早餐',lunch:'午餐',dinner:'晚餐',snack:'加餐'};
let reportMemberId = '';

function edibleGrams(quantity, unit) {
  const scale = {克:1,g:1,千克:1000,kg:1000}[String(unit).trim()];
  const grams = Number(quantity) * scale;
  return Number.isFinite(grams) && grams > 0 ? grams : null;
}

function recipeSnapshot(recipe) {
  return {portions:recipe.portions, cookedGrams:recipe.cookedGrams,
    ingredients:recipe.ingredients.map(({name,quantity,unit,state})=>({name,quantity,unit,state}))};
}

function intakeParts(log) {
  const fail = reason => ({parts:[], issues:[reason]});
  if (!(Number(log.quantity)>0)) return fail('请补实吃数量');
  if (log.recipeId) {
    const recipe = log.formula;
    if (!recipe?.ingredients?.length) return fail('请编辑此记录，核对此餐使用的配方');
    const portion = log.unit === '份' && recipe.portions > 0 ? log.quantity / recipe.portions :
      (recipe.cookedGrams > 0 ? (edibleGrams(log.quantity,log.unit) || 0) / recipe.cookedGrams : 0);
    if (!(portion > 0)) return fail('请按标准份记录，或在菜谱中填写整锅熟重后重新关联');
    const parts = [], issues = [];
    for (const item of recipe.ingredients) {
      const food = availableFoods().find(f=>f.id===item.foodId) || lookupIngredient(item.name);
      const grams = edibleGrams(item.quantity,item.unit);
      if (!food) issues.push(item.name+'未匹配成分条目');
      if (!grams) issues.push(item.name+'缺可食部克重');
      if (['生重含皮骨','带壳'].includes(item.state)) issues.push(item.name+'需核对去壳去骨净重');
      else if (food && grams) parts.push({food,grams:grams*portion});
    }
    return {parts,issues};
  }
  const food = availableFoods().find(f=>f.id===log.foodId);
  if (!food) return fail('请关联成分库食物或菜谱');
  const grams = edibleGrams(log.quantity,log.unit) || Number(log.edibleWeight);
  if (!(Number.isFinite(grams) && grams>0)) return fail('请补实吃可食部克重');
  return {parts:[{food,grams}],issues:[]};
}

function summarizeWeek(member, days) {
  const logs = data.logs.filter(l=>l.member===member.name && days.includes(l.date));
  const sums = nutrientLabels.map(()=>0), counts = sums.map(()=>0), gaps = sums.map(()=>new Set());
  const groups = Object.fromEntries(foodTargets.map(([key])=>[key,0]));
  const issues = [];
  let partsCount = 0, complete = 0;
  for (const log of logs) {
    for (const [index,item] of (log.items || [log]).entries()) {
      const {parts,issues:missing} = intakeParts(item);
      for (const reason of new Set(missing)) {
        const focus=item.recipeId?'recipe':!item.foodId?'source':!Number(item.quantity)?'quantity':'weight';
        const material=item.formula?.ingredients?.findIndex(i=>['未匹配成分条目','缺可食部克重','需核对去壳去骨净重'].some(s=>reason===i.name+s)) ?? -1;
        issues.push({log,index,focus,material,label:item.food+' · '+reason});
      }
      for (const {food,grams} of parts) {
        partsCount++;
        if (Object.hasOwn(groups, food.group)) groups[food.group] += grams;
        food.values.forEach((value,i)=>{
          if (value === null) gaps[i].add(food.name);
          else { sums[i] += value*grams/100; counts[i]++; }
        });
      }
    }
  }
  for (const day of days) {
    const confirmation = data.confirmations.find(c=>c.date===day && c.member===member.name);
    for (const [key,meal] of Object.entries(mealSlots)) {
      const hasLog = logs.some(l=>l.date===day && l.meal===meal);
      if (confirmation?.[key] === (hasLog ? '已完整记录' : '未进食')) complete++;
    }
  }
  return {sums,counts,gaps,groups,issues,partsCount,complete,logs,ready:complete===28 && logs.length>0 && issues.length===0};
}

// DRIs 2023, tables 11 & 12. Energy is EER (MJ/d), sodium uses PI (mg/d).
function memberReference(member) {
  if (member.refProfile!=='一般健康成人' || member.age<30 || member.age>=50 ||
      !Number.isFinite(Number(member.age)) || !['男','女'].includes(member.sex)) return null;
  const male = member.sex==='男';
  const energy = (male ? [8.58,10.46,12.34] : [7.11,8.58,10.04])[['轻体力','中体力','重体力'].indexOf(member.activity)];
  return {energy,protein:male?65:55,calcium:800,iron:male?12:18,sodium:2000};
}

function shortNumber(value) {
  return value.toLocaleString('zh-CN',{maximumFractionDigits:1});
}

function weeklyNutrition(days) {
  const m = data.members.find(x=>x.id===reportMemberId) || data.members[0];
  if (!m) return '';
  const w = summarizeWeek(m,days), ref = memberReference(m);
  const options = data.members.map(x=>`<option value="${esc(x.id)}" ${x===m?'selected':''}>${esc(x.name)}</option>`).join('');
  const references = ref ? [ref.energy ? shortNumber(ref.energy*1000)+' 千焦 EER' : '',ref.protein+' 克 RNI','20–30% 供能','50–65% 供能','800 毫克 RNI',ref.iron+' 毫克 RNI','≤2000 毫克 PI'] : [];
  const metricRows = nutrientLabels.map((label,i)=>{
    const total = w.sums[i], avg = total/7;
    let status = '';
    if (w.ready && ref && !w.gaps[i].size) {
      if ([1,4,5].includes(i)) {
        const target = {1:ref.protein,4:ref.calcium,5:ref.iron}[i];
        const upper = {4:2000,5:42}[i];
        status = avg>upper ? '超过 UL' : avg>=target ? '达到 RNI' : '低于 RNI';
      } else if (i===6) status = avg>ref.sodium ? '高于建议上限' : '在建议上限内';
      else if ((i===2 || i===3) && !w.gaps[0].size && w.sums[0]>0) {
        const share=100*total*(i===2?37:17)/w.sums[0];
        const [lo,hi]=i===2?[20,30]:[50,65];
        status=shortNumber(share)+'% · '+(share<lo?'低于范围':share>hi?'高于范围':'在范围内');
      }
    }
    const value = w.counts[i] ? shortNumber(w.ready && !w.gaps[i].size ? avg : total)+' '+nutrientUnits[i] : '—';
    const period = w.counts[i] ? (w.ready && !w.gaps[i].size ? '日均' : '已知合计') : '';
    return `<tr><th>${label}</th><td>${value}<small>${period}</small></td><td>${references[i] || '—'}<small>${w.gaps[i].size?'部分食物缺成分值':status}</small></td></tr>`;
  }).join('');
  const groupRows = foodTargets.map(([name,lo,hi,period])=>{
    const avg = w.groups[name]*period/7;
    const value = w.ready ? shortNumber(avg) : w.groups[name]>0 ? shortNumber(w.groups[name]) : '—';
    const guide = ref ? (hi===Infinity?'≥'+lo:lo+'–'+hi)+(period===7?' 克/周':' 克/天') : '—';
    const status = w.ready && ref ? (avg<lo?'低于建议量':avg>hi?'高于建议范围':'达到建议量') : '';
    return `<tr><th>${name}</th><td>${value}${value==='—'?'':' 克'}<small>${value==='—'?'':w.ready?(period===7?'周合计':'日均'):'已知合计'}</small></td><td>${guide}<small>${status}</small></td></tr>`;
  }).join('');
  const comparison = `<div class="intake-comparison">
    <fieldset class="intake-switch" aria-label="查看摄入明细">
      <label><input type="radio" name="intake-view" value="nutrients" checked>营养素</label>
      <label><input type="radio" name="intake-view" value="groups">食物类别</label>
    </fieldset>
    <table class="nutrient-values" aria-label="营养素摄入"><thead><tr><th>项目</th><th>估算摄入</th><th>每日参考</th></tr></thead><tbody>${metricRows}</tbody></table>
    <table class="group-values" aria-label="食物类别摄入"><thead><tr><th>类别</th><th>估算摄入</th><th>指南建议</th></tr></thead><tbody>${groupRows}</tbody></table></div>`;
  return `<section class="card nutrition personal-week"><div class="row"><h2>个人周报</h2><select id="nutri-person" aria-label="选择家庭成员">${options}</select></div>
    <dl class="week-totals"><div><dt>已核实餐次</dt><dd>${w.complete}<small> / 28 餐</small></dd></div>
    <div><dt>饮食记录</dt><dd>${w.logs.length}<small> 条</small></dd></div></dl>
    <progress value="${w.complete}" max="28" aria-label="个人餐次确认进度"></progress>
    ${!w.logs.length ? btn('记录一餐','addLog','','primary') : w.complete<28 ? btn('确认餐次','confirmDay','','primary') : ''}
    ${w.issues.length?`<details class="conversion-issues"><summary>待补换算 · ${w.issues.length} 项</summary>
      ${w.issues.map(({log,index,focus,material,label})=>`<button class="issue-link" data-action="fixLog" data-id="${esc(log.id)}" data-item="${index}" data-focus="${focus}" data-material="${material}"><small>${esc(log.date)} · ${esc(log.meal)}</small><span>${esc(label)} ›</span></button>`).join('')}</details>`:''}
    </section>
    <section class="card nutrition intake-card"><div class="intake-heading"><h2>摄入明细</h2></div>
    <details class="reference-setting"><summary>参考人群 · ${esc(m.refProfile||'待选择')}</summary>
      <label>参考人群<select id="ref-profile">${['待选择','一般健康成人','孕哺期或需特殊膳食'].map(p=>`<option ${p===(m.refProfile||'待选择')?'selected':''}>${p}</option>`).join('')}</select></label>
      <p class="muted">${ref?'采用 30–49 岁一般健康'+esc(m.sex)+'性参考值。':'当前参考表适用于 30–49 岁一般健康成人。其他情况仅汇总摄入。'}</p></details>
    ${w.logs.length ? comparison : '<details><summary>查看参考标准</summary>'+comparison+'</details>'}
    ${w.ready ? '<p class="muted">单周摄入与参考值的差异不能诊断营养缺乏。</p>' : ''}
    </section>`;
}

function portionView(recipe) {
  const {parts,issues}=intakeParts({recipeId:recipe.id,quantity:1,unit:'份',formula:recipeSnapshot(recipe)});
  const values=[0,1,4,6].map(i=>{
    const known=parts.filter(p=>p.food.values[i]!==null);
    if (!known.length) return nutrientLabels[i]+'待补';
    const total=known.reduce((n,p)=>n+p.food.values[i]*p.grams/100,0);
    return nutrientLabels[i]+' '+shortNumber(total)+' '+nutrientUnits[i]+(known.length<parts.length?'（部分）':'');
  });
  return `<section class="card portion-view"><details><summary>每份营养估算</summary>
    <p>${issues.length?'已匹配用料小计':'按整锅标准份数分摊'} · ${values.join(' · ')}</p>
    ${issues.length?'<p class="muted">待补：'+[...new Set(issues)].map(esc).join('；')+'</p>':''}</details></section>`;
}
