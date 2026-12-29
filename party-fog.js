// Fog of War for Party VTT
(function(){
  let fogMode=null,revealedSet=new Set(),fogPainting=false,fogSaveTimer=null;
  function $(id){return document.getElementById(id);}
  function syncFogSize(){
    const img=$('mapImg'),c=$('fogCanvas');
    if(!img||img.hidden||!img.naturalWidth){if(c){c.width=0;c.height=0;}return;}
    c.width=img.naturalWidth;c.height=img.naturalHeight;
    c.style.width=img.naturalWidth+'px';c.style.height=img.naturalHeight+'px';
  }
  function drawFog(){
    const c=$('fogCanvas');if(!c)return;const ctx=c.getContext('2d');
    if(!c.width)return;ctx.clearRect(0,0,c.width,c.height);
    if(!window.board||!window.board.fog)return;
    const cell=window.board.cell||50;
    ctx.globalCompositeOperation='source-over';
    ctx.fillStyle=window.isDM?'rgba(0,0,0,0.55)':'rgba(0,0,0,1)';
    ctx.fillRect(0,0,c.width,c.height);
    ctx.globalCompositeOperation='destination-out';
    revealedSet.forEach(key=>{
      const p=key.split(',').map(Number);
      if(Number.isNaN(p[0]))return;
      ctx.fillRect(p[0]*cell,p[1]*cell,cell,cell);
    });
    ctx.globalCompositeOperation='source-over';
  }
  function updateFogUI(){
    const on=!!(window.board&&window.board.fog);
    const bf=$('btnFog');if(bf)bf.textContent=on?'مه: روشن':'مه';
    const br=$('btnFogReveal'),bh=$('btnFogHide');
    if(br)br.style.opacity=fogMode==='reveal'?'1':'0.55';
    if(bh)bh.style.opacity=fogMode==='hide'?'1':'0.55';
    const stage=$('mapStage');
    if(stage)stage.classList.toggle('fog-edit',!!window.isDM&&on&&!!fogMode);
    const hint=$('fogHint');
    if(hint){
      if(window.isDM&&on&&fogMode){hint.hidden=false;hint.textContent=fogMode==='reveal'?'حالت آشکار: روی نقشه بکش':'حالت مخفی: روی نقشه بکش';}
      else hint.hidden=true;
    }
  }
  function mapPointFromEvent(e){
    const vp=$('mapViewport').getBoundingClientRect(),pt=e.touches?e.touches[0]:e;
    return{x:(pt.clientX-vp.left-window.mapX)/window.mapScale,y:(pt.clientY-vp.top-window.mapY)/window.mapScale};
  }
  function paintFogAt(x,y,mode){
    if(!window.board||!window.board.fog)return;
    const cell=window.board.cell||50,gx=Math.floor(x/cell),gy=Math.floor(y/cell);
    if(gx<0||gy<0)return;
    const key=gx+','+gy;let ch=false;
    if(mode==='reveal'&&!revealedSet.has(key)){revealedSet.add(key);ch=true;}
    if(mode==='hide'&&revealedSet.has(key)){revealedSet.delete(key);ch=true;}
    if(ch){drawFog();scheduleFogSave();}
  }
  function scheduleFogSave(){
    clearTimeout(fogSaveTimer);
    fogSaveTimer=setTimeout(async()=>{
      if(!window.currentPartyId||!window.isDM||!window.api)return;
      try{await window.api.setBoard(window.currentPartyId,{fog:true,revealed:[...revealedSet].slice(0,2500),cell:(window.board&&window.board.cell)||50,grid:!!(window.board&&window.board.grid)});}
      catch(e){console.error(e);}
    },350);
  }
  window.PartyFog={
    onBoard(b){
      window.board=b;
      if(b&&b.img){
        revealedSet=new Set(Array.isArray(b.revealed)?b.revealed:[]);
        const img=$('mapImg');
        const onload=()=>{syncFogSize();drawFog();};
        if(img.complete)onload();else img.onload=onload;
      } else {
        const c=$('fogCanvas');if(c)c.width=0;
        revealedSet=new Set();drawFog();
      }
      updateFogUI();
    },
    setDM(v){
      window.isDM=v;
      const show=!!v;
      ['btnFog','btnFogReveal','btnFogHide'].forEach(id=>{const el=$(id);if(el)el.hidden=!show;});
      updateFogUI();
    },
    hideTokenIfFog(node,t){
      if(window.board&&window.board.fog&&!window.isDM){
        const cell=window.board.cell||50;
        const gx=Math.floor((t.x||0)/cell),gy=Math.floor((t.y||0)/cell);
        node.style.display=revealedSet.has(gx+','+gy)?'':'none';
      } else node.style.display='';
    },
    interceptPan(e){
      if(window.isDM&&window.board&&window.board.fog&&fogMode){
        fogPainting=true;const p=mapPointFromEvent(e);paintFogAt(p.x,p.y,fogMode);e.preventDefault();return true;
      }
      return false;
    },
    onPanMove(e){
      if(fogPainting&&fogMode){const p=mapPointFromEvent(e);paintFogAt(p.x,p.y,fogMode);e.preventDefault();return true;}
      return false;
    },
    onPanUp(){fogPainting=false;},
    init(){
      const bf=$('btnFog'),br=$('btnFogReveal'),bh=$('btnFogHide');
      if(bf)bf.onclick=async()=>{
        if(!window.isDM||!window.currentPartyId)return;
        const on=!(window.board&&window.board.fog);
        fogMode=on?fogMode:null;
        await window.api.setBoard(window.currentPartyId,{...(window.board||{}),fog:on,revealed:on?(Array.isArray(window.board&&window.board.revealed)?window.board.revealed:[]):[],cell:(window.board&&window.board.cell)||50,grid:!!(window.board&&window.board.grid)});
      };
      if(br)br.onclick=()=>{if(!window.isDM)return;fogMode=fogMode==='reveal'?null:'reveal';updateFogUI();};
      if(bh)bh.onclick=()=>{if(!window.isDM)return;fogMode=fogMode==='hide'?null:'hide';updateFogUI();};
    }
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>window.PartyFog.init());
  else window.PartyFog.init();
})();
