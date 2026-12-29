const $=id=>document.getElementById(id);
const el=(t,x,c)=>{const n=document.createElement(t);if(x)n.textContent=x;if(c)n.className=c;return n;};
let user=null,stops=[],currentPartyId=null,partyData=null,isDM=false;
let mapScale=1,mapX=0,mapY=0,panning=false;window.mapScale=1;window.mapX=0;window.mapY=0;
let tokens={},board=null;
const avatarCache={};
async function loadAvatar(uid){
  if(avatarCache[uid]!==undefined)return avatarCache[uid];
  try{const snap=await api.getAvatar(uid);avatarCache[uid]=snap||'';return avatarCache[uid];}
  catch{avatarCache[uid]='';return '';}
}
const say=t=>{$('msg').textContent=t;};
const btn=(text,act,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=async()=>{b.disabled=true;try{await act(b);}catch(e){console.error(e);say('انجام نشد.');}b.disabled=false;};return b;};
const showLobby=id=>{$('vtt').hidden=true;$('lobbyWrap').hidden=false;['home','create','join'].forEach(v=>$(v).hidden=v!==id);};
const rows=(box,list,empty,draw)=>{box.replaceChildren(...(list.length?list.map(draw):[el('p',empty)]));};
function route(){
  stops.forEach(s=>s&&s());stops=[];say('');
  const h=location.hash.slice(1);
  if(!user){showLobby('');return say('اول از سایت وارد حساب شو.');}
  if(h==='create')return showLobby('create');
  if(h==='join')return showLobby('join');
  if(h.startsWith('p='))return openVTT(h.slice(2));
  showLobby('home');
  const friend=h.startsWith('invite=')?h.slice(7):'';
  $('homeTitle').textContent=friend?'دوستت رو به کدوم Party دعوت کنم؟':'Partyهای من';
  stops.push(api.watchParties(l=>rows($('mine'),l,'هنوز عضو Partyای نیستی.',p=>{
    const d=el('div','','row');
    d.append(el('b',p.name),friend?btn('دعوت',async b=>{await api.invite(p.id,friend,p.name);b.textContent='فرستاده شد ✓';}):btn('ورود',()=>{location.hash='p='+p.id;}));
    return d;
  })));
  stops.push(api.watchInvites(l=>rows($('invites'),friend?[]:l,friend?'':'دعوتی نداری.',i=>{
    const d=el('div','','row');
    d.append(el('b',i.name+' — از '+i.from),btn('قبول',async()=>{await api.accept(i.id);location.hash='p='+i.id;}),btn('رد',()=>api.decline(i.id)));
    return d;
  })));
}
function openVTT(id){
  currentPartyId=id;$('lobbyWrap').hidden=true;$('vtt').hidden=false;
  $('vttTitle').textContent='در حال ورود…';$('memberList').replaceChildren();$('tokensLayer').replaceChildren();
  $('mapImg').hidden=true;$('gridOverlay').hidden=true;$('emptyMap').hidden=false;
  mapScale=1;mapX=0;mapY=0;applyMapTransform();
  stops.push(api.watchParty(id,p=>{
    partyData=p;if(!p){say('Party پیدا نشد.');return;}
    isDM=p.dm===user.uid;window.isDM=isDM;window.currentPartyId=id;
    $('vttTitle').textContent=p.name+(isDM?' (DM)':'');
    $('btnAddToken').hidden=!isDM;if(window.PartyFog)window.PartyFog.setDM(isDM);$('btnMapUpload').style.display=isDM?'inline-flex':'none';$('btnMapUpload').hidden=!isDM;
    const members=Object.entries(p.names||{});
    $('memberCount').textContent='('+members.length+')';
    rows($('memberList'),members,'',([uid,name])=>{
      const d=el('div','','member');
      const img=el('img');img.alt='';loadAvatar(uid).then(src=>{if(src)img.src=src;});
      const info=el('div','','info');info.append(el('b',name),el('span',uid===p.dm?'DM':'بازیکن','role'));
      d.append(img,info);return d;
    });
  }));
  stops.push(api.watchBoard(id,b=>{
    board=b;window.board=b;
    if(b&&b.img){
      const img=$('mapImg');img.src=b.img;img.hidden=false;$('emptyMap').hidden=true;
      $('gridOverlay').hidden=!b.grid;
      if(b.cell)$('gridOverlay').style.backgroundSize=b.cell+'px '+b.cell+'px';
      if(img.complete){/*ok*/}else img.onload=()=>{if(window.PartyFog)window.PartyFog.onBoard(b);};
    } else {
      $('mapImg').hidden=true;$('emptyMap').hidden=false;$('gridOverlay').hidden=true;
    }
    if(window.PartyFog)window.PartyFog.onBoard(b);}));
  stops.push(api.watchTokens(id,list=>{
    tokens={};list.forEach(t=>tokens[t.id]=t);
    renderTokens();
  }));
  stops.push(api.watchChat(id,msgs=>{
    const log=$('chatLog');log.replaceChildren(...msgs.map(m=>{
      const d=el('div');d.innerHTML='<b>'+escapeHtml(m.name)+'</b>: '+escapeHtml(m.text);return d;
    }));
    log.scrollTop=log.scrollHeight;
  }));
  ensureMyToken(id);
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&','<':'<','>':'>','"':'"',"'":'&#39;'}[c]));}
function applyMapTransform(){window.mapScale=mapScale;window.mapX=mapX;window.mapY=mapY;$('mapStage').style.transform=`translate(${mapX}px,${mapY}px) scale(${mapScale})`;}
function renderTokens(){
  const layer=$('tokensLayer');
  const keep=new Set();
  Object.values(tokens).forEach(t=>{
    keep.add(t.id);
    let node=layer.querySelector('[data-id="'+t.id+'"]');
    if(!node){
      node=el('div','','token');node.dataset.id=t.id;
      const lab=el('span','','label');node.append(lab);
      layer.append(node);
      setupTokenDrag(node);
    }
    node.style.left=(t.x||0)+'px';node.style.top=(t.y||0)+'px';
    if(t.img)node.style.backgroundImage=`url(${t.img})`;
    else node.style.backgroundImage='';
    node.querySelector('.label').textContent=t.name||'';
    node.classList.toggle('mine',t.owner===user.uid);
    node.classList.toggle('locked',!!t.locked);if(window.PartyFog)window.PartyFog.hideTokenIfFog(node,t);
  });
  [...layer.children].forEach(n=>{if(!keep.has(n.dataset.id))n.remove();});
}
function setupTokenDrag(node){
  let dragging=false,moved=false,start={},orig={},tid=null;
  const onDown=e=>{
    const t=tokens[node.dataset.id];if(!t||t.locked)return;
    if(!(isDM||t.owner===user.uid))return;
    dragging=true;moved=false;tid=node.dataset.id;
    const pt=e.touches?e.touches[0]:e;start={x:pt.clientX,y:pt.clientY};orig={x:t.x||100,y:t.y||100};e.preventDefault();
  };
  const onMove=e=>{if(!dragging)return;const pt=e.touches?e.touches[0]:e;
    const dx=pt.clientX-start.x,dy=pt.clientY-start.y;
    if(Math.abs(dx)>4||Math.abs(dy)>4)moved=true;
    node.style.left=(orig.x+dx/mapScale)+'px';
    node.style.top=(orig.y+dy/mapScale)+'px';};
  const onUp=async()=>{
    if(!dragging||!tid)return;dragging=false;
    if(moved){const x=parseFloat(node.style.left)||0,y=parseFloat(node.style.top)||0;
      try{await api.moveToken(currentPartyId,tid,x,y);}catch(err){console.error(err);}}
    tid=null;
  };
  node.addEventListener('mousedown',onDown);node.addEventListener('touchstart',onDown,{passive:false});
  window.addEventListener('mousemove',onMove);window.addEventListener('touchmove',onMove,{passive:false});
  window.addEventListener('mouseup',onUp);window.addEventListener('touchend',onUp);
  node.addEventListener('contextmenu',e=>{e.preventDefault();showTokenMenu(node,e.clientX,e.clientY);});
  node.addEventListener('dblclick',e=>{showTokenMenu(node,e.clientX,e.clientY);});
}
function showTokenMenu(node,x,y){
  const t=tokens[node.dataset.id];if(!t)return;
  if(!(isDM||t.owner===user.uid))return;
  const m=$('tokenMenu');m.hidden=false;m.style.left=Math.min(x,innerWidth-160)+'px';m.style.top=Math.min(y,innerHeight-120)+'px';
  m.dataset.tid=node.dataset.id;
}
function hideTokenMenu(){$('tokenMenu').hidden=true;}
$('btnBack').onclick=()=>{location.hash='';};
$('btnLeave').onclick=async()=>{if(!confirm('از Party خارج شی؟'))return;await api.leave(currentPartyId);location.hash='';};
$('btnCopyInvite').onclick=()=>{const url=location.origin+location.pathname+'#invite='+user.uid;navigator.clipboard.writeText(url).then(()=>alert('لینک دعوت کپی شد'));};
$('burgerSide').onclick=()=>$('sidePanel').classList.toggle('open');
(function setupPan(){
  const vp=$('mapViewport');
  let start={},orig={};
  const down=e=>{if(e.target.closest('.token'))return;if(window.PartyFog&&window.PartyFog.interceptPan(e))return;panning=true;vp.classList.add('panning');
    const pt=e.touches?e.touches[0]:e;start={x:pt.clientX,y:pt.clientY};orig={x:mapX,y:mapY};};
  const move=e=>{if(window.PartyFog&&window.PartyFog.onPanMove(e))return;if(!panning)return;const pt=e.touches?e.touches[0]:e;
    mapX=orig.x+(pt.clientX-start.x);mapY=orig.y+(pt.clientY-start.y);applyMapTransform();e.preventDefault();};
  const up=()=>{panning=false;if(window.PartyFog)window.PartyFog.onPanUp();vp.classList.remove('panning');};
  vp.addEventListener('mousedown',down);vp.addEventListener('touchstart',down,{passive:true});
  window.addEventListener('mousemove',move);window.addEventListener('touchmove',move,{passive:true});
  window.addEventListener('mouseup',up);window.addEventListener('touchend',up);
  vp.addEventListener('wheel',e=>{e.preventDefault();mapScale=Math.min(4,Math.max(0.2,mapScale*(e.deltaY>0?0.9:1.1)));applyMapTransform();},{passive:false});
})();
(()=>{const vp=$('mapViewport');let pinchStartDist=0,pinchStartScale=1;
  const dist=(t1,t2)=>Math.hypot(t1.clientX-t2.clientX,t1.clientY-t2.clientY);
  vp.addEventListener('touchstart',e=>{if(e.touches.length===2){pinchStartDist=dist(e.touches[0],e.touches[1]);pinchStartScale=mapScale;panning=false;}},{passive:true});
  vp.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinchStartDist>0){e.preventDefault();
    mapScale=Math.min(4,Math.max(0.2,pinchStartScale*(dist(e.touches[0],e.touches[1])/pinchStartDist)));applyMapTransform();}},{passive:false});
  vp.addEventListener('touchend',e=>{if(e.touches.length<2)pinchStartDist=0;},{passive:true});
})();
$('btnZoomIn').onclick=()=>{mapScale=Math.min(4,mapScale*1.2);applyMapTransform();};
$('btnZoomOut').onclick=()=>{mapScale=Math.max(0.2,mapScale/1.2);applyMapTransform();};
$('btnGrid').onclick=async()=>{if(!isDM||!currentPartyId)return;
  await api.setBoard(currentPartyId,{...(board||{}),grid:!(board&&board.grid)});};
$('btnChat').onclick=()=>$('chatBox').hidden=!$('chatBox').hidden;
$('chatForm').onsubmit=async e=>{e.preventDefault();const inp=$('chatInput');const t=inp.value.trim();if(!t)return;inp.value='';await api.sendChat(currentPartyId,t);};
$('tokenMenu').onclick=async e=>{
  const act=e.target.dataset.act;if(!act)return;
  const id=$('tokenMenu').dataset.tid;const t=tokens[id];if(!t)return;hideTokenMenu();
  if(act==='del'){if(confirm('حذف مهره؟'))await api.deleteToken(currentPartyId,id);}
  if(act==='rename'){const n=prompt('نام جدید:',t.name||'');if(n)await api.setToken(currentPartyId,id,{name:n});}
  if(act==='photo'){
    const img=await pickNpcPhoto();
    if(!img)return;
    try{await api.setToken(currentPartyId,id,{img});}catch(err){console.error(err);alert('عکس ذخیره نشد.');}
  }
};
document.addEventListener('pointerdown',e=>{
  const m=$('tokenMenu');
  if(!m||m.hidden)return;
  if(e.target.closest('#tokenMenu'))return;
  hideTokenMenu();
});
$('mapFile').onchange=async e=>{const file=e.target.files[0];if(!file||!isDM)return;
  const img=await shrink(file,1200,0.75);
  await api.setBoard(currentPartyId,{img,title:'نقشه',note:'',grid:true,cell:50});e.target.value='';};
$('btnAddToken').onclick=async()=>{
  if(!isDM)return;
  const name=prompt('نام مهره (NPC یا دشمن):','دشمن');
  if(!name)return;
  let imgData='';
  const wantPhoto=confirm('عکس هم برای مهره انتخاب کنی؟\nOK = انتخاب عکس\nCancel = بدون عکس');
  if(wantPhoto){imgData=await pickNpcPhoto();}
  const id='npc_'+Date.now().toString(36);
  await api.setToken(currentPartyId,id,{
    x:180+Math.random()*100,y:180+Math.random()*100,
    name,img:imgData||'',owner:user.uid,type:'npc',locked:false
  });
};
async function ensureMyToken(pid){try{
  const name=await api.myName();const photo=await loadAvatar(user.uid);
  await api.setToken(pid,user.uid,{x:150,y:150,name,img:photo||'',owner:user.uid,type:'player',locked:false});
}catch(e){}}
const shrink=async(file,maxW=640,quality=0.7)=>{if(!file)return'';
  const img=new Image();img.src=URL.createObjectURL(file);await img.decode();
  const k=Math.min(1,maxW/img.width);const c=document.createElement('canvas');
  c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',quality);};
$('createForm').onsubmit=async e=>{e.preventDefault();const f=e.target,go=f.querySelector('button');
  go.disabled=true;say('در حال ساخت…');
  try{const d=Object.fromEntries(['name','desc','campaign','title','story','genre','rules','system'].map(k=>[k,f.elements[k].value.trim()]));
    d.cover=await shrink(f.elements.cover.files[0]);const id=await api.create(d,f.elements.pass.value);f.reset();location.hash='p='+id;}
  catch(x){console.error(x);say('ساخته نشد. Rules و اینترنت رو چک کن.');}go.disabled=false;};
$('joinForm').onsubmit=async e=>{e.preventDefault();const f=e.target,code=f.elements.code.value.trim().toUpperCase();say('در حال بررسی…');
  try{await api.join(code,f.elements.pass.value);f.reset();location.hash='p='+code;}
  catch(x){console.error(x);say('کد یا رمز اشتباهه، یا Party پره.');}};
addEventListener('hashchange',route);

function pickNpcPhoto(){
  return new Promise(resolve=>{
    const inp=$('npcFile');
    inp.onchange=async()=>{const f=inp.files[0];inp.value='';if(!f)return resolve('');resolve(await shrink(f,256,0.7));};
    inp.click();
  });
}
