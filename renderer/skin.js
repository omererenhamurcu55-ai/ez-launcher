(() => {
  const { $, t, qa } = window.launcherUI;
  // Classic Java skin atlas: base UV, overlay UV, dimensions, centre in model space.
  const parts = [
    ['headPart',  0, 0,32, 0,8, 8,8, 0,-12],
    ['torsoPart',16,16,16,32,8,12,4, 0, -2],
    ['rightArm', 40,16,40,32,4,12,4,-6, -2],
    ['leftArm',  32,48,48,48,4,12,4, 6, -2],
    ['rightLeg',  0,16, 0,32,4,12,4,-2, 10],
    ['leftLeg',  16,48, 0,48,4,12,4, 2, 10],
  ];
  const faces = ['frontSide','backSide','rightSide','leftSide','topSide','bottomSide'];
  const atlas = document.createElement('canvas');
  atlas.width = atlas.height = 64;
  const paint = atlas.getContext('2d', {willReadFrequently:true});
  const grid = $('skin-grid'), preview = $('skin-preview'), color = $('skin-color');
  const part = $('skin-part'), face = $('skin-face'), layer = $('skin-layer');
  const studio = $('skin-studio'), toggle = $('skin-toggle'), angle = $('skin-angle');
  const undo = [], redo = [];
  let tool = 'pen', stroke = null, cell = 32;
  const feedback = (key, vars) => { $('skin-feedback').textContent = t(key, vars); };
  for (const [select,keys] of [[part,parts.map(p=>p[0])],[face,faces]]) {
    keys.forEach((key,i) => {
      const option = new Option(t(key),String(i));
      option.dataset.i18n = key;
      select.add(option);
    });
  }
  function uv(p, side, outer) {
    const [,u,v,a,b,w,h,d] = p;
    const [x,y,width,height] = [
      [d,d,w,h],[2*d+w,d,w,h],[0,d,d,h],[d+w,d,d,h],[d,0,w,d],[d+w,0,w,d]
    ][side];
    return [x+(outer?a:u),y+(outer?b:v),width,height];
  }
  const current = () => uv(parts[part.selectedIndex],face.selectedIndex,layer.selectedIndex);
  let templatePixels = null;
  let currentTemplate = 'steve';
  function starter() {
    if (templatePixels) {
      paint.putImageData(templatePixels,0,0);
      return;
    }
    paint.clearRect(0,0,64,64);
    const hair='#402b30', skin='#e7ae82', coat='#256287', boots='#192334';
    parts.forEach((p,i) => faces.forEach((_,s) => {
      const [x,y,w,h] = uv(p,s,false);
      function rect(c,left,top,width,height) {
        paint.fillStyle=c;
        paint.fillRect(x+left,y+top,width,height);
      }
      if (i===0) {
        rect(s===1||s===4?hair:skin,0,0,w,h);
        if(s<4) rect(hair,0,0,w,s===0?2:3);
        if(s===0) {
          rect(hair,0,2,1,2); rect(hair,5,2,3,1);
          rect('#fff6ec',1,4,6,1); rect(skin,3,4,2,1);
          rect(boots,2,4,1,1); rect(boots,5,4,1,1); rect('#9b5346',3,6,2,1);
        }
      } else if(i<4) {
        rect(coat,0,0,w,h);
        if(i===1 && s===0) {
          rect('#17344c',3,0,2,12); rect('#f1cf93',2,1,1,3); rect('#f1cf93',5,1,1,3);
          rect('#17344c',1,8,6,2);
        } else if(i>1 && s<4) {
          rect('#58c7db',0,8,w,1); rect(skin,0,9,w,3);
        } else if(i>1 && s===5) rect(skin,0,0,w,h);
      } else {
        rect(s===5?boots:'#374967',0,0,w,h);
        if(s<4) { rect(boots,0,9,w,3); rect('#d5e5ef',0,11,w,1); }
      }
    }));
  }

  // Project visible cube faces with a separate affine texture transform per face.
  function renderModel(target=preview, texture=atlas) {
    const ctx=target.getContext('2d');
    const yaw=(target===preview?Number(angle.value):22)*Math.PI/180, c=Math.cos(yaw), s=Math.sin(yaw);
    const tilt=target!==preview ? .18 : face.selectedIndex===5 ? -.6 : face.selectedIndex===4 ? .6 : .18, scale=11;
    function project([x,y,z]) {
      const depth=z*c-x*s;
      return [180+scale*(x*c+z*s),210+scale*(y*Math.cos(tilt)+depth*Math.sin(tilt)),
        depth*Math.cos(tilt)-y*Math.sin(tilt)];
    }
    ctx.clearRect(0,0,360,420);
    ctx.imageSmoothingEnabled=false;
    const planes=[];
    for (const p of parts) {
      const [,,,,,w,h,d,x,y]=p;
      const l=x-w/2,r=x+w/2,a=y-h/2,b=y+h/2,f=d/2,k=-f;
      const sides=[
        [[l,a,f],[r,a,f],[l,b,f],c],
        [[r,a,k],[l,a,k],[r,b,k],-c],
        [[l,a,k],[l,a,f],[l,b,k],s],
        [[r,a,f],[r,a,k],[r,b,f],-s],
        [[l,a,k],[r,a,k],[l,a,f],tilt],
        [[l,b,k],[r,b,k],[l,b,f],-tilt],
      ];
      sides.forEach(([origin,end,down,visible],i)=>{
        if(visible<.001) return;
        const o=project(origin),u=project(end),v=project(down);
        planes.push({p,i,o,u,v,depth:(u[2]+v[2])/2});
      });
    }
    for (const {p,i,o,u,v} of planes.sort((a,b)=>a.depth-b.depth)) {
      const [,,w,h]=uv(p,i,false);
      ctx.save();
      ctx.setTransform((u[0]-o[0])/w,(u[1]-o[1])/w,(v[0]-o[0])/h,(v[1]-o[1])/h,o[0],o[1]);
      for(const outer of [false,true]) ctx.drawImage(texture,...uv(p,i,outer),0,0,w,h);
      if(i===2||i===3) {ctx.fillStyle='#06102044'; ctx.fillRect(0,0,w,h);}
      ctx.restore();
    }
  }
  function draw() {
    const [x,y,w,h]=current();
    cell=Math.floor(Math.max(180,Math.min(360,innerHeight*.32))/Math.max(w,h));
    grid.width=w*cell; grid.height=h*cell;
    const ctx=grid.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
      ctx.fillStyle=(i+j)%2?'#243047':'#35445b';
      ctx.fillRect(i*cell,j*cell,cell,cell);
    }
    if(layer.selectedIndex) {
      ctx.globalAlpha=.38;
      ctx.drawImage(atlas,...uv(parts[part.selectedIndex],face.selectedIndex,false),0,0,grid.width,grid.height);
      ctx.globalAlpha=1;
    }
    ctx.drawImage(atlas,x,y,w,h,0,0,grid.width,grid.height);
    ctx.fillStyle='#0b111e42';
    for(let i=0;i<w;i++) ctx.fillRect(i*cell,0,1,grid.height);
    for(let j=0;j<h;j++) ctx.fillRect(0,j*cell,grid.width,1);
    $('skin-undo').disabled=!undo.length;
    $('skin-redo').disabled=!redo.length;
    renderModel();
  }
  function setTool(next) {
    tool=next;
    for(const btn of qa('#skin-brushes [data-tool]')) {
      btn.classList.toggle('active',btn.dataset.tool===tool);
      btn.setAttribute('aria-pressed',String(btn.dataset.tool===tool));
      btn.disabled=btn.dataset.tool==='erase' && !layer.selectedIndex;
      btn.title=btn.disabled?t('eraseTip'):'';
    }
  }
  function choose(value) {
    color.value=value;
    for(const b of qa('#skin-palette button')) b.classList.toggle('active',b.title===value);
    if(tool!=='fill') setTool('pen');
  }
  function buildPalette() {
    const swatches=new Set();
    // Sample the actual hair, face, shirt, trousers and boots, including their shading.
    for (const index of [0,1,4,2,3,5]) {
      const pixels=paint.getImageData(...uv(parts[index],0,false)).data;
      const counts=new Map();
      for(let i=0;i<pixels.length;i+=4) {
        if(!pixels[i+3]) continue;
        const hex='#'+Array.from(pixels.slice(i,i+3),n=>n.toString(16).padStart(2,'0')).join('');
        counts.set(hex,(counts.get(hex)||0)+1);
      }
      const sorted=[...counts].sort((a,b)=>b[1]-a[1]);
      for(const [hex] of sorted.slice(0,index===0?9:5)) swatches.add(hex);
    }
    qa('#skin-palette button').forEach(b=>b.remove());
    for(const hex of swatches) {
      const b=document.createElement('button');
      b.style.backgroundColor=b.title=hex;
      b.onclick=()=>choose(hex);
      $('skin-palette').append(b);
    }
    choose([...swatches][0] || color.value);
  }
  function markGallery(name) {
    currentTemplate = name;
    for (const btn of qa('#skin-gallery button')) btn.classList.toggle('active', btn.dataset.template === name);
    const reset = $('skin-reset');
    reset.dataset.i18n = name === 'steve' ? 'resetSteve' : 'resetTemplate';
    reset.textContent = t(reset.dataset.i18n);
  }
  function refreshGalleryHint() {
    const hint = $('skin-gallery-hint');
    if (hint) hint.textContent = window.launcherState.config.skinModel === 'slim' ? t('skinModelSlimHint') : '';
  }
  async function selectTemplate(name) {
    const label = t(name === 'alex' ? 'galleryAlex' : name === 'blank' ? 'galleryBlank' : 'gallerySteve');
    if (name === 'blank') {
      remember();
      paint.clearRect(0,0,64,64);
      templatePixels = snapshot();
      markGallery('blank');
      window.launcherState.config.skinModel = 'classic';
      buildPalette();
      draw();
      await save();
      await window.launcherUI.persistConfig(false);
      refreshGalleryHint();
      feedback('galleryBlankHint');
      return;
    }
    if (window.launcher) {
      const bytes = await window.launcher.loadTemplate(name).catch(() => null);
      if (!bytes) {
        feedback('templateMissing', { name: label });
        return;
      }
      remember();
      await loadImage(new Blob([bytes], { type: 'image/png' }), false);
      templatePixels = snapshot();
      markGallery(name);
      window.launcherState.config.skinModel = name === 'alex' ? 'slim' : 'classic';
      buildPalette();
      draw();
      await save();
      await window.launcherUI.persistConfig(false);
      refreshGalleryHint();
      feedback('galleryDone', { name: label });
    } else {
      markGallery(name);
      starter();
      buildPalette();
      draw();
    }
  }
  const snapshot=()=>paint.getImageData(0,0,64,64);
  function remember() {
    undo.push(snapshot());
    if(undo.length>60) undo.shift();
    redo.length=0;
  }
  async function save() {
    try {
      await window.launcher.saveSkin(atlas.toDataURL(),true);
      feedback('skinDraft');
    } catch { feedback('skinFailure'); }
  }
  function restore(from,to) {
    if(!from.length) return;
    to.push(snapshot());
    paint.putImageData(from.pop(),0,0);
    draw(); save();
  }
  function pixel(e) {
    const r=grid.getBoundingClientRect(), [x,y,w,h]=current();
    const i=Math.floor((e.clientX-r.left)*w/r.width),j=Math.floor((e.clientY-r.top)*h/r.height);
    if(i<0||i>=w||j<0||j>=h) return;
    const px=x+i,py=y+j;
    paint.fillStyle=color.value;
    if(tool==='pick') {
      let rgba=paint.getImageData(px,py,1,1).data;
      if(!rgba[3]) {
        const [u,v]=uv(parts[part.selectedIndex],face.selectedIndex,false);
        rgba=paint.getImageData(u+i,v+j,1,1).data;
      }
      choose('#'+Array.from(rgba.slice(0,3),n=>n.toString(16).padStart(2,'0')).join(''));
      return;
    }
    if(tool==='fill') {
      const data=paint.getImageData(x,y,w,h).data;
      const pixels=new Uint32Array(data.buffer),target=pixels[j*w+i];
      const stack=[[i,j]],seen=new Set();
      while(stack.length) {
        const [a,b]=stack.pop(),idx=b*w+a;
        if(a<0||b<0||a>=w||b>=h||seen.has(idx)||pixels[idx]!==target) continue;
        seen.add(idx);
        paint.fillRect(x+a,y+b,1,1);
        stack.push([a-1,b],[a+1,b],[a,b-1],[a,b+1]);
      }
    } else {
      const [sx,sy]=stroke.last||[px,py];
      const count=Math.max(1,Math.abs(px-sx),Math.abs(py-sy));
      for(let k=1;k<=count;k++){
        const a=Math.round(sx+(px-sx)*k/count),b=Math.round(sy+(py-sy)*k/count);
        if(tool==='erase') paint.clearRect(a,b,1,1);
        else paint.fillRect(a,b,1,1);
      }
      stroke.last=[px,py];
    }
    draw();
  }
  grid.onpointerdown=e=>{
    if(stroke||e.button!==0) return;
    if(tool==='pick') return pixel(e);
    remember();
    stroke={id:e.pointerId};
    grid.setPointerCapture(e.pointerId);
    pixel(e);
  };
  grid.onpointermove=e=>{ if(stroke?.id===e.pointerId && tool!=='fill') pixel(e); };
  grid.onlostpointercapture=()=>{stroke=null;save();};
  for(const b of qa('#skin-brushes [data-tool]')) b.onclick=()=>setTool(b.dataset.tool);
  color.oninput=()=>choose(color.value);
  $('skin-undo').onclick=()=>restore(undo,redo);
  $('skin-redo').onclick=()=>restore(redo,undo);
  $('skin-reset').onclick=()=>{remember();starter();draw();save();};
  for (const btn of qa('#skin-gallery button')) {
    btn.onclick=()=>selectTemplate(btn.dataset.template).catch(()=>feedback('skinFailure'));
  }
  angle.oninput=()=>renderModel();
  face.onchange=()=>{angle.value=[22,162,85,-85,22,22][face.selectedIndex];draw();};
  part.onchange=draw;
  layer.onchange=()=>{setTool('pen');draw();};
  window.addEventListener('resize',()=>{if(!studio.hidden) draw();});
  $('skin-import').onclick=()=>$('skin-file').click();
  async function loadImage(blob,editing) {
    const bitmap=await createImageBitmap(blob);
    try {
      if(bitmap.width!==64||bitmap.height!==64) throw Error('size');
      if(editing) remember();
      paint.clearRect(0,0,64,64);
      paint.drawImage(bitmap,0,0);
      draw();
      if(editing) save();
    } finally { bitmap.close(); }
  }
  $('skin-file').onchange=async e=>{
    const file=e.target.files[0];
    if(!file) return;
    e.target.value='';
    try {
      if(file.size>1024*1024 || file.type!=='image/png') throw Error('format');
      await loadImage(file,true);
    } catch {feedback('skinInvalid');}
  };
  $('skin-export').onclick=async()=>{
    try {
      if(await window.launcher.saveSkin(atlas.toDataURL(),false)) feedback('skinSaved');
    } catch { feedback('skinFailure'); }
  };
  async function refreshAppliedSkin() {
    const saved=await window.launcher?.appliedSkin();
    if(!saved) return;
    const texture=await createImageBitmap(new Blob([saved.bytes],{type:'image/png'}));
    try {
      const c=window.launcherState.config;
      if(c.accountType!=='offline'||c.username!==saved.username) return;
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=8;
      const ctx=canvas.getContext('2d');
      for(const x of [8,40]) ctx.drawImage(texture,x,8,8,8,0,0,8,8);
      $('avatar-img').src=canvas.toDataURL();
      if($('skin-name-input').value.trim()!==saved.username) return;
      canvas.width=360;canvas.height=420;
      renderModel(canvas,texture);
      $('profile-skin-img').src=canvas.toDataURL();
    } finally {texture.close();}
  }
  const refreshLocal=()=>refreshAppliedSkin().catch(()=>{ /* Keep the remote preview if the local file is unreadable. */ });
  const apply = $('skin-apply'), result = $('skin-result');
  function refreshTarget() {
    const c = window.launcherState.config;
    const online = c.accountType === 'microsoft';
    apply.dataset.i18n = online ? 'skinUpload' : 'skinApply';
    apply.textContent = t(apply.dataset.i18n);
    result.textContent = online ? (c.microsoftAccount ? t('skinOnlineHint',{name:c.microsoftAccount.name}) : t('skinLoginNeeded')) : t('skinLocalHint');
  }
  apply.onclick=async()=>{
    const c = window.launcherState.config;
    const target = {type:c.accountType,uuid:c.microsoftAccount?.uuid,name:c.username,version:c.version,loader:c.modLoader,model:c.skinModel || 'classic'};
    const data = atlas.toDataURL();
    apply.disabled=true;
    result.textContent=t('skinApplying');
    try {
      if (!await window.launcherUI.persistConfig(false)) throw Error();
      const response=await window.launcher.applySkin(data,target);
      result.textContent=response.ok ? t(response.online?'skinOnlineDone':'skinLocalDone',{name:response.name}) : t(response.error);
      if (response.ok) window.launcherUI.showToast(result.textContent,'success');
      if (response.ok && !response.online) refreshLocal();
    } catch {result.textContent=t('skinFailure');}
    finally {apply.disabled=false;}
  };
  document.querySelector('[data-page="profile"]').addEventListener('click',()=>{refreshTarget();refreshLocal();});
  $('btn-skin-preview').addEventListener('click',refreshLocal);
  window.refreshLocalSkin=refreshLocal;
window.getSkinDataUrl=()=>atlas.toDataURL();
window.loadSkinDataUrl=async(dataUrl)=>{
  const blob=await (await fetch(dataUrl)).blob();
  await loadImage(blob,false);
};
  toggle.onclick=()=>{
    studio.hidden=!studio.hidden;
    document.querySelector('.profile-layout').hidden=!studio.hidden;
    toggle.setAttribute('aria-expanded',String(!studio.hidden));
    toggle.dataset.i18n=studio.hidden?'skinStudio':'profileTitle';
    toggle.textContent=t(toggle.dataset.i18n);
    if(!studio.hidden) {refreshTarget();draw();}
  };
  starter();
  buildPalette();
  if(window.launcher) {
    toggle.disabled=true;
    async function initializeSkin() {
      const config = window.launcherState.config;
      const template = config.skinModel === 'slim' ? 'alex' : 'steve';
      const original = await window.launcher.loadTemplate(template).catch(() => null);
      if (original) {
        await loadImage(new Blob([original], { type: 'image/png' }), false);
        templatePixels = snapshot();
        markGallery(template);
      }
      const draft = await window.launcher.loadSkin();
      if (draft) await loadImage(new Blob([draft], { type: 'image/png' }), false);
      markGallery(template);
      buildPalette();
      draw();
      refreshGalleryHint();
    }
    initializeSkin().catch(()=>feedback('skinInvalid')).finally(()=>{toggle.disabled=false;});
  }
})();
