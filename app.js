'use strict';
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key='family-pantry-v1';
function initial(){return{members:SEED['家庭成员'].map((r,i)=>({id:'m'+i,name:r[0],age:r[1],sex:r[2],height:r[3],weight:r[4],activity:r[5],goal:r[6],allergy:r[7],avoid:r[8],like:r[9]})),inventory:SEED['现有食材'].map((r,i)=>({id:'i'+i,name:r[0],quantity:r[1],unit:r[2],basis:r[3],state:r[4],location:r[5],expiry:r[7]?String(r[7]).slice(0,10):''})),recipes:SEED['常做菜谱'].map(r=>({id:r[0],name:r[1].trim(),portions:r[2],minutes:r[3],equipment:r[4],flavor:r[6],steps:r[7],ingredients:SEED['菜谱用料'].filter(x=>x[0]===r[0]).map(x=>({name:String(x[1]).trim(),quantity:x[2],unit:x[3],state:x[4],basis:x[5]}))})),logs:[],confirmations:[],plan:[]}}
let data, storedCopy;
try {storedCopy=localStorage.getItem(key);data=JSON.parse(storedCopy)||initial()} catch {data=initial()}
let page='home',search='',filter='all';const names={home:'首页',inventory:'我的冰箱',recipes:'家常菜谱',logs:'饮食记录',report:'饮食周报',members:'我的',screen:'屏幕预览'}; const tabs=Object.entries(names);
function date(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function save(next=data){
  try {
    if(localStorage.getItem(key)!==storedCopy) {
      alert('资料已在其他页面更新，重新打开后可继续操作。');
      location.reload();
      return false;
    }
    const serialized=JSON.stringify(next);
    localStorage.setItem(key,serialized);
    storedCopy=serialized;
    return true;
  }catch{alert('浏览器无法保存，请先导出备份。');return false}
}
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',2600)}
let detailId = '';
function go(p) {
  page = p;
  search = '';
  detailId = '';
  history.replaceState({page, search, filter}, '', location.href.split('#')[0]);
  render();
  $('#app').scrollTo(0, 0);
}

function openRecipe(id) {
  history.replaceState({page, search, filter, scroll: $('#app').scrollTop, trigger: id}, '');
  history.pushState({fromList: true}, '', '#recipe/' + encodeURIComponent(id));
  restoreRoute();
}

function restoreRoute() {
  const state = history.state || {};
  const recipe = data.recipes.find(r => location.hash === '#recipe/' + encodeURIComponent(r.id));
  if (recipe) {
    page = 'detail';
    detailId = recipe.id;
  } else {
    page = names[state.page] ? state.page : (location.hash.startsWith('#recipe/') ? 'recipes' : 'home');
    detailId = '';
    search = state.search || '';
    filter = state.filter || 'all';
  }
  render();
  const trigger = Array.from(document.querySelectorAll('[data-action="openRecipe"]')).find(b => b.dataset.id === state.trigger);
  const target = recipe ? $('#recipe-title') : trigger;
  target?.focus({preventScroll: true});
  $('#app').scrollTo(0, recipe ? 0 : state.scroll || 0);
}
window.addEventListener('popstate', restoreRoute);
history.scrollRestoration = 'manual';
function heading(title,subtitle=''){return `<div class="page-title"><span class="page-symbol">${kitchenIcon(page)}</span><div><h1>${title}</h1>${subtitle ? '<p class="lead">'+subtitle+'</p>' : ''}</div></div>`}
const btn=(text,action,id='',cls='')=>`<button class="${cls}" data-action="${action}" data-id="${esc(id)}">${text}</button>`;
const empty=t=>`<div class="empty">${t}</div>`;
function recentDays(){return Array.from({length:7},(_,i)=>{let d=new Date();d.setDate(d.getDate()-6+i);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`})}
const staples=new Set(['油','盐','糖','姜','蒜','葱','小葱','葱花','生抽','老抽','酱油','鸡精','淀粉','花椒粉','胡椒粉','料酒','豆瓣酱','蚝油','耗油','香油','五香粉','辣椒面','白糖','八角','香叶','花椒','食用油','菜籽油','大豆油','花生油','橄榄油','芝麻油','精盐','食盐','白砂糖','冰糖','白醋','醋','陈醋','米醋','辣椒粉','黑胡椒','白胡椒','玉米淀粉','味精','生姜','蒜末','姜末']);
const ingredientTypes = {food:'食材', seasoning:'调味料'};
function ingredientType(item) {
  if (Object.hasOwn(ingredientTypes,item.kind)) return item.kind;
  return staples.has(String(item.name).trim()) ? 'seasoning' : 'food';
}
const norm=s=>String(s).trim().replace(/^西红柿$/,'番茄').replace(/^大蒜$/,'蒜');
function evaluation(r) {
  const {results}=stockEstimate(r.ingredients.filter(i=>ingredientType(i)==='food'));
  const allergy=restrictionHits(r,'allergy'), avoid=restrictionHits(r,'avoid');
  const missing=results.filter(x=>x.status==='missing'), check=results.filter(x=>x.status==='check');
  const enough=results.length-missing.length-check.length;
  return {missing,check,enough,allergy,avoid,hits:[...allergy,...avoid],score:(enough+check.length*0.5)/(results.length||1)};
}

function kitchenIcon(name) {
  const artwork = {
    home: '<path d="M12 28 31 12l19 16v25H12z" fill="#ffe3a5"/><path d="m6 29 25-22 25 22-4 5-21-18-21 18z" fill="#e99874"/><path d="M26 53V36h11v17" fill="#94c8b2"/>',
    members: `<path d="M11 28 31 11l20 17v21q0 4-4 4H15q-4 0-4-4z" fill="#fff2da"/>
      <path d="M6 27 28 8q3-3 6 0l22 19-4 5-21-18-21 18z" fill="#d9ad89"/>
      <circle cx="31" cy="30" r="6" fill="#efc59f"/>
      <path d="M20 47q0-10 11-10t11 10z" fill="#99bdac"/>`,
    screen: '<rect x="6" y="11" width="50" height="36" rx="6" fill="#a3c7ba"/><rect x="12" y="17" width="38" height="23" rx="2" fill="#fff8df"/><path d="M25 47v6m12-6v6M20 54h22"/><path d="M18 25h15m-15 7h23"/>',
    inventory: '<rect x="15" y="7" width="32" height="48" rx="7" fill="#83c6b1"/><path d="M16 26h30M21 14v6m0 13v9M20 55v3m21-3v3"/><path d="M38 13v8m-3-6 6 4m0-4-6 4" stroke="#fffaf0"/>',
    recipes: '<path d="M5 16q12-5 25 2 13-7 25-2l2 34q-14-4-27 3-12-7-27-3z" fill="#eeae56"/><path d="M8 12q12-4 22 3 10-7 22-3v33q-12-3-22 4-10-7-22-4z" fill="#fff4d9"/><path d="M30 16v32m-16-9q5-1 10 2m12-6 10-3m-10 9 10-3"/><path d="m37 13 7-2v13l-4-2-3 4z" fill="#d7643d"/><circle cx="19" cy="27" r="5" fill="#ec865a"/>',
    logs: '<path d="M10 31q1 19 20 20t21-20z" fill="#ef9476"/><ellipse cx="30" cy="31" rx="20" ry="5" fill="#fff3d6"/><path d="M19 29q2-8 7-4 4-9 9-3m-13 29-2 3h19l-2-3" fill="#fff3d6"/><path d="m35 26 12-15 5 4-12 15-7 3z" fill="#f6d45e"/><path d="m45 14 5 4m-15 8 5 4"/>',
    report: '<rect x="8" y="13" width="46" height="42" rx="6" fill="#fff9ed"/><path d="M8 21q0-8 6-8h34q6 0 6 8v4H8z" fill="#ae9ace"/><path d="M19 9v9m23-9v9"/><path d="M18 47v-8h5v8zm10 0V34h5v13zm10 0V30h5v17z" fill="#ad99ca" stroke-width="1.5"/>'
  };
  return '<svg viewBox="0 0 62 64" aria-hidden="true" fill="none" stroke="#473d35" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">'+artwork[name]+'</svg>';
}
function icon(name){const paths={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',inventory:'M5 3h14v18H5zM5 10h14M8 6v2m0 5v3',recipes:'M4 3h12a4 4 0 0 1 4 4v14H7a3 3 0 0 1-3-3zm0 14h16M8 7h8m-8 4h5',logs:'M8 3h8v4H8zM6 5H4v16h16V5h-2M8 12h8m-8 4h5',report:'M4 20h17M7 16v-5m5 5V6m5 10V3',members:'M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0M4 21v-3a8 6 0 0 1 16 0v3',screen:'M3 4h18v13H3zm5 17h8m-4-4v4',search:'m21 21-5-5M3 10a7 7 0 1 0 14 0 7 7 0 0 0-14 0'};return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+'<path d="'+(paths[name]||paths.home)+'"/></svg>'}
function rankedRecipes(recipes) {
  return recipes.map(r => ({r, e: evaluation(r)}))
    .sort((a,b)=>a.e.allergy.length-b.e.allergy.length || a.e.avoid.length-b.e.avoid.length || b.e.score-a.e.score);
}

function matchInfo(match) {
  const status=[match.missing.length && '还缺 '+quantityList(match.missing),
    match.check.length && '用量待核对：'+match.check.map(x=>x.item.name).join('、')].filter(Boolean).join('；');
  const warnings=[[match.allergy,'含已登记过敏原'],[match.avoid,'忌口']].filter(([hits])=>hits.length)
    .map(([hits,label])=>`<span class="tag warn">${label}：${esc(hits.join('；'))}</span>`).join(' ');
  return `<p class="match-status">${esc(status || (match.enough?'主料够做一锅':'主料待核对'))}</p>${warnings}`;
}

const defaultPhotos = new Map([
  ['C001','assets/recipe-1.jpg?v=261444824a23da8d'], ['C002','assets/recipe-2.jpg?v=d7eab4a5a327240b'],
  ['C003','assets/recipe-3.jpg?v=fd3ca0fa5c819588'], ['C004','assets/recipe-4.jpg?v=a624092c4b2bdd16']
]);

function cover(recipe, showCaption = true) {
  const fallback = defaultPhotos.get(recipe.id);
  const photo = typeof recipe.photo === 'string' && recipe.photo.startsWith('data:image/jpeg;base64,') ? recipe.photo : fallback;
  if (photo) {
    return `<div class="dish-cover custom-photo${fallback ? ' tabletop-photo' : ''}"><img src="${esc(photo)}" alt="${esc(recipe.name || '菜品照片')}"></div>`;
  }
  return `<div class="dish-cover dish-fallback" role="img" aria-label="${esc(recipe.name)}的菜品示意图">
    ${showCaption ? '<span class="photo-caption">菜品示意</span>' : ''}</div>`;
}

function recipeLink(recipe) {
  return `href="#recipe/${encodeURIComponent(recipe.id)}" data-action="openRecipe" data-id="${esc(recipe.id)}"`;
}

function cardRecipe({r}) {
  return `<article class="card recipe-card"><a class="recipe-entry" ${recipeLink(r)} aria-label="${esc(r.name)}">
    ${cover(r, false)}<div class="recipe-body"><h3>${esc(r.name)}</h3></div></a></article>`;
}
function recipeDetail(recipe) {
  const ingredients = Object.entries(ingredientTypes).map(([kind,label])=>{
    const items=recipe.ingredients.filter(i=>ingredientType(i)===kind);
    const rows=items.map(i=>`<div><span>${esc(i.name)}</span><span>${esc(i.quantity)} ${esc(i.unit)}</span></div>`).join('');
    return `<section class="detail-materials" data-kind="${kind}"><h3>${label}</h3><div class="ingredients-list">${rows || '<p class="muted">暂无'+label+'</p>'}</div></section>`;
  }).join('');
  const steps = recipeSteps(recipe);
  const back = history.state?.fromList ? '返回上一页' : '返回菜谱';
  return `<button class="back-link" data-action="backRecipe">‹ ${back}</button>
    <article class="card detail-cover">${cover(recipe)}
      <div class="detail-intro"><h1 id="recipe-title" tabindex="-1">${esc(recipe.name)}</h1>
      <p>${esc(recipe.minutes)} 分钟 · ${esc(recipe.portions)} 份 · ${[recipe.flavor, recipe.equipment].filter(Boolean).map(esc).join(' · ')}</p>
      ${matchInfo(evaluation(recipe))}
      <div class="detail-actions">${btn((dayMenu().includes(recipe.id) ? '移出' : '加入')+(menuDate()===date()?'今日':menuDate().slice(5))+'菜单','plan',recipe.id,'primary')}
      ${btn('记录一餐','logRecipe',recipe.id)}${btn('编辑菜谱','editRecipe',recipe.id,'quiet')}</div></div></article>
    <div class="mobile-method-link">${btn('直接看做法 ↓','viewSteps',recipe.id)}</div>
    <div class="detail-columns"><section class="card"><h2>用料</h2>${ingredients}</section>
    <section class="card"><h2 id="recipe-method" tabindex="-1">做法</h2>${steps.length ? '<ol class="steps">'+steps.map(step => '<li>'+esc(step)+'</li>').join('')+'</ol>' : '<p>暂无做法记录</p>'}</section></div>${portionView(recipe)}`;
}
function homeView() {
  const [featured, ...others] = rankedRecipes(data.recipes);
  const shortcuts = ['inventory','recipes','logs','report'].map(p =>
    `<button class="quick-item" data-action="go" data-id="${p}" aria-label="${names[p]}"><span class="quick-icon">${kitchenIcon(p)}</span></button>`
  ).join('');
  const menu = menuRecipes();
  const banner = featured ? `<section class="featured"><div class="featured-copy">
    <p class="feature-label">${menuDate()===date()?'今日推荐':esc(menuDate().slice(5))+' 推荐'}</p><h1><a ${recipeLink(featured.r)}>${esc(featured.r.name)}</a></h1>
    <p class="recipe-meta">${esc(featured.r.minutes)} 分钟 · ${esc(featured.r.portions)} 份</p>
    ${matchInfo(featured.e)}${btn('用料与做法','openRecipe',featured.r.id,'primary')}</div>
    <a class="featured-image" ${recipeLink(featured.r)} aria-label="查看${esc(featured.r.name)}的做法">${cover(featured.r)}</a></section>`
    : `<section class="card"><h1>今日推荐</h1><p>暂无菜谱</p>${btn('新增菜谱','addRecipe','','primary')}</section>`;
  const todayMenu = `<div class="section-heading"><h2>${menuDate()===date()?'今天的菜单':'当日菜单'}</h2>${btn('安排菜单','go','recipes','quiet')}</div>
    <section class="card menu-card">${menuControls()}${menu.map(r => {
      const cooked=(data.cooks||[]).filter(c=>c.day===menuDate()&&c.recipeId===r.id).length;
      return `<div class="list-item"><h3><a ${recipeLink(r)}>${esc(r.name)}</a></h3><span class="muted">${esc(r.minutes)} 分钟 · ${esc(r.portions)} 份${cooked?' · 已扣 '+cooked+' 锅用料':''}</span>
        <div class="toolbar">${btn(cooked?'再做一锅':'更新本锅用料','cook',r.id)}${btn('移除','plan',r.id,'quiet')}</div></div>`;
    }).join('') || empty('当日菜单待安排')}
    <div class="toolbar">${menu.length?btn('记下这顿饭','logMenu','','primary'):''}${menuRecipes(previousMenuDay()).some(r=>!dayMenu().includes(r.id))?btn('沿用前一天的菜','copyMenu'):''}</div></section>`;
  return `${banner}<div class="quick-grid">${shortcuts}</div>
    ${menu.length ? todayMenu : ''}
    <form class="home-search" id="home-search">${icon('search')}<input name="query" placeholder="搜索菜名或食材" aria-label="搜索菜名或食材"><button>搜索</button></form>
    ${others.length ? '<div class="section-heading"><h2>更多家常菜</h2>'+btn('全部菜谱','go','recipes','quiet')+'</div><div class="grid recipe-grid">'+others.slice(0,2).map(cardRecipe).join('')+'</div>' : ''}
    ${menu.length ? '' : todayMenu}
    <div class="home-bottom"><span>今天已记 ${data.logs.filter(l=>l.date===date()).length} 条饮食</span>${btn('记录一餐','addLog','','primary')}</div>`;
}

function memberCard(member) {
  const sex = String(member.sex || '').trim();
  const marker = sex === '男'
    ? '<circle cx="8" cy="12" r="4"/><path d="m11 9 5-5m-5 0h5v5"/>'
    : sex === '女' ? '<circle cx="10" cy="7.5" r="4"/><path d="M10 12v6m-3-3h6"/>' : '';
  const name = String(member.name || '未命名成员');
  const identity = [member.age && member.age + '岁', member.sex, member.activity].filter(Boolean).map(esc).join(' · ');
  const metrics = [['身高', member.height, 'cm'], ['体重', member.weight, 'kg'], ['饮食目标', member.goal, '']];
  const restrictions = [['过敏原', member.allergy], ['忌口', member.avoid]];
  return `<article class="card member-card">
    <div class="member-head">
      <span class="member-avatar" aria-hidden="true">${kitchenIcon('members')}
        ${marker ? '<svg class="gender-mark" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+marker+'</svg>' : ''}
      </span>
      <div class="member-identity"><h2>${esc(name)}</h2>${identity ? '<p>'+identity+'</p>' : ''}</div>
      <button class="member-edit" data-action="editMember" data-id="${esc(member.id)}" aria-label="编辑成员：${esc(name)}">编辑</button>
    </div>
    <dl class="member-metrics">${metrics.map(([label,value,unit]) =>
      `<div><dt>${label}</dt><dd>${esc(value || '未填')}${value && unit ? '<small>'+unit+'</small>' : ''}</dd></div>`).join('')}</dl>
    <dl class="member-diet">${restrictions.map(([label,raw]) => {
      const value = String(raw || '').trim();
      const marked = value && value !== '无' && value !== '未填写';
      return `<div><dt>${label}</dt><dd class="${marked ? 'member-mark' : ''}">${esc(value || '未填写')}</dd></div>`;
    }).join('')}</dl>
  </article>`;
}

function reportView() {
  const days = recentDays();
  const logs = data.logs.filter(l => days.includes(l.date));
  const expected = data.members.length * days.length * 4;
  const confirmed = data.confirmations.filter(c => days.includes(c.date) && data.members.some(m => m.name === c.member))
    .reduce((total,c) => total + ['breakfast','lunch','dinner','snack'].filter(k => ['已完整记录','未进食'].includes(c[k])).length, 0);
  return heading(names.report, days[0] + ' 至 ' + days[6]) + weeklyNutrition(days) +
    (expected ? `<details class="card family-week"><summary>全家七日记录 <span>${logs.length} 条</span></summary>
    <p>已确认 ${confirmed} / ${expected} 餐</p>
    <ol class="week-strip">${days.map(d => `<li><time datetime="${d}">${Number(d.slice(5,7))}/${Number(d.slice(8))}</time><strong>${logs.filter(l=>l.date===d).length}<small> 条</small></strong></li>`).join('')}</ol>
    </details>` : `<section class="card"><p>暂无家庭成员</p>${btn('添加成员','addMember','','primary')}</section>`);
}
let renderedDate='';
function inventoryResults() {
  return data.inventory.filter(i=>i.name.includes(search)).map(i=>`<article class="card"><div class="row"><h3>${esc(i.name)}</h3><span class="tag">${esc(i.location)}</span></div><p style="font-size:28px">${i.quantity} <small>${esc(i.unit)}</small></p><p class="muted">${esc(i.state||'状态未填')} · ${esc(i.basis||'数量依据未填')}</p><p>${i.expiry?'包装到期：'+esc(i.expiry):'到期日期未填写'}${i.expiry&&i.expiry<date()?' <span class="tag warn">日期已过，请人工检查</span>':''}</p><div class="toolbar">${btn('编辑','editInventory',i.id)}${btn('删除','deleteInventory',i.id,'quiet danger')}</div></article>`).join('')||empty('没有符合条件的食材');
}
function recipeResults() {
  const recipes=rankedRecipes(data.recipes.filter(r=>(r.name+' '+r.ingredients.map(i=>i.name).join(' ')).includes(search))).filter(({r,e})=>(filter!=='safe'||!e.hits.length)&&(filter!=='quick'||Number(r.minutes)<=20)&&(filter!=='mild'||/清淡/.test(r.flavor||'')));
  return recipes.map(cardRecipe).join('')||empty(data.recipes.length?'暂时没有匹配的菜谱'+btn('清除搜索和筛选','clearRecipeFilters','','quiet'):'暂无菜谱');
}
function render(){
 renderedDate=date();
 $('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});$('#nav').innerHTML=tabs.map(([p,n])=>btn(kitchenIcon(p)+'<span>'+n+'</span>','go',p,(page===p || (page==='detail' && p==='recipes'))?'active':'')).join('');let html='';
 if(page==='home'){html=homeView()}
 if(page==='detail'){html=recipeDetail(data.recipes.find(r=>r.id===detailId))}
 if(page==='inventory'){html=heading(names.inventory)+`<div class="toolbar"><input id="search" placeholder="搜索食材名称" value="${esc(search)}">${btn('添加食材','addInventory','','primary')}</div><div class="grid" id="search-results">${inventoryResults()}</div>`}
 if(page==='recipes'){html=heading(names.recipes)+menuControls()+`<div class="toolbar"><input id="search" placeholder="搜索菜名或食材" value="${esc(search)}">${btn('新增菜谱','addRecipe','','primary')}</div><div class="category-chips">${[['all','全部家常菜'],['quick','20分钟快手'],['mild','清淡一点'],['safe','避开已知忌口']].map(([v,t])=>'<button data-action="category" data-id="'+v+'" class="'+(filter===v?'selected':'')+'">'+t+'</button>').join('')}</div><div class="grid recipe-grid" id="search-results">${recipeResults()}</div><section class="card" style="margin-top:20px"><h2>${menuDate()===date()?'今日':esc(menuDate().slice(5))}菜单待购清单</h2><p>${esc(shoppingList())}</p></section>`}
 if(page==='logs'){html=journalView()}
 if(page==='report'){html=reportView()}
 if(page==='members'){html=heading('家庭与数据')+`<div class="grid member-list">${data.members.map(memberCard).join('')}</div><div class="toolbar">${btn('添加成员','addMember')}${btn(names.logs,'go','logs')}${btn('冰箱屏预览','go','screen')}${btn('补充食物成分','addFoodEntry')}</div><section class="card"><h2>备份与恢复</h2><p>数据保存在当前浏览器，换设备前请导出备份。</p><div class="toolbar">${btn('导出全部资料','export','','primary')}${btn('导入备份','import')}</div><input type="file" id="backup-file" class="file" accept="application/json,.json"></section>`}
 if(page==='screen'){html=heading('冰箱屏预览')+`<div class="screen"><h2>开饭手记 <small>${date()}</small></h2><div class="grid"><section><h3>今日菜单</h3>${menuRecipes(date()).map(r=>`<p>${esc(r.name)}</p>`).join('')||'<p>今日菜单待安排</p>'}</section><section><h3>家中食材</h3>${data.inventory.slice(0,5).map(i=>`<p>${esc(i.name)} ${i.quantity}${esc(i.unit)}</p>`).join('')||'<p>库存待补充</p>'}</section></div><hr><p>饮食记录 ${data.logs.filter(l=>l.date===date()).length} 条</p></div>`}
 $('#app').innerHTML=html; const title=$("#app > .page-title, #app > .back-link"); $("#page-heading").replaceChildren(...(title ? [title] : [])); document.body.dataset.page=page; $('#home-search')?.addEventListener('submit',e=>{e.preventDefault();const q=new FormData(e.target).get('query');page='recipes';filter='all';search=String(q||'');render();$('#app').scrollTo(0,0)});
 $('#search')?.addEventListener('input',e=>{search=e.target.value;$('#search-results').innerHTML=page==='recipes'?recipeResults():inventoryResults()});
 $('#journal-member')?.addEventListener('change',e=>{journalMember=e.target.value;render();$('#journal-member')?.focus({preventScroll:true});});
 $('#menu-date')?.addEventListener('change',e=>{if(e.target.value){selectedMenuDate=e.target.value===date()?'':e.target.value;render()}});
 $('#recipe-filter')?.addEventListener('change',e=>{filter=e.target.value;render()});
 $('#nutri-person')?.addEventListener('change',e=>{reportMemberId=e.target.value;render();$('#nutri-person').focus({preventScroll:true})});
 $('#ref-profile')?.addEventListener('change',e=>{
   const id=$('#nutri-person').value;
   const referenceOpen=e.target.closest('details')?.open;
   const showGroups=$('.intake-switch input[value="groups"]')?.checked;
   const standardsOpen=$('.intake-comparison')?.closest('details')?.open;
   const next={...data,members:data.members.map(m=>m.id===id?{...m,refProfile:e.target.value}:m)};
   if(save(next))data=next;
   render();
   if(referenceOpen) $('#ref-profile').closest('details').open=true;
   if(showGroups) $('.intake-switch input[value="groups"]').checked=true;
   if(standardsOpen) $('.intake-comparison').closest('details').open=true;
   $('#ref-profile').focus({preventScroll:true});
 });
 $('#backup-file')?.addEventListener('change',importBackup);
}
function field(name,label,value='',options=null,type='text'){if(options)return `<label>${label}<select name="${name}">${options.map(o=>`<option ${o===value?'selected':''} value="${esc(o)}">${esc(o)}</option>`).join('')}</select></label>`;return `<label>${label}${type==='textarea'?`<textarea name="${name}">${esc(value)}</textarea>`:`<input name="${name}" value="${esc(value)}" type="${type}" ${type==='number'?'min="0" step="any"':''}>`}</label>`}
let onSave=null, afterSave=null;
function modal(title,fields,fn,done=null){
  $('#dialog-title').textContent=title;$('#fields').innerHTML=fields;$('#form-error').textContent='';
  onSave=fn;afterSave=done;$('#modal').showModal();
}
$('#close').onclick=()=>$('#modal').close();
$('#form').onsubmit=e=>{
  e.preventDefault();
  try {
    const next=onSave(Object.fromEntries(new FormData(e.target)))||data;
    if(!save(next)) return;
    data=next;
    const done=afterSave;
    $('#modal').close();render();toast('已保存');
    if(done) done();
  } catch(err){$('#form-error').textContent=err.message;}
};
const requireText=(s,label)=>{if(!String(s||'').trim())throw Error('请填写'+label)};
const positive=(s,label)=>{if(!Number.isFinite(Number(s))||Number(s)<=0)throw Error(label+'需要大于0')};
function inventoryForm(id) {
  const item = data.inventory.find(i => i.id === id) || {};
  function choice(key, label, fallback, options) {
    const value = item[key] ?? fallback;
    return field(key, label, value, options.includes(value) ? options : [value, ...options]);
  }
  const fields = field('name','食材名称',item.name) + '<div class="quantity-unit">' +
    field('quantity','剩余数量',item.quantity,null,'number') + choice('unit','单位','克',['克','千克','毫升','升','个','袋','盒','瓶','份']) + '</div>' +
    '<details class="extra-fields"><summary>补充信息</summary>' +
    choice('location','储存位置','冷藏',['冷藏','冷冻','常温']) +
    choice('state','重量／状态','生重可食部',['生重可食部','生重含皮骨','熟重','带壳','液体','包装净含量','其他']) +
    choice('basis','数量依据','估算',['称重','数数','包装标示','估算']) + field('expiry','包装到期日期',item.expiry,null,'date') + '</details>';
  modal(id ? '编辑食材' : '添加食材', fields, v => {
    requireText(v.name,'名称');
    positive(v.quantity,'数量');
    v.quantity = Number(v.quantity);
    v.id = id || crypto.randomUUID();
    if (id) Object.assign(item,v);
    else data.inventory.push(v);
  });
}
const mealKinds = {recipe:'按菜谱做', takeout:'外卖'};
function mealKind(log) {
  return Object.hasOwn(mealKinds,log.mealKind) ? log.mealKind : log.recipeId ? 'recipe' : '';
}

const mealUnits = ['份','克','千克','毫升','个','碗','杯','袋','盒','瓶'];

function takeoutItemForm(item = {}) {
  const options=availableFoods().map(f=>`<option value="${esc(f.id)}" ${f.id===item.foodId?'selected':''}>${esc(f.name)}</option>`).join('');
  const needsWeight=item.foodId!=null && !['克','千克'].includes(item.unit);
  return `<section class="takeout-item"><div class="takeout-heading"><label>食物名称<input name="itemFood" value="${esc(item.food)}" placeholder="如：米饭"></label>
    <button type="button" data-remove-food class="quiet">移除</button></div>
    <div class="quantity-unit">${field('itemQuantity','实吃数量',item.quantity ?? 1,null,'number')}${field('itemUnit','单位',item.unit || '份',mealUnits)}</div>
    <details ${item.foodId!=null?'open':''}><summary>关联营养数据（选填）</summary>
    <label>成分库食物<select name="itemFoodId"><option value="">暂未关联</option>${options}</select></label>
    <div class="item-weight" ${needsWeight?'':'hidden'}>${field('itemWeight','这项食物的实吃可食部总重（克）',item.edibleWeight || '',null,'number')}</div></details></section>`;
}

function readTakeoutItems() {
  const rows=Array.from($('#takeout-rows').children);
  if (!rows.length) throw Error('请至少添加一项外卖食物');
  return rows.map((row,i)=>{
    const get=name=>row.querySelector('[name="'+name+'"]').value;
    const food=get('itemFood').trim(),quantity=Number(get('itemQuantity')),unit=get('itemUnit');
    requireText(food,'第'+(i+1)+'项食物名称');
    positive(quantity,'第'+(i+1)+'项实吃数量');
    const item={food,quantity,unit};
    const match=availableFoods().find(f=>String(f.id)===get('itemFoodId'));
    if (match) {
      item.foodId=match.id;
      if (!edibleGrams(quantity,unit) && get('itemWeight')) {
        positive(get('itemWeight'),'第'+(i+1)+'项可食部总重');item.edibleWeight=Number(get('itemWeight'));
      }
    }
    return item;
  });
}

let journalMember='';
function journalView() {
  const selected=data.members.find(m=>m.id===journalMember);
  const records=data.logs.filter(l=>!selected || l.member===selected.name);
  const days=new Map();
  for(const log of records) {
    if(!days.has(log.date)) days.set(log.date,[]);
    days.get(log.date).push(log);
  }
  const selector=data.members.length>1?`<select id="journal-member" aria-label="筛选饮食记录的成员"><option value="">全家成员</option>${data.members.map(m=>`<option value="${esc(m.id)}" ${m===selected?'selected':''}>${esc(m.name)}</option>`).join('')}</select>`:'';
  const slots=Object.values(mealSlots);
  const groups=[...days].sort(([a],[b])=>b.localeCompare(a)).map(([day,items])=>{
    items.sort((a,b)=>slots.indexOf(a.meal)-slots.indexOf(b.meal));
    return `<section class="card journal-day"><h2>${day===date()?'今天 · ':''}${esc(day)} <small>${items.length} 条</small></h2>${items.map(logEntry).join('')}</section>`;
  }).join('');
  return heading(names.logs)+`<div class="toolbar">${selector}${btn('记录一餐','addLog','','primary')}${btn('确认各餐是否记全','confirmDay')}</div>`+
    (groups||empty(selected?esc(selected.name)+'暂无饮食记录':'暂无饮食记录'));
}
function logEntry(log) {
  const multiple=Array.isArray(log.items);
  const foods=multiple ? '<ul class="takeout-summary">'+log.items.map(i=>`<li>${esc(i.food)} <span>${esc(i.quantity)} ${esc(i.unit)}</span></li>`).join('')+'</ul>' : '';
  return `<div class="list-item row"><div><h3>${multiple?'外卖 · '+log.items.length+' 项食物':esc(log.food)}</h3>
    ${multiple?'':'<p class="meal-source-label">'+(mealKinds[mealKind(log)] || '来源未注明')+'</p>'}
    <p>${esc(log.member)} · ${esc(log.meal)}${multiple?'':' · '+esc(log.quantity)+esc(log.unit)}</p>${foods}
    <small class="muted">${esc(log.basis)} ${esc(log.notes||'')}</small></div>
    <div>${btn('编辑','editLog',log.id,'quiet')}${btn('删除','deleteLog',log.id,'quiet danger')}</div></div>`;
}

function openIssueLog(id,index,focus,materialIndex) {
  const log=data.logs.find(l=>l.id===id);
  if(!log) return;
  logForm(null,log,materialIndex);
  if($('#repair-material')) {
    const controls=$('#form').elements;
    (controls.repairFood.value ? controls.repairGrams : controls.repairFood).focus();
    return;
  }
  const row=$('#takeout-fields').hidden ? null : $('#takeout-rows').children[index];
  const selectors=row ? {source:'[name=itemFoodId]',quantity:'[name=itemQuantity]',weight:'[name=itemWeight]'} :
    {source:'[name=source]',quantity:'[name=quantity]',weight:'[name=edibleWeight]',recipe:'[name=useCurrent]'};
  let target=(row||$('#form')).querySelector(selectors[focus]||'[name=source]');
  if(!target || target.closest('[hidden]')) target=(row||$('#form')).querySelector(row?'[name=itemQuantity]':'[name=source]');
  if(target.closest('details')) target.closest('details').open=true;
  target.focus();
}

function logForm(recipe, old = {}, materialIndex=-1) {
  const linked = recipe || data.recipes.find(r=>r.id===old.recipeId);
  const material=old.formula?.ingredients?.[materialIndex];
  let repair='';
  if(material) {
    const match=availableFoods().find(f=>f.id===material.foodId) || lookupIngredient(material.name);
    const grams=['生重含皮骨','带壳'].includes(material.state)?'':edibleGrams(material.quantity,material.unit);
    repair=`<fieldset id="repair-material"><legend>${esc(material.name)} · 本餐配方</legend>
      <label>对应食物<select name="repairFood"><option value="">请选择</option>${availableFoods().map(f=>`<option value="${esc(f.id)}" ${match===f?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label>
      ${field('repairGrams','整锅使用的可食部重量（克）',grams || '',null,'number')}</fieldset>`;
  }
  const initialKind = old.id ? mealKind(old) : recipe || data.recipes.length ? 'recipe' : 'takeout';
  const sources = Object.entries(mealKinds).map(([value,label])=>
    `<label><input type="radio" name="mealKind" value="${value}" ${value===initialKind?'checked':''}><span>${label}</span></label>`
  ).join('');
  const inputs = '<fieldset class="meal-kinds"><legend>这餐怎么吃</legend><div>'+sources+'</div></fieldset>'+
    field('date','日期',old.date || date(),null,'date')+
    '<div class="meal-context">'+field('member','食用者',old.member || (page==='report'?data.members.find(m=>m.id===$('#nutri-person')?.value)?.name:null) || (page==='logs'?data.members.find(m=>m.id===journalMember)?.name:null) || data.members[0]?.name,data.members.map(m=>m.name))+
    field('meal','餐次',old.meal || '晚餐',['早餐','午餐','晚餐','加餐'])+'</div>'+
    '<fieldset class="meal-fields" id="single-fields"><label><span id="meal-picker-title"></span><select name="source"></select></label>'+
    '<div id="meal-name">'+field('food','菜名或食物名称',old.food || linked?.name || '')+'</div>'+
    field('quantity','实吃数量',old.quantity ?? 1,null,'number')+
    field('unit','单位',old.unit || '份',['份','克','千克','毫升','个','袋','盒','瓶'])+
    '<div id="edible-field">'+field('edibleWeight','这次实吃的可食部总重（克）',old.edibleWeight || '',null,'number')+'</div>'+
    '<p class="note" id="weight-hint"></p>'+
    (old.formula ? '<div id="snapshot-field">'+field('useCurrent','菜谱版本','沿用当餐配方',['沿用当餐配方','用当前菜谱重新核算'])+'</div>' : '')+
    repair+'</fieldset><fieldset class="meal-fields" id="takeout-fields" hidden disabled><div id="takeout-rows"></div><button type="button" class="editor-add" id="add-takeout-food">＋ 添加食物</button></fieldset>'+
    '<details class="meal-extras" '+(old.notes?'open':'')+'><summary>数量依据与备注</summary>'+field('basis','数量依据',old.basis || '估算',['称重','数数','包装标示','估算'])+
    field('notes','备注',old.notes || '',null,'textarea')+'</details>';

  // A recipe snapshot remains usable after its original recipe disappears from a backup.
  const recipes = [...data.recipes];
  if (old.recipeId && !linked && old.formula) recipes.push({id:old.recipeId,name:old.food,...old.formula});
  modal(old.id?'编辑饮食记录':'记录一餐',inputs,v=>{
    if (!Object.hasOwn(mealKinds,v.mealKind)) throw Error('请选择这餐是按菜谱做的还是外卖');
    requireText(v.date,'日期');requireText(v.member,'食用者');
    if (v.mealKind==='takeout') {
      const items=readTakeoutItems();
      const record={id:old.id || crypto.randomUUID(),date:v.date,member:v.member,meal:v.meal,mealKind:'takeout',
        food:items.map(i=>i.food).join('、'),items,basis:v.basis,notes:v.notes};
      return {...data,logs:old.id?data.logs.map(l=>l.id===old.id?record:l):[...data.logs,record]};
    }
    const chosen = v.mealKind==='recipe' && recipes.find(r=>'r:'+r.id===v.source);
    const food = availableFoods().find(f=>'f:'+f.id===v.source);
    if (v.mealKind==='recipe' && !chosen && !food && v.source!=='side') throw Error('请选择家常菜谱或配餐食物');
    const name = chosen ? chosen.name : v.food.trim();
    requireText(v.date,'日期');requireText(v.member,'食用者');requireText(name,'食物名称');positive(v.quantity,'数量');
    const record = {fromMenu:old.fromMenu,id:old.id || crypto.randomUUID(),date:v.date,member:v.member,meal:v.meal,food:name,
      mealKind:v.mealKind,quantity:Number(v.quantity),unit:v.unit,basis:v.basis,notes:v.notes,recipeId:chosen?.id || null};
    if (chosen) record.formula = old.recipeId===chosen.id && old.formula && v.useCurrent!=='用当前菜谱重新核算' ?
      old.formula : recipeSnapshot(chosen);
    if(material && record.formula===old.formula) {
      const selected=availableFoods().find(f=>String(f.id)===v.repairFood);
      if(!selected) throw Error('请选择配方用料对应的食物');
      positive(v.repairGrams,'整锅可食部重量');
      record.formula={...old.formula,ingredients:old.formula.ingredients.map((it,i)=>i===materialIndex?
        {...it,foodId:selected.id,quantity:Number(v.repairGrams),unit:'克',state:'可食部'}:it)};
    }
    if (food) {
      record.foodId=food.id;
      if (!edibleGrams(v.quantity,v.unit) && v.edibleWeight) {
        positive(v.edibleWeight,'可食部总重');record.edibleWeight=Number(v.edibleWeight);
      }
    }
    return {...data,logs:old.id?data.logs.map(l=>l.id===old.id?record:l):[...data.logs,record]};
  });
  const controls=$('#form').elements;
  const option=(value,label)=>`<option value="${esc(value)}">${esc(label)}</option>`;
  const foodOptions='<optgroup label="食物成分库">'+availableFoods().map(f=>option('f:'+f.id,f.name)).join('')+'</optgroup>';
  const recipeOptions=option('','请选择菜谱或配餐')+'<optgroup label="家常菜谱">'+recipes.map(r=>option('r:'+r.id,r.name)).join('')+'</optgroup>'+option('side','其他配餐食物（自行填写）');
  const draftKeys=['source','food','quantity','unit','edibleWeight'];
  const drafts={};
  let currentKind=initialKind;
  let selectedFoodName='';
  function showBasis() {
    const single=controls.source.value.startsWith('f:');
    const byRecipe=controls.source.value.startsWith('r:');
    $('#meal-name').hidden=byRecipe;
    controls.food.readOnly=currentKind==='recipe' && single;
    $('#edible-field').hidden=!single || ['克','千克'].includes(controls.unit.value);
    if ($('#snapshot-field')) $('#snapshot-field').hidden=!byRecipe || controls.source.value!=='r:'+old.recipeId;
    if(material) {
      const panel=$('#repair-material');
      panel.hidden=panel.disabled=!byRecipe || controls.source.value!=='r:'+old.recipeId || controls.useCurrent.value==='用当前菜谱重新核算';
    }
    const hint=$('#weight-hint');
    hint.hidden=!(byRecipe && ['克','千克'].includes(controls.unit.value));
    hint.textContent=hint.hidden?'':'按重量分餐需填写菜谱的整锅成品净重。';
  }
  function showKind(kind,draft) {
    currentKind=kind;
    const takeout=kind==='takeout';
    $('#takeout-fields').hidden=$('#takeout-fields').disabled=!takeout;
    $('#single-fields').hidden=$('#single-fields').disabled=takeout;
    $('#meal-picker-title').textContent=kind==='recipe'?'菜谱或配餐食物':'关联成分库食物（选填）';
    controls.source.innerHTML=(kind==='recipe'?recipeOptions:option('','自行填写'))+foodOptions;
    for (const key of draftKeys) controls[key].value=draft[key] ?? '';
    if (controls.source.selectedIndex<0) controls.source.value='';
    selectedFoodName=controls.source.value.startsWith('f:')?controls.source.selectedOptions[0].textContent:'';
    showBasis();
  }
  const start={source:(linked || old.recipeId) ? 'r:'+(linked?.id || old.recipeId) : old.foodId?'f:'+old.foodId:old.id && initialKind==='recipe'?'side':'',
    food:old.food || linked?.name || '',quantity:old.quantity ?? 1,unit:old.unit || '份',edibleWeight:old.edibleWeight || ''};
  const rows=$('#takeout-rows');
  const oldTakeout=old.id && initialKind!=='recipe';
  rows.innerHTML=(oldTakeout ? old.items || [old] : [{}]).map(takeoutItemForm).join('');
  $('#add-takeout-food').onclick=()=>{
    rows.insertAdjacentHTML('beforeend',takeoutItemForm());
    rows.lastElementChild.querySelector('input').focus();
  };
  rows.onclick=e=>{
    const button=e.target.closest('[data-remove-food]');
    if(button) {
      const row=button.closest('.takeout-item');
      const next=row.nextElementSibling || row.previousElementSibling;
      row.remove();
      (next?.querySelector('input') || $('#add-takeout-food')).focus();
    }
  };
  rows.onchange=e=>{
    const row=e.target.closest('.takeout-item');
    const select=row.querySelector('[name=itemFoodId]');
    const unit=row.querySelector('[name=itemUnit]').value;
    row.querySelector('.item-weight').hidden=!select.value || ['克','千克'].includes(unit);
    const name=row.querySelector('[name=itemFood]');
    if(e.target===select && select.value && !name.value.trim()) name.value=select.selectedOptions[0].textContent;
  };
  showKind(initialKind,start);
  if(material) controls.useCurrent.onchange=showBasis;
  for (const input of $('#form').querySelectorAll('[name="mealKind"]')) input.onchange=()=>{
    const previous=Object.fromEntries(draftKeys.map(k=>[k,controls[k].value]));
    drafts[currentKind]=previous;
    const next=input.value;
    const fresh={source:'',food:'',quantity:1,unit:'份',edibleWeight:''};
    const firstLegacy=!currentKind ? {...previous,source:previous.source || (next==='recipe'?'side':'')} : null;
    showKind(next,drafts[next] || firstLegacy || fresh);
    $('#form-error').textContent='';
  };
  controls.source.onchange=()=>{
    const value=controls.source.value;
    if(value && value!=='side') {
      if(currentKind!=='takeout' || !controls.food.value.trim() || controls.food.value===selectedFoodName) controls.food.value=controls.source.selectedOptions[0].textContent;
      controls.unit.value=value.startsWith('f:')?'克':'份';
      controls.quantity.value=value.startsWith('f:')?'':'1';
    }
    selectedFoodName=value.startsWith('f:')?controls.source.selectedOptions[0].textContent:'';
    controls.edibleWeight.value='';showBasis();
  };
  controls.unit.onchange=showBasis;
}

const editor = $('#recipe-editor');
const editorForm = $('#recipe-editor-form');
let editingRecipe;
const catalogOptions = document.createElement('datalist');
catalogOptions.id = 'known-foods';

document.body.append(catalogOptions);
let draftPhoto = '';
let photoRevision = 0;

function updatePhotoPreview() {
  $('#photo-preview').innerHTML = cover({id:editingRecipe?.id, name:editingRecipe?.name, photo:draftPhoto}, false);
  $('#choose-photo').textContent = draftPhoto ? '更换照片' : '选择照片';
  $('#clear-photo').hidden = !draftPhoto;
}

async function preparePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, 960 / Math.max(img.naturalWidth,img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    return canvas.toDataURL('image/jpeg',0.76);
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('#choose-photo').onclick = () => $('#photo-file').click();
$('#clear-photo').onclick = () => {
  ++photoRevision;
  draftPhoto = '';
  $('#editor-error').textContent = '';
  editorForm.querySelector('[type=submit]').disabled = false;
  updatePhotoPreview();
};
$('#photo-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const revision = ++photoRevision;
  const submit = editorForm.querySelector('[type=submit]');
  submit.disabled = true;
  $('#editor-error').textContent = '正在处理照片…';
  try {
    const photo = await preparePhoto(file);
    if (revision !== photoRevision) return;
    draftPhoto = photo;
    updatePhotoPreview();
    $('#editor-error').textContent = '';
  } catch {
    if (revision === photoRevision) $('#editor-error').textContent = '无法读取照片，请选择 JPG、PNG 或 WebP 图片。';
  } finally {
    if (revision === photoRevision) submit.disabled = false;
  }
};

function recipeSteps(recipe) {
  if (Array.isArray(recipe.steps)) return recipe.steps.map(String);
  return String(recipe.steps || '').split(/[；;。\n]+/).map(s => s.trim()).filter(Boolean);
}

function showEditorPanel(panel) {
  for (const button of editor.querySelectorAll('[data-panel]')) {
    const active = button.dataset.panel === panel;
    button.setAttribute('aria-pressed', String(active));
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
  }
  editor.querySelector('.editor-content').scrollTop = 0;
}

function ingredientRow(item = {}, index = -1, kind = ingredientType(item)) {
  const label = ingredientTypes[kind]+'名称';
  return `<div class="ingredient-row" data-original="${index}">
    <input aria-label="${label}" list="known-foods" placeholder="${label}" value="${esc(item.name)}" required>
    <input aria-label="用量" type="number" step="any" min="0" inputmode="decimal" value="${esc(item.quantity)}" required>
    <input aria-label="单位" placeholder="克" value="${esc(item.unit)}" required>
    <select class="ingredient-action" aria-label="用料操作"><option value="">操作</option>
      <option value="move">移至${kind==='food'?'调味料':'食材'}</option><option value="delete">删除此项</option></select>
    ${['带壳','生重含皮骨'].includes(item.state)?'<label class="net-weight"><input type="checkbox">已改填去壳去骨净重</label>':''}</div>`;
}

function editMaterialGroups(recipe) {
  return Object.entries(ingredientTypes).map(([kind,label])=>{
    const rows=(recipe.ingredients || []).map((item,index)=>ingredientType(item)===kind?ingredientRow(item,index,kind):'').join('');
    return `<section class="edit-materials" data-kind="${kind}"><h3>${label}</h3>
      <div class="ingredient-head" aria-hidden="true"><span>名称</span><span>用量</span><span>单位</span></div>
      <div class="material-rows">${rows}</div><button type="button" class="editor-add" data-add="ingredient">＋ 添加${label}</button></section>`;
  }).join('');
}

editor.addEventListener('change',event=>{
  const action=event.target;
  if (!action.matches('.ingredient-action') || !action.value) return;
  const row=action.closest('.ingredient-row'), section=row.closest('.edit-materials');
  if (action.value==='delete') {
    const next=row.nextElementSibling || row.previousElementSibling;
    row.remove();
    (next?.querySelector('input') || section.querySelector('[data-add]')).focus();
    return;
  }
  const kind=section.dataset.kind==='food'?'seasoning':'food';
  editor.querySelector(`.edit-materials[data-kind="${kind}"] .material-rows`).append(row);
  const name=row.querySelector('input');
  name.placeholder=ingredientTypes[kind]+'名称';
  name.setAttribute('aria-label',name.placeholder);
  action.options[1].textContent='移至'+ingredientTypes[section.dataset.kind];
  action.value='';
  name.focus();
});

function stepRow(text = '') {
  return `<div class="step-row"><div class="step-heading"><label>步骤 <span></span></label>
    <button class="editor-remove" type="button" data-remove aria-label="删除此步骤">×</button></div>
    <textarea rows="1" placeholder="写下这一步的做法" required>${esc(text)}</textarea></div>`;
}

// Older browsers need an explicit height when the steps panel wraps onto more lines.
if (!CSS.supports('field-sizing', 'content')) {
  const stepList = $('#step-rows');
  function fitStep(input) {
    if (!input.clientWidth) return;
    const borders = input.offsetHeight - input.clientHeight;
    input.style.height = 'auto';
    input.style.height = (input.scrollHeight + borders) + 'px';
  }
  stepList.addEventListener('input', event => fitStep(event.target));
  let previousWidth;
  new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    if (width === previousWidth) return;
    previousWidth = width;
    if (width) stepList.querySelectorAll('textarea').forEach(fitStep);
  }).observe(stepList);
}

function numberSteps() {
  editor.querySelectorAll('.step-row').forEach((row,index) => {
    const controlId = 'recipe-step-' + (index + 1);
    row.querySelector('label').htmlFor = controlId;
    row.querySelector('label span').textContent = index + 1;
    row.querySelector('textarea').id = controlId;
  });
}

function recipeForm(id) {
  catalogOptions.innerHTML = availableFoods().map(f=>'<option value="'+esc(f.name)+'"></option>').join('');
  editingRecipe = data.recipes.find(r => r.id === id);
  const recipe = editingRecipe || {};
  ++photoRevision;
  draftPhoto = recipe.photo || '';
  $('#photo-file').value = '';
  editorForm.querySelector('[type=submit]').disabled = false;
  updatePhotoPreview();
  $('#editor-title').textContent = id ? '编辑菜谱' : '新增菜谱';
  editor.querySelector('.editor-emblem').innerHTML = kitchenIcon('recipes');
  for (const [key, fallback] of Object.entries({name:'',portions:2,minutes:15,equipment:'炒锅',flavor:''})) {
    editorForm.elements.namedItem(key).value = recipe[key] ?? fallback;
  }
  $('#material-groups').innerHTML = editMaterialGroups(recipe);
  $('#step-rows').innerHTML = recipeSteps(recipe).map(stepRow).join('') || stepRow();
  editorForm.elements.cookedGrams.value = recipe.cookedGrams || '';
  numberSteps();
  $('#editor-error').textContent = '';
  showEditorPanel('basic');
  editor.showModal();
}

editor.querySelector('.editor-close').onclick = () => editor.close();
editor.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.panel) showEditorPanel(button.dataset.panel);
  if (button.dataset.add) {
    const ingredient = button.dataset.add === 'ingredient';
    const section = button.closest('.edit-materials');
    const list = ingredient ? section.querySelector('.material-rows') : $('#step-rows');
    list.insertAdjacentHTML('beforeend', ingredient ? ingredientRow({},-1,section.dataset.kind) : stepRow());
    if (!ingredient) numberSteps();
    list.lastElementChild.querySelector('input,textarea').focus();
  }
  if (button.hasAttribute('data-remove')) {
    const row = button.closest('.ingredient-row,.step-row');
    const target = row.nextElementSibling || row.previousElementSibling;
    const add = row.parentElement.nextElementSibling;
    row.remove();
    numberSteps();
    (target?.querySelector('input,textarea') || add).focus();
  }
});

function editorError(panel, control, message) {
  showEditorPanel(panel);
  $('#editor-error').textContent = message;
  control.focus();
}

editorForm.onsubmit = event => {
  event.preventDefault();
  if (editorForm.querySelector('[type=submit]').disabled) return;
  const fields = editorForm.elements;
  for (const [key,label] of [['name','菜名'],['portions','整锅份数'],['minutes','制作耗时']]) {
    const input = fields.namedItem(key);
    if (!input.value.trim()) return editorError('basic',input,'请填写' + label);
    if (key !== 'name' && !(input.valueAsNumber > 0)) return editorError('basic',input,label + '须大于零');
  }
  const rows = Array.from(editor.querySelectorAll('.ingredient-row'));
  if (!rows.length) return editorError('ingredients',editor.querySelector('[data-add="ingredient"]'),'请添加至少一项用料');
  const ingredients = [];
  for (const [index,row] of rows.entries()) {
    const [name,quantity,unit] = row.querySelectorAll('input');
    const prefix = '第' + (index + 1) + '项用料';
    if (!name.value.trim()) return editorError('ingredients',name,prefix + '缺少名称');
    if (!(quantity.valueAsNumber > 0)) return editorError('ingredients',quantity,prefix + '的用量须大于零');
    if (!unit.value.trim()) return editorError('ingredients',unit,prefix + '缺少单位');
    const original = editingRecipe?.ingredients[row.dataset.original];
    ingredients.push({...original, kind:row.closest('.edit-materials').dataset.kind, state:row.querySelector('[type=checkbox]')?.checked ? '生重可食部' : original?.state ?? '待核对', basis:original?.basis ?? '估算',
      name:name.value.trim(), quantity:quantity.valueAsNumber, unit:unit.value.trim()});
  }
  const steps = [];
  for (const input of editor.querySelectorAll('.step-row textarea')) {
    if (!input.value.trim()) return editorError('steps',input,'请填写步骤 ' + (steps.length + 1));
    steps.push(input.value.trim());
  }
  if (!steps.length) return editorError('steps',editor.querySelector('[data-add="step"]'),'请添加至少一个步骤');
  const oldSteps = editingRecipe ? recipeSteps(editingRecipe) : [];
  const sameSteps = steps.length === oldSteps.length && steps.every((text,i) => text === oldSteps[i]);
  const recipe = {...editingRecipe, id:editingRecipe?.id || crypto.randomUUID(), name:fields.name.value.trim(),
    portions:fields.portions.valueAsNumber, minutes:fields.minutes.valueAsNumber,
    equipment:fields.equipment.value.trim(), flavor:fields.flavor.value.trim(), ingredients,
    steps:sameSteps ? editingRecipe.steps : steps};
  if (fields.cookedGrams.value) {
    if (!(fields.cookedGrams.valueAsNumber>0)) return editorError('ingredients',fields.cookedGrams,'成品净重须大于零');
    recipe.cookedGrams = fields.cookedGrams.valueAsNumber;
  } else delete recipe.cookedGrams;
  if (draftPhoto) recipe.photo = draftPhoto;
  else delete recipe.photo;
  const recipes = editingRecipe ? data.recipes.map(r => r.id === recipe.id ? recipe : r) : [...data.recipes,recipe];
  const next = {...data,recipes};
  if (save(next)) {
    data = next;
    editor.close();
    render();
    toast('菜谱已保存');
  }
};
function memberForm(id,done=null) {
  const m=data.members.find(x=>x.id===id)||{};
  const fields=field('name','昵称',m.name)+'<details class="extra-fields" '+(id?'open':'')+'><summary>个人资料与饮食偏好（选填）</summary>'+
    field('age','年龄',m.age,null,'number')+field('sex','性别',m.sex||'暂不填写',['男','女','暂不填写'])+
    field('height','身高（厘米）',m.height,null,'number')+field('weight','体重（千克）',m.weight,null,'number')+
    field('activity','活动水平',m.activity||'不确定',['轻体力','中体力','重体力','不确定'])+
    field('goal','饮食目标',m.goal)+field('allergy','过敏原',m.allergy)+field('avoid','忌口（多个以顿号分隔）',m.avoid)+'</details>';
  modal(id?'编辑家庭成员':'添加家庭成员',fields,v=>{
    v.name=v.name.trim();requireText(v.name,'昵称');if(v.age) positive(v.age,'年龄');
    if(data.members.some(x=>x.id!==id&&x.name===v.name))throw Error('昵称已存在');
    const updated={...m,...v,id:id||crypto.randomUUID()};
    const next={...data,members:id?data.members.map(x=>x.id===id?updated:x):[...data.members,updated]};
    if(id && m.name!==v.name) {
      next.logs=data.logs.map(l=>l.member===m.name?{...l,member:v.name}:l);
      next.confirmations=data.confirmations.map(c=>c.member===m.name?{...c,member:v.name}:c);
    }
    return next;
  },done);
}
function startMeal(recipe) {
  const open=()=>logForm(recipe);
  if(data.members.length) open(); else memberForm(null,open);
}
function confirmForm() {
  const statuses=['漏记','已完整记录','未进食'];
  const member=data.members.find(m=>m.id===reportMemberId) || data.members[0];
  if (!member) {toast('请先添加家庭成员');return;}
  modal('确认一天的记录',field('date','日期',date(),null,'date')+
    field('member','家庭成员',member.name,data.members.map(m=>m.name))+
    Object.entries(mealSlots).map(([key,name])=>field(key,name,'漏记',statuses)).join(''),v=>{
      requireText(v.date,'日期');requireText(v.member,'成员');
      for (const [key,name] of Object.entries(mealSlots)) {
        const hasLog=data.logs.some(l=>l.member===v.member && l.date===v.date && l.meal===name);
        if (v[key]==='已完整记录' && !hasLog) throw Error(name+'还没有饮食记录');
        if (v[key]==='未进食' && hasLog) throw Error(name+'已有饮食记录，请核对');
      }
      return {...data,confirmations:[...data.confirmations.filter(c=>!(c.date===v.date&&c.member===v.member)),v]};
    });
  const fields=$('#form').elements;
  function fillDay() {
    const record=data.confirmations.find(c=>c.member===fields.member.value && c.date===fields.date.value);
    for (const key of Object.keys(mealSlots)) fields[key].value=record?.[key] || '漏记';
  }
  fields.member.onchange=fillDay;fields.date.onchange=fillDay;fillDay();
}
function download(){const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify({version:1,data},null,2)],{type:'application/json'}));a.href=u;a.download='开饭手记-备份-'+date()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
async function importBackup(e){try{const b=JSON.parse(await e.target.files[0].text());if(b.version!==1||!b.data||!['members','inventory','recipes','logs','confirmations','plan'].every(k=>Array.isArray(b.data[k])))throw Error('文件格式不正确');if(b.data.extraFoods!==undefined && (!Array.isArray(b.data.extraFoods)||b.data.extraFoods.some(f=>!f||typeof f.id!=='string'||typeof f.name!=='string'||!Array.isArray(f.aliases)||!Array.isArray(f.values)||f.values.length!==7||f.values.some(v=>v!==null&&(!Number.isFinite(v)||v<0)))))throw Error('自定义食物成分无效');for(const r of b.data.recipes)if(!r.id||typeof r.name!=='string'||!Array.isArray(r.ingredients))throw Error('菜谱数据不正确');for(const l of b.data.logs)if(typeof l.date!=='string'||typeof l.food!=='string'||(l.items!==undefined&&(!Array.isArray(l.items)||!l.items.length||l.items.some(i=>!i||typeof i.food!=='string'||typeof i.unit!=='string'||!Number.isFinite(i.quantity)||i.quantity<=0))))throw Error('饮食记录不正确');b.data=migrateMenus(b.data);if(confirm('导入将替换当前资料，是否继续？建议先导出备份。')){if(!save(b.data))return;data=b.data;render();toast('备份已恢复')}}catch(err){alert('未导入：'+err.message)}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const id=b.dataset.id;switch(b.dataset.action){case'viewSteps':$('#recipe-method').focus({preventScroll:true});$('#recipe-method').scrollIntoView({block:'start'});break;case'openRecipe':if(b.tagName==='A'){if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault()}openRecipe(id);break;case'backRecipe':if(history.state?.fromList)history.back();else go('recipes');break;case'go':go(id);break;case'clearRecipeFilters':search='';filter='all';render();$('#search')?.focus();break;case'category':filter=id;render();break;case'addInventory':inventoryForm();break;case'editInventory':inventoryForm(id);break;case'deleteInventory':if(confirm('删除这批食材？')){data.inventory=data.inventory.filter(x=>x.id!==id);save();render()}break;case'plan':changeMenu(dayMenu().includes(id)?dayMenu().filter(x=>x!==id):[...dayMenu(),id]);break;
case'copyMenu':changeMenu([...dayMenu(),...menuRecipes(previousMenuDay()).map(r=>r.id)]);break;
case'diners':dinerForm();break;
case'logMenu':logMenuForm();break;
case'cook':cookForm(id);break;
case'fixLog':openIssueLog(id,Number(b.dataset.item),b.dataset.focus,Number(b.dataset.material));break;
case'addFoodEntry':addFoodEntry();break;case'editLog':logForm(null,data.logs.find(l=>l.id===id));break;case'addLog':startMeal();break;case'logRecipe':startMeal(data.recipes.find(x=>x.id===id));break;case'deleteLog':if(confirm('删除这条饮食记录？')){data.logs=data.logs.filter(l=>l.id!==id);save();render()}break;case'addRecipe':recipeForm();break;case'editRecipe':recipeForm(id);break;case'editMember':memberForm(id);break;case'addMember':memberForm();break;case'confirmDay':confirmForm();break;case'export':download();break;case'import':$('#backup-file').click();break}});
if (!data.menus) { data=migrateMenus(data); if(Object.keys(data.menus).length) save(data); }
restoreRoute();
function refreshDay() {
  if (!document.hidden && renderedDate!==date() && !document.querySelector('dialog[open]')) render();
}
document.addEventListener('visibilitychange',refreshDay);
window.addEventListener('focus',refreshDay);
setInterval(refreshDay,60000);

// iOS can shrink only the visual viewport while Android can resize the layout itself.
function keepFieldVisible() {
  const field=document.activeElement, view=window.visualViewport, root=document.documentElement;
  const editing=field?.matches('textarea, input:not([type=radio]):not([type=checkbox]):not([type=file]), select') &&
    matchMedia('(max-width:850px), (pointer:coarse)').matches;
  const overlay=editing && view && Math.abs(view.scale-1)<0.02 && root.clientHeight-view.height>80;
  root.toggleAttribute('data-keyboard-overlay',Boolean(overlay));
  if (overlay) {
    root.style.setProperty('--keyboard-top',view.offsetTop+'px');
    root.style.setProperty('--keyboard-height',view.height+'px');
    root.style.setProperty('--keyboard-bottom',(view.offsetTop+view.height)+'px');
  }
  if (!editing || (view && Math.abs(view.scale-1)>0.02)) return;
  const area=field.closest('#fields, .editor-content, #app');
  if (!area) return;
  const box=area.getBoundingClientRect(), bounds=field.getBoundingClientRect();
  const top=Math.max(box.top,view?.offsetTop || 0)+6;
  const bottom=Math.min(box.bottom,view ? view.offsetTop+view.height : innerHeight)-6;
  if (bottom<=top) return;
  if (bounds.top<top || (bounds.bottom>bottom && bounds.height>bottom-top)) area.scrollTop+=bounds.top-top;
  else if (bounds.bottom>bottom) area.scrollTop+=bounds.bottom-bottom;
}
let fieldFrame=0;
function scheduleFieldCheck() {
  cancelAnimationFrame(fieldFrame);
  fieldFrame=requestAnimationFrame(keepFieldVisible);
}
document.addEventListener('focusin',scheduleFieldCheck);
document.addEventListener('focusout',scheduleFieldCheck);
window.addEventListener('resize',scheduleFieldCheck);
window.visualViewport?.addEventListener('resize',scheduleFieldCheck);
window.visualViewport?.addEventListener('scroll',scheduleFieldCheck);
