// A small, deterministic pixel panorama. Render once, then scale with nearest neighbours.
(() => {
  const ctx = document.querySelector('#valley').getContext('2d');
  let seed = 758;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function box(x,y,w,h,color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(w), Math.ceil(h));
  }
  const sky = ctx.createLinearGradient(0,0,0,116);
  ['#142649','#40548d','#99789c','#f9a279','#ffda94'].forEach((c,i)=>sky.addColorStop(i/4,c));
  box(0,0,480,160,sky);
  for(let i=0;i<125;i++) box(random()*480,random()*59,1,1,'#ffe4cb90');
  for(let i=0;i<36;i++){
    const x=random()*480,y=20+random()*63;
    for(let j=0;j<5;j++) box(x+random()*26,y+random()*6,random()*34,1+random()*2,'#ffb09a32');
  }
  const halo=ctx.createRadialGradient(315,72,13,315,72,69);
  halo.addColorStop(0,'#ffcd70b0'); halo.addColorStop(1,'#ffae6200');
  box(240,0,150,145,halo);
  box(302,59,26,26,'#fff1b6');
  function pine(x,y,h,dark,light) {
    box(x-1,y-h,2,h,dark);
    for(let j=0;j<5;j++){
      const w=Math.ceil(h*(.045+j*.03)), top=y-h+j*h*.155;
      for(let k=0;k<3;k++){
        const r=Math.ceil(w*(k+1)/3);
        box(x-r,top+k*h*.075,2*r+1,h*.083,dark);
        box(x-r,top+k*h*.075,Math.ceil(r*.55),h*.08,light);
      }
    }
  }
  function ridge(points,base,shade,trees) {
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1], [c,d]=points[i];
      for(let x=a;x<c;x+=2){
        const y=Math.floor((b+(d-b)*(x-a)/(c-a)+random()*3)/2)*2;
        box(x,y,2,160-y,d<b?shade:base);
        if(trees && random()>.42) pine(x,y+2,4+random()*trees,base,shade);
        else if(!trees && d<b) box(x,y+2,2,random()*9,'#fac5be44');
      }
    }
  }
  ridge([[0,40],[184,76],[210,50],[224,63],[246,39],[282,79],[300,73],[318,89],[364,42],[382,57],[420,23],[480,72]],'#575784','#867597',0);
  ridge([[0,30],[198,82],[224,69],[272,94],[290,86],[308,97],[372,66],[396,83],[480,44]],'#343e69','#53577e',7);
  ridge([[0,64],[205,84],[266,106],[302,110],[408,86],[480,70]],'#1b3152','#273c5c',12);
  for(let y=110;y<160;y++){
    ctx.drawImage(ctx.canvas,0,219-y,480,1,Math.round(random()*3),y,480,1);
    box(0,y,480,1,'#40639766');
    for(let i=0;i<6;i++) box(random()*480,y,random()*19,1,'#aba9d033');
    box(308+random()*14,y,random()*10,1,'#ffd58c88');
  }
  for(let x=337;x<480;x+=6){
    const y=123+Math.floor((372-x)/26)*4;
    box(x,y,6,160-y,'#101e36');
    box(x,y,6,3,'#495164');
    box(x,y+4,6,random()*7,'#273048');
    if(x>407 || x<362) pine(x,y,17+random()*46,'#10253d','#224156');
  }
  // Lantern-lit timber lodge
  box(366,92,42,30,'#462631');
  for(let i=0;i<7;i++) box(366,94+i*4,42,2,'#844337');
  box(390,92,18,30,'#291d30aa');
  box(397,76,5,16,'#36273a');
  for(let i=0;i<7;i++){
    box(377-i*3,75+i*3,21+i*6,4,'#1a213b');
    box(377-i*3,75+i*3,3,3,'#ef9961');
    box(380+i*3,75+i*3,17,1,'#54506a');
  }
  for(const x of [370,380,395]){
    box(x-1,100,9,11,'#412533');
    box(x,101,7,9,'#ffa748');
    box(x+3,101,1,9,'#843824');
    box(x,105,7,1,'#843824');
    const glow=ctx.createRadialGradient(x+3,105,2,x+3,105,14);
    glow.addColorStop(0,'#ffd36766'); glow.addColorStop(1,'#ff8f2000');
    box(x-12,90,30,30,glow);
  }
  for(let i=0;i<8;i++) box(397+i*2,71-i*4,5+i,3,'#ffd4b244');
  for(let x=0;x<280;x+=5) box(x,119+Math.floor(x/33)*3,5,42,'#0b1a31');
  for(let i=0;i<26;i++){
    const x=random()*265;
    pine(x,139,28+random()*75,'#0b1a31','#162840');
  }
  for(let x=0;x<480;x+=6){
    const y=148-Math.floor(Math.abs(x-311)/25)*4;
    box(x,y,6,160-y,'#081424');
    if(x>424 || x<205) pine(x,y+8,24+random()*90,'#081424','#102339');
  }
})();
