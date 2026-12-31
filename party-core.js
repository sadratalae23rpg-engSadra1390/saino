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
    if(!p){say('دسترسی نداری.');return;}
    partyData=p;isDM=p.dm===user.uid;
    $('vttTitle').textContent=p.name||'میز';
    $('memberCount').textContent=(p.members||[]).length+' عضو';
    $('btnMapUpload').hidden=!isDM;$('btnAddToken').hidden=!isDM;
    const list=$('memberList');list.replaceChildren();
    (p.members||[]).forEach(uid=>{
      const d=el('div','','row');
      const img=el('img');img.alt='';img.style.cssText='width:36px;height:36px;border-radius:50%;object-fit:cover;background:#333';
      loadAvatar(uid).then(src=>{if(src)img.src=src;});
      const info=el('div');
      info.append(el('b',(p.names&&p.names[uid])||'بازیکن'),el('span',uid===p.dm?' 👑 DM':''));
      d.append(img,info);list.append(d);
    });
  }));
  stops.push(api.watchBoard(id,b=>{
    board=b;
    if(b&&b.img){
      const img=$('mapImg');img.src=b.img;img.hidden=false;$('emptyMap').hidden=true;
      if(b.grid){$('gridOverlay').hidden=false;$('gridOverlay').style.backgroundSize=(b.cell||50)+'px '+(b.cell||50)+'px';}
      else $('gridOverlay').hidden=true;
    } else {$('mapImg').hidden=true;$('emptyMap').hidden=false;$('gridOverlay').hidden=true;}
  }));
  stops.push(api.watchTokens(id,list=>{
    tokens={};list.forEach(t=>tokens[t.id]=t);
    renderTokens();
  }));
  stops.push(api.watchChat(id,msgs=>{
    const log=$('chatLog');if(!log)return;
    log.replaceChildren(...msgs.map(m=>{const d=el('div','','msg');d.textContent=(m.name||'')+': '+(m.text||'');return d;}));
    log.scrollTop=log.scrollHeight;
  }));
  ensureMyToken(id);
}
function applyMapTransform(){
  const s=$('mapStage');if(!s)return;
  s.style.transform=`translate(${mapX}px,${mapY}px) scale(${mapScale})`;
  window.mapScale=mapScale;window.mapX=mapX;window.mapY=mapY;
}
function renderTokens(){
  const layer=$('tokensLayer');
  const keep=new Set();
  Object.values(tokens).forEach(t=>{
    keep.add(t.id);
    let node=layer.querySelector('[data-id="'+t.id+'"]');
    if(!node){
      node=el('div','','token');node.dataset.id=t.id;
      const av=el('img');av.alt='';av.draggable=false;
      const lab=el('span','','label');
      node.append(av,lab);
      layer.append(node);
      setupTokenDrag(node);
    }
    node.style.left=(t.x||0)+'px';node.style.top=(t.y||0)+'px';
    const av=node.querySelector('img');
    if(t.img){av.src=t.img;av.style.display='block';node.style.background='';}
    else{av.removeAttribute('src');av.style.display='none';node.style.background='#8a141b';}
    node.querySelector('.label').textContent=t.name||'';
    node.classList.toggle('mine',t.owner===user.uid);
    node.classList.toggle('locked',!!t.locked);
    node.style.display='';
  });
  [...layer.children].forEach(n=>{if(!keep.has(n.dataset.id))n.remove();});
}
function setupTokenDrag(node){
  let dragging=false,moved=false,start={},orig={},tid=null,lastX=0,lastY=0;
  const onDown=e=>{
    const t=tokens[node.dataset.id];if(!t)return;
    if(!(isDM||t.owner===user.uid))return;
    dragging=true;moved=false;tid=node.dataset.id;
    const pt=e.touches?e.touches[0]:e;
    lastX=pt.clientX;lastY=pt.clientY;
    start={x:pt.clientX,y:pt.clientY};orig={x:t.x||100,y:t.y||100};
    e.preventDefault();
  };
  const onMove=e=>{
    if(!dragging)return;
    const pt=e.touches?e.touches[0]:e;
    lastX=pt.clientX;lastY=pt.clientY;
    const dx=pt.clientX-start.x,dy=pt.clientY-start.y;
    if(Math.abs(dx)>6||Math.abs(dy)>6){
      if(tokens[tid]&&tokens[tid].locked)return;
      moved=true;
      node.style.left=(orig.x+dx/mapScale)+'px';
      node.style.top=(orig.y+dy/mapScale)+'px';
    }
  };
  const onUp=async()=>{
    if(!dragging||!tid)return;
    dragging=false;
    const id=tid;tid=null;
    if(moved){
      const x=parseFloat(node.style.left)||0,y=parseFloat(node.style.top)||0;
      try{await api.moveToken(currentPartyId,id,x,y);}catch(err){console.error(err);}
    } else {
      showTokenMenu(node,lastX,lastY);
    }
  };
  node.addEventListener('mousedown',onDown);
  node.addEventListener('touchstart',onDown,{passive:false});
  window.addEventListener('mousemove',onMove);
  window.addEventListener('touchmove',onMove,{passive:false});
  window.addEventListener('mouseup',onUp);
  window.addEventListener('touchend',onUp);
  node.addEventListener('contextmenu',e=>{e.preventDefault();showTokenMenu(node,e.clientX,e.clientY);});
}
function showTokenMenu(node, clientX, clientY){
  const t=tokens[node.dataset.id];if(!t)return;
  if(!(isDM||t.owner===user.uid))return;
  const m=$('tokenMenu');
  m.dataset.tid=node.dataset.id;
  m.hidden=false;
  const x=Math.min(window.innerWidth-180, Math.max(8, clientX||0));
  const y=Math.min(window.innerHeight-120, Math.max(8, clientY||0));
  m.style.left=x+'px';m.style.top=y+'px';
}
function hideTokenMenu(){$('tokenMenu').hidden=true;}

(()=>{
  const vp=$('mapViewport');if(!vp)return;
  const down=e=>{if(e.target.closest('.token'))return;panning=true;vp.classList.add('panning');
    const pt=e.touches?e.touches[0]:e;vp._lx=pt.clientX;vp._ly=pt.clientY;};
  const move=e=>{if(!panning)return;const pt=e.touches?e.touches[0]:e;
    mapX+=(pt.clientX-vp._lx);mapY+=(pt.clientY-vp._ly);vp._lx=pt.clientX;vp._ly=pt.clientY;applyMapTransform();};
  const up=()=>{panning=false;vp.classList.remove('panning');};
  vp.addEventListener('mousedown',down);vp.addEventListener('mousemove',move);window.addEventListener('mouseup',up);
  vp.addEventListener('touchstart',down,{passive:true});vp.addEventListener('touchmove',e=>{if(panning)e.preventDefault();move(e);},{passive:false});vp.addEventListener('touchend',up);
  vp.addEventListener('wheel',e=>{e.preventDefault();const k=e.deltaY<0?1.12:0.89;
    mapScale=Math.min(4,Math.max(0.2,mapScale*k));applyMapTransform();},{passive:false});
  let pinchStartDist=0,pinchStartScale=1;
  const dist=(a,b)=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  vp.addEventListener('touchstart',e=>{if(e.touches.length===2){pinchStartDist=dist(e.touches[0],e.touches[1]);pinchStartScale=mapScale;panning=false;}},{passive:true});
  vp.addEventListener('touchmove',e=>{if(e.touches.length===2&&pinchStartDist>0){e.preventDefault();
    mapScale=Math.min(4,Math.max(0.2,pinchStartScale*(dist(e.touches[0],e.touches[1])/pinchStartDist)));applyMapTransform();}},{passive:false});
  vp.addEventListener('touchend',e=>{if(e.touches.length<2)pinchStartDist=0;},{passive:true});
})();

$('btnZoomIn')&&($('btnZoomIn').onclick=()=>{mapScale=Math.min(4,mapScale*1.25);applyMapTransform();});
$('btnZoomOut')&&($('btnZoomOut').onclick=()=>{mapScale=Math.max(0.2,mapScale/1.25);applyMapTransform();});
$('btnGrid')&&($('btnGrid').onclick=async()=>{if(!isDM||!board)return;await api.setBoard(currentPartyId,{grid:!board.grid,cell:board.cell||50,img:board.img||'',title:board.title||'',note:board.note||''});});
$('btnBack')&&($('btnBack').onclick=()=>{location.hash='';});
$('btnLeave')&&($('btnLeave').onclick=async()=>{if(isDM){if(!confirm('حذف Party؟'))return;await api.remove(currentPartyId);}else await api.leave(currentPartyId);location.hash='';});
$('btnCopyInvite')&&($('btnCopyInvite').onclick=async()=>{const t=location.origin+location.pathname+'#join\nکد: '+currentPartyId;try{await navigator.clipboard.writeText(t);}catch{}alert('کد کپی شد: '+currentPartyId);});
$('burgerSide')&&($('burgerSide').onclick=()=>$('sidePanel').classList.toggle('open'));
$('btnCloseSide')&&($('btnCloseSide').onclick=()=>$('sidePanel').classList.remove('open'));
$('btnChat')&&($('btnChat').onclick=()=>{const c=$('chatBox');c.hidden=!c.hidden;c.style.display=c.hidden?'none':'flex';});
$('chatForm')&&($('chatForm').onsubmit=async e=>{e.preventDefault();const v=$('chatInput').value.trim();if(!v)return;$('chatInput').value='';await api.sendChat(currentPartyId,v);});
$('btnMapUpload')&&($('btnMapUpload').onclick=()=>$('mapFile').click());
$('mapFile')&&($('mapFile').onchange=async e=>{const file=e.target.files[0];if(!file||!isDM)return;
  const img=await shrink(file,1200,0.75);
  await api.setBoard(currentPartyId,{img,title:'نقشه',note:'',grid:true,cell:50});e.target.value='';});
$('btnAddToken')&&($('btnAddToken').onclick=async()=>{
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
});
async function ensureMyToken(pid){try{
  const name=await api.myName();const photo=await loadAvatar(user.uid);
  await api.setToken(pid,user.uid,{x:150,y:150,name,img:photo||'',owner:user.uid,type:'player',locked:false});
}catch(e){console.error(e);}}
const shrink=async(file,maxW=640,quality=0.7)=>{if(!file)return'';
  const img=new Image();img.src=URL.createObjectURL(file);await img.decode();
  let w=Math.min(maxW,img.width),q=quality,out='';
  do{
    const c=document.createElement('canvas');
    const k=w/img.width;c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    out=c.toDataURL('image/jpeg',q);
    if(out.length<=95000)break;
    q-=0.1;if(q<0.4){q=0.7;w=Math.round(w*0.75);}
  }while(w>32);
  return out;};
$('createForm')&&($('createForm').onsubmit=async e=>{e.preventDefault();const f=e.target,go=f.querySelector('button');
  go.disabled=true;say('در حال ساخت…');
  try{const d=Object.fromEntries(['name','desc','campaign','title','story','genre','rules','system'].map(k=>[k,f.elements[k]?f.elements[k].value.trim():'']));
    d.cover='';const id=await api.create(d,f.elements.pass.value);f.reset();location.hash='p='+id;}
  catch(x){console.error(x);say('ساخته نشد. Rules و اینترنت رو چک کن.');}go.disabled=false;});
$('joinForm')&&($('joinForm').onsubmit=async e=>{e.preventDefault();const f=e.target,code=f.elements.code.value.trim().toUpperCase();say('در حال بررسی…');
  try{await api.join(code,f.elements.pass.value);f.reset();location.hash='p='+code;}
  catch(x){console.error(x);say('کد یا رمز اشتباهه، یا Party پره.');}});
addEventListener('hashchange',route);

function pickNpcPhoto(){
  return new Promise(resolve=>{
    const inp=$('npcFile');
    if(!inp)return resolve('');
    inp.onchange=async()=>{const f=inp.files[0];inp.value='';if(!f)return resolve('');resolve(await shrink(f,256,0.7));};
    inp.click();
  });
}

$('tokenMenu')&&($('tokenMenu').onclick=async e=>{
  const act=e.target.dataset.act;if(!act)return;
  const id=$('tokenMenu').dataset.tid;const t=tokens[id];if(!t)return;hideTokenMenu();
  if(act==='rename'){const n=prompt('نام جدید:',t.name||'');if(n)await api.setToken(currentPartyId,id,{x:t.x||150,y:t.y||150,name:n,img:t.img||'',owner:t.owner||user.uid,locked:!!t.locked,type:t.type||(id===user.uid?'player':'npc')});}
  if(act==='photo'){
    const img=await pickNpcPhoto();
    if(!img)return;
    try{
      await api.setToken(currentPartyId,id,{
        x:t.x||150,y:t.y||150,
        name:t.name||'مهره',
        img:img,
        owner:t.owner||user.uid,
        locked:!!t.locked,
        type:t.type||(id===user.uid?'player':'npc')
      });
    }catch(err){console.error(err);alert('عکس ذخیره نشد. (قوانین Firebase یا حجم عکس)');}
  }
  if(act==='del'){if(confirm('حذف مهره؟'))await api.deleteToken(currentPartyId,id);}
});
document.addEventListener('pointerdown',e=>{
  const m=$('tokenMenu');if(!m||m.hidden)return;
  if(e.target.closest('#tokenMenu'))return;
  hideTokenMenu();
});
