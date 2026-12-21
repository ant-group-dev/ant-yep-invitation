const BUILTIN_SEATING_SRC='assets/pages/seating.webp';

const data=window.YEP_DATA;
const a=data.assets||{}, available=new Set(data.available||[]), jobs={}, pages={}, ready={}, pageJobs={};
const BUILTIN_AGENDA_SRC='assets/pages/agenda.webp';
const order=[['cover','PAGE_COVER'],['guest','PAGE_INVITATION'],['event','PAGE_EVENT'],['agenda','PAGE_AGENDA'],['seating','PAGE_SEATING'],['thank','PAGE_THANKYOU']];
const $=id=>document.getElementById(id);const main=$('main');
const name=data.displayName||data.name||'';
const BUILTIN_COVER_SRC='assets/pages/cover.webp';

// Tọa độ theo ảnh mới: tâm avatar 49.5%, 40.6%; đường kính 42.4% chiều rộng ảnh.
const GUEST_LAYOUT={centerX:49.6,centerY:38.8,diameter:40.7,textX:7,textY:53.4,textW:86,textH:11};
const BUILTIN_GUEST_SRC='assets/pages/guest.webp';
const BUILTIN_EVENT_SRC='assets/pages/event.webp';
const BUILTIN_THANK_SRC='assets/pages/thank.webp';
const BUILTIN_THANK_STATIC='assets/pages/thank-static.webp';

// Vùng sơ đồ nằm bên dưới tiêu đề; điều chỉnh khi có ảnh sơ đồ thực tế.
// Các vùng tương tác bìa / sự kiện được giữ theo V6; có thể căn lại theo mẫu mới.
const COVER_ZONES=[[19,43,62,23],[26,77,48,8]];
// Optional manually measured envelope bounds [x,y,w,h] in percent; null = detect rectangular champagne envelope.
const COVER_FLOAT_BOX=null;

// Theo thiết kế mới: nút chỉ đường dưới địa chỉ, bảng màu dưới chữ Dresscode.
// Cụm dresscode che vùng chữ và chấm màu in sẵn, tái tạo một tiêu đề duy nhất.
const EVENT_MAP=[25,60.8,50,5], EVENT_DRESS=[15,72.5,70,16];
// Ảnh PAGE_EVENT hiện tại có tiêu đề và ba chấm màu in sẵn.
// Đặt false khi thay ảnh đã xóa cụm chữ/màu cũ trong file thiết kế gốc.
const EVENT_HAS_PRINTED_DRESS=true;
function cleanEventDress(img){
 
 const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
 const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
 // Xóa dòng địa chỉ raster cũ trên nền trời, không chạm tên nhà hàng.
 const ax=Math.round(c.width*.30),ay=Math.round(c.height*.583),aw=Math.round(c.width*.40),ah=Math.round(c.height*.028);
 const ap=ctx.getImageData(ax,ay,aw,ah),ad=ap.data;
 for(let j=0;j<ah;j++)for(let i=0;i<aw;i++){
  const t=i/Math.max(1,aw-1),k=(j*aw+i)*4,l=j*aw*4,r=(j*aw+aw-1)*4;
  const fade=Math.min(1,i/Math.max(1,aw*.06),(aw-1-i)/Math.max(1,aw*.06),j/Math.max(1,ah*.08),(ah-1-j)/Math.max(1,ah*.08));
  for(let ch=0;ch<3;ch++)ad[k+ch]=Math.round(ad[k+ch]*(1-fade)+(ad[l+ch]*(1-t)+ad[r+ch]*t)*fade);
 }ctx.putImageData(ap,ax,ay);
 // V26: xóa riêng từng chấm cũ, giữ nguyên chữ DRESSCODE và đường chân trời.
 if(EVENT_HAS_PRINTED_DRESS){
  const radius=Math.ceil(c.width*.019), cy0=Math.round(c.height*.716);
  for(const center of [.437,.5,.563]){
   const cx0=Math.round(c.width*center), x0=cx0-radius,y0=cy0-radius;
   const size=2*radius+1, patch=ctx.getImageData(x0,y0,size,size), d=patch.data;
   const original=new Uint8ClampedArray(d);
   for(let yy=0;yy<size;yy++)for(let xx=0;xx<size;xx++){
    const dist=Math.hypot(xx-radius,yy-radius)/radius;
    if(dist>=1)continue;
    const alpha=Math.min(1,(1-dist)/.19), t=yy/(size-1), k=(yy*size+xx)*4;
    for(let ch=0;ch<3;ch++){
     const value=original[xx*4+ch]*(1-t)+original[((size-1)*size+xx)*4+ch]*t;
     d[k+ch]=Math.round(original[k+ch]*(1-alpha)+value*alpha);
    }
   }
   ctx.putImageData(patch,x0,y0);
  }
 }
 // Cắt mép ảnh nguồn thực sự, thay vì clip CSS để lộ dải viền.
 const crop=document.createElement('canvas');crop.width=c.width;crop.height=c.height;
 const cx=Math.ceil(c.width*.017),cy=Math.ceil(c.height*.009);
 crop.getContext('2d').drawImage(c,cx,cy,c.width-2*cx,c.height-2*cy,0,0,c.width,c.height);
 crop.className='eventArtwork';crop.setAttribute('role','img');crop.setAttribute('aria-label','Thông tin sự kiện');return crop;
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function overlay(f,cls,x,y,w,h){const n=el('div','overlay '+cls);Object.assign(n.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});f.append(n);return n;}
function status(sec,msg,retry){const n=el('div','status',msg);n.setAttribute('role','status');if(retry){const b=el('button','btn','Thử lại');b.onclick=retry;n.append(b);}sec.replaceChildren(n);}
function asset(key){if(a[key])return Promise.resolve(a[key]);if(!available.has(key)&&key!=='PAGE_THANKYOU')return Promise.resolve('');if(jobs[key])return jobs[key];jobs[key]=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Quá thời gian tải dữ liệu')),25000);yepApi({k:data.k,asset:key}).then(v=>{clearTimeout(timer);if(v)a[key]=v;resolve(v||'')},e=>{clearTimeout(timer);reject(e)});});return jobs[key];}
async function picture(src){if(!src)throw Error('Chưa có ảnh');const i=new Image();i.src=src;if(i.decode){let timer;try{await Promise.race([i.decode(),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('Quá thời gian tải ảnh')),20000)})]);}finally{clearTimeout(timer);}}else await new Promise((ok,no)=>{if(i.complete)return i.naturalWidth?ok():no(Error('Ảnh lỗi'));i.onload=ok;i.onerror=no;});if(!i.naturalWidth)throw Error('Ảnh lỗi');return i;}
function nextId(id){const i=order.findIndex(x=>x[0]===id);return order.slice(i+1).find(x=>pages[x[0]])?.[0];}
function nav(f,id){const next=nextId(id);if(!next)return;const b=el('button','nav','Tiếp tục ↓');b.onclick=()=>go(next);f.append(b);}
let navigating=false;
async function go(id){if(navigating||!pages[id])return;navigating=true;try{const sec=pages[id];sec.hidden=false;await prepare(id);sec.scrollIntoView({behavior:reduced.matches?'instant':'smooth'});}finally{navigating=false;}}
function hot(f,zone,label,fn){const b=el('button','overlay hot',label);b.setAttribute('aria-label',label);const [x,y,w,h]=zone;Object.assign(b.style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%'});b.onclick=fn;f.append(b);}
function zoom(src){const d=el('dialog'),i=el('img'),b=el('button','btn','Đóng');i.src=src;i.alt='Sơ đồ chỗ ngồi';b.onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.append(i,b);document.body.append(d);d.showModal();}

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(hover:hover) and (pointer:fine)');
const motionObserver=new IntersectionObserver(entries=>{for(const entry of entries){const sec=entry.target,active=entry.isIntersecting&&entry.intersectionRatio>=.55;const was=sec.classList.contains('motion-active');sec.classList.toggle('motion-active',active);const f=sec.querySelector('.frame');if(active&&!was&&f)enterMotion(f);if(!active&&f){if(f.clearEnter53)f.clearEnter53();f.classList.remove('motion-enter');if(f.resetTilt53)f.resetTilt53();else f.style.transform='';if(f.replayToast48)f.classList.remove('toast48-playing','toast48-done');}}},{root:main,threshold:[.55]});
function enterMotion(f){if(reduced.matches)return;if(f.replayToast48)f.replayToast48();if(f.clearEnter53)f.clearEnter53();f.classList.remove('motion-enter');void f.offsetWidth;f.classList.add('motion-enter');let timer;const clear=()=>{clearTimeout(timer);f.removeEventListener('animationend',done);f.removeEventListener('animationcancel',done);f.classList.remove('motion-enter');f.clearEnter53=null;};const done=e=>{if(e.target===f&&e.animationName==='cinematic-in')clear();};f.clearEnter53=clear;f.addEventListener('animationend',done);f.addEventListener('animationcancel',done);timer=setTimeout(clear,1250);}
function installTilt53(f,sec){let raf=0,px=0,py=0;const reset=()=>{if(raf)cancelAnimationFrame(raf);raf=0;f.style.transform='';};f.resetTilt53=reset;sec.addEventListener('pointermove',e=>{if(reduced.matches||e.pointerType==='touch'||!sec.classList.contains('motion-active')||f.classList.contains('motion-enter')||f.classList.contains('motion-open'))return;const r=sec.getBoundingClientRect(),w=f.offsetWidth,h=f.offsetHeight;const left=r.left+(r.width-w)/2,top=r.top+(r.height-h)/2;if(e.clientX<left||e.clientX>left+w||e.clientY<top||e.clientY>top+h){reset();return;}px=Math.max(-.5,Math.min(.5,(e.clientX-left)/w-.5));py=Math.max(-.5,Math.min(.5,(e.clientY-top)/h-.5));if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(!sec.classList.contains('motion-active')||f.classList.contains('motion-enter')||f.classList.contains('motion-open')||reduced.matches)return;f.style.transform='rotateY('+(px*14)+'deg) rotateX('+(-py*10)+'deg)';});},{passive:true});sec.addEventListener('pointerleave',reset);sec.addEventListener('pointercancel',reset);window.addEventListener('blur',reset);}

// Sao chép vùng phong bì từ chính ảnh bìa; làm mềm mép để chuyển động không lộ khung cắt.
// V21: detect the complete rectangular envelope, including its darker lower folds.
function findEnvelopeBox(d,w,h){
 const warm=(x,y)=>{const k=(y*w+x)*4,r=d[k],g=d[k+1],b=d[k+2];return r>=115&&g>=92&&b>=65&&r>=g-8&&g>=b-8&&r-b>=12;};
 const rows=[];
 for(let y=Math.floor(h*.25);y<Math.floor(h*.92);y++){
  let l=w,r=-1,count=0;
  for(let x=Math.floor(w*.08);x<Math.ceil(w*.92);x++)if(warm(x,y)){l=Math.min(l,x);r=x;count++;}
  if(r-l>=w*.35&&r-l<=w*.85&&l<w*.5&&r>w*.5&&count>=(r-l+1)*.68)rows.push({y,l,r:r+1});
 }
 const groups=[];for(const row of rows){let g=groups[groups.length-1];if(!g||row.y-g[g.length-1].y>Math.max(2,h*.035)){g=[];groups.push(g);}g.push(row);}
 const med=v=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)];
 const candidates=groups.filter(g=>g.length>=h*.07).map(g=>{const l=med(g.map(q=>q.l)),r=med(g.map(q=>q.r)),t=g[0].y,b=g[g.length-1].y+1;const stable=g.filter(q=>Math.abs(q.l-l)<w*.025&&Math.abs(q.r-r)<w*.025).length/g.length;return {l,r,t,b,stable,score:g.length*stable};}).filter(q=>q.stable>.72&&(q.b-q.t)/h<.38&&(q.b-q.t)/(q.r-q.l)>.28&&(q.b-q.t)/(q.r-q.l)<1.2).sort((a,b)=>b.score-a.score);
 if(!candidates.length)return null;
 const {l,r,t,b}=candidates[0];return [l/w*100,t/h*100,(r-l)/w*100,(b-t)/h*100];
}
// V33: local breathing deformation; no duplicate envelope or moving Earth.
function addEnvelopeBreath(f){
 if(reduced.matches)return;
 const img=f.querySelector(':scope > img');if(!img||!img.naturalWidth)return;
 // V34: mask the exact silhouette of the embedded V33 envelope. No rectangular background warp.
 const layer=el('div','envelope-breath-only');layer.setAttribute('aria-hidden','true');
 const copy=img.cloneNode(false);copy.alt='';copy.removeAttribute('id');layer.append(copy);f.append(layer);
}
function addEnvelopeFloat(f){
 if(reduced.matches)return;
 // The new artwork already contains a golden orbit. Animate only highlights along it.
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 928 1646');svg.setAttribute('class','golden-orbit');svg.setAttribute('aria-hidden','true');svg.setAttribute('preserveAspectRatio','none');
 const path='M127 1070 C15 1008 165 895 205 869 C390 747 709 594 817 686 C960 805 667 975 425 1057 C292 1102 175 1101 127 1070 Z';
 svg.innerHTML=("<defs><radialGradient id=\"v32halo\"><stop stop-color=\"#fff4d0\" stop-opacity=\".85\"/><stop offset=\"1\" stop-color=\"#ffd78c\" stop-opacity=\"0\"/></radialGradient></defs><g><circle r=\"19\" fill=\"url(#v32halo)\"/><circle r=\"3.3\" fill=\"#fff7e0\"/><animateMotion dur=\"5.8s\" repeatCount=\"indefinite\" path=\"" + (path) + "\"/></g><g><circle r=\"12\" fill=\"url(#v32halo)\"/><circle r=\"2\" fill=\"#fff7e0\"/><animateMotion dur=\"5.8s\" begin=\"-2.9s\" repeatCount=\"indefinite\" path=\"" + (path) + "\"/></g><circle cx=\"475\" cy=\"900\" r=\"49\" fill=\"none\" stroke=\"#ffe4a6\" stroke-width=\"3\" opacity=\".4\"><animate attributeName=\"opacity\" values=\".1;.85;.1\" dur=\"3s\" repeatCount=\"indefinite\"/></circle>");
 Object.assign(svg.style,{left:'0',top:'0',width:'100%',height:'100%'});f.append(svg);
}
// V23: trace the original golden motif from the supplied thank-you layout.
function addToastMotion(f){if(reduced.matches)return;const host=el('div');host.innerHTML=("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 464 824\" class=\"toast42\" aria-hidden=\"true\"><defs><linearGradient id=\"fluidGold42\" x2=\"0\" y2=\"1\"><stop stop-color=\"#e9d5b4\" stop-opacity=\".55\"/><stop offset=\"1\" stop-color=\"#b48c51\" stop-opacity=\".35\"/></linearGradient><radialGradient id=\"flashGold42\"><stop stop-color=\"#fff9e9\"/><stop offset=\"1\" stop-color=\"#f5e6cc\" stop-opacity=\"0\"/></radialGradient></defs><g class=\"glass42 left\"><defs><clipPath id=\"w42l\"><path d=\"M157 420 L174 418 L193 414 L215 402 L229 390 L227 410 L216 432 L204 446 L190 454 L181 458 L170 453 L161 445 L157 433 Z\"/></clipPath></defs><g clip-path=\"url(#w42l)\"><path d=\"M157 420 L174 418 L193 414 L215 402 L229 390 L227 410 L216 432 L204 446 L190 454 L181 458 L170 453 L161 445 L157 433 Z\" fill=\"url(#fluidGold42)\"/><image class=\"liquid42\" href=\"assets/toast/toast-1.webp\" width=\"464\" height=\"824\"/><path class=\"wave42\" d=\"M 157 421 Q 178 427 198 412 T 229 394\" fill=\"none\" stroke=\"#fff0d3\" stroke-width=\"1.2\" opacity=\".8\"/><circle class=\"bubble42\" cx=\"172\" cy=\"438\" r=\"0.7\" fill=\"#fff0d1\" style=\"--delay:-0.0s\"/><circle class=\"bubble42\" cx=\"183\" cy=\"433\" r=\"0.95\" fill=\"#fff0d1\" style=\"--delay:-0.23s\"/><circle class=\"bubble42\" cx=\"194\" cy=\"428\" r=\"1.2\" fill=\"#fff0d1\" style=\"--delay:-0.46s\"/><circle class=\"bubble42\" cx=\"180\" cy=\"438\" r=\"0.7\" fill=\"#fff0d1\" style=\"--delay:-0.6900000000000001s\"/><circle class=\"bubble42\" cx=\"191\" cy=\"433\" r=\"0.95\" fill=\"#fff0d1\" style=\"--delay:-0.92s\"/><circle class=\"bubble42\" cx=\"177\" cy=\"428\" r=\"1.2\" fill=\"#fff0d1\" style=\"--delay:-1.1500000000000001s\"/><circle class=\"bubble42\" cx=\"188\" cy=\"438\" r=\"0.7\" fill=\"#fff0d1\" style=\"--delay:-1.3800000000000001s\"/><circle class=\"bubble42\" cx=\"174\" cy=\"433\" r=\"0.95\" fill=\"#fff0d1\" style=\"--delay:-1.61s\"/></g><image href=\"assets/toast/toast-2.webp\" width=\"464\" height=\"824\"/></g><g class=\"glass42 right\"><defs><clipPath id=\"w42r\"><path d=\"M307 420 L290 418 L271 414 L249 402 L235 390 L237 410 L248 432 L260 446 L274 454 L283 458 L294 453 L303 445 L307 433 Z\"/></clipPath></defs><g clip-path=\"url(#w42r)\"><path d=\"M307 420 L290 418 L271 414 L249 402 L235 390 L237 410 L248 432 L260 446 L274 454 L283 458 L294 453 L303 445 L307 433 Z\" fill=\"url(#fluidGold42)\"/><image class=\"liquid42\" href=\"assets/toast/toast-3.webp\" width=\"464\" height=\"824\"/><path class=\"wave42\" d=\"M 235 394 Q 252 412 266 420 T 307 421\" fill=\"none\" stroke=\"#fff0d3\" stroke-width=\"1.2\" opacity=\".8\"/><circle class=\"bubble42\" cx=\"268\" cy=\"438\" r=\"0.7\" fill=\"#fff0d1\" style=\"--delay:-0.0s\"/><circle class=\"bubble42\" cx=\"279\" cy=\"433\" r=\"0.95\" fill=\"#fff0d1\" style=\"--delay:-0.23s\"/><circle class=\"bubble42\" cx=\"290\" cy=\"428\" r=\"1.2\" fill=\"#fff0d1\" style=\"--delay:-0.46s\"/><circle class=\"bubble42\" cx=\"276\" cy=\"438\" r=\"0.7\" fill=\"#fff0d1\" style=\"--delay:-0.6900000000000001s\"/><circle class=\"bubble42\" cx=\"287\" cy=\"433\" r=\"0.95\" fill=\"#fff0d1\" style=\"--delay:-0.92s\"/><circle class=\"bubble42\" cx=\"273\" cy=\"428\" r=\"1.2\" fill=\"#fff0d1\" style=\"--delay:-1.1500000000000001s\"/><circle class=\"bubble42\" cx=\"284\" cy=\"438\" r=\"0.7\" fill=\"#fff0d1\" style=\"--delay:-1.3800000000000001s\"/><circle class=\"bubble42\" cx=\"270\" cy=\"433\" r=\"0.95\" fill=\"#fff0d1\" style=\"--delay:-1.61s\"/></g><image href=\"assets/toast/toast-4.webp\" width=\"464\" height=\"824\"/></g><circle class=\"flash42\" cx=\"232\" cy=\"385\" r=\"18\" fill=\"url(#flashGold42)\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1.9\" ry=\"2.755\" fill=\"#f5e6cc\" style=\"--dx:-22px;--dy:-34px;--delay:0s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1.5\" ry=\"2.175\" fill=\"#f5e6cc\" style=\"--dx:13px;--dy:-43px;--delay:0.02s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1.2\" ry=\"1.74\" fill=\"#f5e6cc\" style=\"--dx:-38px;--dy:-20px;--delay:0.07s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1.3\" ry=\"1.885\" fill=\"#f5e6cc\" style=\"--dx:32px;--dy:-25px;--delay:0.04s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1.7\" ry=\"2.465\" fill=\"#f5e6cc\" style=\"--dx:0px;--dy:-55px;--delay:0.02s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1.2\" ry=\"1.74\" fill=\"#f5e6cc\" style=\"--dx:-10px;--dy:-21px;--delay:0.1s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1\" ry=\"1.45\" fill=\"#f5e6cc\" style=\"--dx:46px;--dy:-15px;--delay:0.08s\"/><ellipse class=\"drop42\" cx=\"232\" cy=\"385\" rx=\"1\" ry=\"1.45\" fill=\"#f5e6cc\" style=\"--dx:-49px;--dy:-10px;--delay:0.06s\"/></svg>");const toast=host.firstElementChild;f.append(toast);const final=f.toastFinal;if(final){final.classList.add('toast48-final');f.append(final);}f.replayToast48=function(){f.classList.remove('toast48-playing','toast48-done');void f.offsetWidth;f.classList.add('toast48-playing');};toast.addEventListener('animationend',function(e){if(e.target!==toast||e.animationName!=='toast48Clock')return;if(f.classList.contains('toast48-playing')){f.classList.remove('toast48-playing');f.classList.add('toast48-done');}});}
function decorateMotion(f,id){const stars=el('div','fx-stars');stars.setAttribute('aria-hidden','true');for(let j=0;j<(id==='cover'?36:22);j++){const dot=el('i');dot.style.left=(3+(j*37)%94)+'%';dot.style.top=(5+(j*23)%87)+'%';dot.style.setProperty('--sz',(j%5===0?3.5:2)+'px');dot.style.setProperty('--dur',(3+j%5)+'s');dot.style.setProperty('--delay',(-j*.37)+'s');stars.append(dot);}for(let j=0;j<3;j++){const c=el('b','fx-comet');c.style.left=(8+j*30)+'%';c.style.top=(22+j*23)+'%';c.style.setProperty('--delay',(-j*1.7)+'s');stars.append(c);}f.append(stars);if(id==='cover'){try{addEnvelopeBreath(f);}catch(e){console.warn('Envelope breath',e);}addEnvelopeFloat(f);}if(id==='thank'){try{addToastMotion(f);}catch(e){console.warn('Toast motion',e);}}}

// Tọa độ trên ảnh nguồn theo mẫu hiện tại, quy đổi theo phép cắt viền của cleanEventDress.
function addPrintedDress(f,img){
 const cx=Math.ceil(img.naturalWidth*.017)/img.naturalWidth,cy=Math.ceil(img.naturalHeight*.009)/img.naturalHeight;
 const px=x=>(x-cx)/(1-2*cx)*100,py=y=>(y-cy)/(1-2*cy)*100;
 const dots=[[.415,.716,'#ffffff','Trắng'],[.5,.716,'#142b50','Xanh navy'],[.585,.716,'#000000','Đen']];
 for(const [x,y,color,label] of dots){
  const dot=el('span','printedSwatch');Object.assign(dot.style,{left:px(x)+'%',top:py(y)+'%',background:color});dot.setAttribute('aria-hidden','true');f.append(dot);
  const text=el('span','printedSwatchLabel',label);Object.assign(text.style,{left:px(x)+'%',top:'calc('+py(y)+'% + 2.9cqw)'});f.append(text);
 }
}


// V57: replace printed pixels before drawing original brand assets; no duplicate overlays.
const BRAND_PATCHES57={"BUILTIN_SEATING_SRC":[{"key":"LOGO_ANT_GROUP","patch":[37,23,132,94],"box":[43,29,120,82],"src":"assets/brand/seating-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[37,124,52,65],"box":[43,130,40,53],"src":"assets/brand/seating-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[112,121,55,66],"box":[118,127,43,54],"src":"assets/brand/seating-logo-beta-music.png"}],"BUILTIN_AGENDA_SRC":[{"key":"LOGO_ANT_GROUP","patch":[37,23,132,94],"box":[43,29,120,82],"src":"assets/brand/agenda-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[37,124,52,65],"box":[43,130,40,53],"src":"assets/brand/agenda-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[112,121,55,66],"box":[118,127,43,54],"src":"assets/brand/agenda-logo-beta-music.png"}],"BUILTIN_COVER_SRC":[{"key":"LOGO_ANT_GROUP","patch":[392,47,156,110],"box":[398,53,144,98],"src":"assets/brand/cover-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[393,168,59,76],"box":[399,174,47,64],"src":"assets/brand/cover-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[481,165,61,77],"box":[487,171,49,65],"src":"assets/brand/cover-logo-beta-music.png"},{"key":"LOGO_ENVELOPE_SEAL","patch":[450,890,62,47],"box":[454,894,54,39],"src":"assets/brand/cover-logo-envelope-seal.png"}],"BUILTIN_GUEST_SRC":[{"key":"LOGO_ANT_GROUP","patch":[37,23,132,94],"box":[43,29,120,82],"src":"assets/brand/guest-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[37,124,52,65],"box":[43,130,40,53],"src":"assets/brand/guest-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[112,121,55,66],"box":[118,127,43,54],"src":"assets/brand/guest-logo-beta-music.png"}],"BUILTIN_EVENT_SRC":[{"key":"LOGO_ANT_GROUP","patch":[37,23,132,94],"box":[43,29,120,82],"src":"assets/brand/guest-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[37,124,52,65],"box":[43,130,40,53],"src":"assets/brand/guest-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[112,121,55,66],"box":[118,127,43,54],"src":"assets/brand/guest-logo-beta-music.png"}],"BUILTIN_THANK_SRC":[{"key":"LOGO_ANT_GROUP","patch":[392,47,156,110],"box":[398,53,144,98],"src":"assets/brand/thank-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[393,168,59,76],"box":[399,174,47,64],"src":"assets/brand/thank-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[481,165,61,77],"box":[487,171,49,65],"src":"assets/brand/thank-logo-beta-music.png"}],"BUILTIN_THANK_STATIC":[{"key":"LOGO_ANT_GROUP","patch":[392,47,156,110],"box":[398,53,144,98],"src":"assets/brand/thank-static-logo-ant-group.png"},{"key":"LOGO_ANT_EDU","patch":[393,168,59,76],"box":[399,174,47,64],"src":"assets/brand/thank-static-logo-ant-edu.png"},{"key":"LOGO_BETA_MUSIC","patch":[481,165,61,77],"box":[487,171,49,65],"src":"assets/brand/thank-static-logo-beta-music.png"}]};
const BRAND_KEYS57=['LOGO_ANT_GROUP','LOGO_ANT_EDU','LOGO_BETA_MUSIC','LOGO_ENVELOPE_SEAL'];
let brandPromise57;
function loadBrands57(){
 if(!brandPromise57)brandPromise57=Promise.all(BRAND_KEYS57.map(async key=>{
  try{if(!available.has(key)&&!a[key])return [key,null];return [key,await picture(await asset(key))];}
  catch(e){console.warn('Logo '+key,e);return [key,null];}
 })).then(Object.fromEntries);
 return brandPromise57;
}
function trimBrand57(im,seal){
 const c=document.createElement('canvas');const scale=Math.min(1,1200/Math.max(im.naturalWidth,im.naturalHeight));c.width=Math.max(1,Math.round(im.naturalWidth*scale));c.height=Math.max(1,Math.round(im.naturalHeight*scale));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,c.width,c.height);
 const w=c.width,h=c.height,d=ctx.getImageData(0,0,w,h).data;let l=w,t=h,r=-1,b=-1;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let yes=d[i+3]>25;if(seal)yes=yes&&Math.min(d[i],d[i+1],d[i+2])<215;if(yes){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);}}
 if(r<l||b<t)return {im:c,x:0,y:0,w,h};return {im:c,x:l,y:t,w:r-l+1,h:b-t+1};
}
const SPLIT_HEADER62={"BUILTIN_COVER_SRC":"assets/header/cover.png","BUILTIN_THANK_SRC":"assets/header/thank.png","BUILTIN_THANK_STATIC":"assets/header/thank-static.png"};
async function replaceBrands57(img,name){
 const entries=BRAND_PATCHES57[name];if(!entries)return img;
 const logos=await loadBrands57();if(!entries.some(e=>logos[e.key]))return img;
 const c=document.createElement('canvas'),w=img.naturalWidth,h=img.naturalHeight;c.width=w*2;c.height=h*2;const ctx=c.getContext('2d');ctx.scale(2,2);ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,w,h);
 const cuts={};for(const e of entries){if(logos[e.key])try{cuts[e.key]=trimBrand57(logos[e.key],e.key==='LOGO_ENVELOPE_SEAL');}catch(err){console.warn('Logo crop',err);}}
 const center=name.includes('COVER')||name.includes('THANK');const subW=center?76:62;let commonH=center?64:53;for(const key of ['LOGO_ANT_EDU','LOGO_BETA_MUSIC']){const cut=cuts[key];if(cut)commonH=Math.min(commonH,subW*cut.h/cut.w);}
 const split62=Object.prototype.hasOwnProperty.call(SPLIT_HEADER62,name);
 const boxes62={LOGO_ANT_GROUP:[43,53,144,98],LOGO_ANT_EDU:[726,70,76,64],LOGO_BETA_MUSIC:[821,70,76,64]};
 if(split62){if(!Object.keys(boxes62).every(k=>cuts[k]))return img;try{ctx.drawImage(await picture(SPLIT_HEADER62[name]),370,25,200,235);}catch(err){console.warn('Header V62',err);return img;}}
 for(const e of entries){const logo=logos[e.key];if(!logo||!cuts[e.key])continue;
  try{const patch=await picture(e.src);const seal=e.key==='LOGO_ENVELOPE_SEAL';const cut=cuts[e.key];const [x,y,bw,bh]=(split62&&boxes62[e.key])||e.box;
   // Same visible height for both subsidiary marks; preserve each logo's aspect ratio.
   const sub=e.key==='LOGO_ANT_EDU'||e.key==='LOGO_BETA_MUSIC';const maxH=sub?commonH:bh;
   const maxW=sub?(name.includes('COVER')||name.includes('THANK')?76:62):bw;
   const k=Math.min(maxW/cut.w,maxH/cut.h),dw=cut.w*k,dh=cut.h*k;
   if(!split62||!boxes62[e.key])ctx.drawImage(patch,...e.patch);ctx.drawImage(cut.im,cut.x,cut.y,cut.w,cut.h,x+(bw-dw)/2,y+(bh-dh)/2,dw,dh);
  }catch(err){console.warn('Giữ logo cũ nếu thay thế thất bại',e.key,err);if(split62&&boxes62[e.key])return img;}
 }
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)return img;
 const url=URL.createObjectURL(blob);try{return await picture(url);}catch(e){URL.revokeObjectURL(url);return img;}
}
async function mount(id,f,img){
 // V64: editable agenda text; original frames and star dividers retained in clean artwork.
 if(id==='agenda'){
 const rows=[["16:30 – 17:00", "Đón khách & Check-in"], ["17:10 – 17:25", "Văn nghệ mở màn & Khai mạc"], ["17:25 – 17:30", "Dấu ấn hành trình 2026"], ["17:30 – 17:55", "Lễ vinh danh"], ["18:10 – 18:50", "Khai tiệc & Giao lưu"], ["18:55 – 19:20", "Gameshow - Lucky Draw"], ["19:25 – 20:25", "DJ Show – Bùng nổ cảm xúc"], ["20:25 – 21:00", "Giao lưu & Bế mạc"]];
 rows.forEach(([time,label],i)=>{
 const y=450+i*84;
 const t=overlay(f,'agenda64time',130/928*100,(y-25)/1648*100,232/928*100,50/1648*100);t.textContent=time;
 const d=overlay(f,'agenda64label',425/928*100,(y-29)/1648*100,485/928*100,50/1648*100);d.textContent=label;
 });
 }


 if(id==='thank'){const t=overlay(f,'thank54line',3,31.15,94,4.9);t.textContent='CÙNG NÂNG LY';t.style.fontSize='5.9cqw';const b=overlay(f,'thank54line',2,36.2,96,4.5);b.textContent='CHÀO ĐÓN HÀNH TRÌNH MỚI';b.style.fontSize='4.5cqw';}

 if(id==='cover'){const open=async()=>{if(f.dataset.opening)return;f.dataset.opening='1';startMusic55();const buttons=[...f.querySelectorAll('.hot')];buttons.forEach(b=>b.disabled=true);try{await prepare('guest');if(!reduced.matches){f.style.transform='';f.classList.remove('motion-enter');f.classList.add('motion-open');await new Promise(r=>setTimeout(r,850));}await go('guest');if(!reduced.matches)await new Promise(r=>setTimeout(r,500));}finally{f.classList.remove('motion-open');delete f.dataset.opening;buttons.forEach(b=>b.disabled=false);}};COVER_ZONES.forEach(z=>hot(f,z,'Mở thư mời',open));return;}
 if(id==='guest'){
 const g=GUEST_LAYOUT,h=g.diameter*img.naturalWidth/img.naturalHeight;const halo=overlay(f,'gala-halo',g.centerX-g.diameter/2-.8,g.centerY-h/2-.45,g.diameter+1.6,h+.9);halo.setAttribute('aria-hidden','true');const av=overlay(f,'portrait',g.centerX-g.diameter/2,g.centerY-h/2,g.diameter,h);
 const initials=(data.name||'').trim().split(/\s+/).slice(-2).map(x=>x[0]||'').join('').toUpperCase();
 if(available.has('AVATAR')){try{const p=await picture(await asset('AVATAR'));p.alt='Ảnh khách mời';av.append(p);}catch(e){av.textContent=initials;}}else av.textContent=initials;
 const info=overlay(f,'guesttext',g.textX,g.textY,g.textW,g.textH);const n=el('strong','',name);n.style.fontSize=(name.length>38?4.5:name.length>28?5.1:name.length>20?5.8:6.5)+'cqw';info.append(n);[data.title,data.company].filter(Boolean).forEach(t=>info.append(el('span','',t)));
 }
 if(id==='event'){for(const [x,y,w,h,label,size,color] of [[14.439655172413794, 22.69417, 19.82758620689655, 3.3980582524271843, "Thứ Sáu", 4.7, "#f5e6cc"], [66.8103448275862, 22.69417, 21.767241379310345, 3.3980582524271843, "01.2027", 4.7, "#f5e6cc"], [35.3448275862069, 33.98058, 17.24137931034483, 3.1553398058252426, "Thời gian", 3.65, "#fff"], [58.83620689655172, 33.49515, 19.612068965517242, 4.490291262135923, "16:30", 6.6, "#f5e6cc"], [35.12931034482759, 41.62621, 43.53448275862069, 3.1553398058252426, "Nhà hàng Thanh Thủy", 4.15, "#f5e6cc"], [35.775862068965516, 44.93629, 38.146551724137936, 2.4271844660194173, "CT1B – 609 Trương Định", 3.25, "#fff"], [42.241379310344826, 53.39806, 23.275862068965516, 2.4271844660194173, "Xem chỉ đường", 3.3, "#f5e6cc"], [36.637931034482754, 60.31553, 26.72413793103448, 2.4271844660194173, "DRESSCODE", 3.15, "#f5e6cc"], [25.21551724137931, 70.02427, 11.85344827586207, 2.4271844660194173, "Trắng", 2.85, "#fff"], [41.810344827586206, 70.02427, 16.594827586206897, 2.4271844660194173, "Xanh navy", 2.85, "#fff"], [65.08620689655173, 70.02427, 8.620689655172415, 2.4271844660194173, "Đen", 2.85, "#fff"]]){const t=overlay(f,'eventLiveText'+(label==='DRESSCODE'?' dressLive':''),x,y,w,h);t.textContent=label;t.style.fontSize=size+'cqw';t.style.color=color;}}
 if(id==='event'&&a.MAP_URL){const l=el('a','overlay hot','Xem chỉ đường');l.href=a.MAP_URL;l.target='_blank';l.rel='noopener noreferrer';l.setAttribute('aria-label','Xem chỉ đường');Object.assign(l.style,{left:'30%',top:'52.2%',width:'40%',height:'5.2%'});f.append(l);}
 if(id==='seating'){img.alt='Sơ đồ chỗ ngồi – nhấn để phóng to';img.style.cursor='zoom-in';img.tabIndex=0;img.onclick=()=>zoom(img.src);img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();zoom(img.src);}};}
 if(id==='guest'||id==='event'||id==='agenda'||id==='seating'){const next=nextId(id);if(next)hot(f,[35,90.5,30,6.5],'Tiếp tục',()=>go(next));}else if(id!=='thank')nav(f,id);
}
main.replaceChildren();main.scrollTop=0;for(const [id,key] of order){if(!['cover','guest','event','agenda','seating','thank'].includes(id)&&!available.has(key)&&!a[key])continue;const s=el('section');s.id=id;pages[id]=s;s.hidden=id!=='cover';status(s,'Đang tải thư mời…');main.append(s);motionObserver.observe(s);}
async function prepare(id){if(!pages[id])return false;if(ready[id])return true;if(pageJobs[id])return pageJobs[id];const sec=pages[id],key=order.find(x=>x[0]===id)[1];pageJobs[id]=(async()=>{try{const src=id==='cover'?BUILTIN_COVER_SRC:id==='guest'?BUILTIN_GUEST_SRC:id==='event'?BUILTIN_EVENT_SRC:id==='agenda'?BUILTIN_AGENDA_SRC:id==='seating'?BUILTIN_SEATING_SRC:id==='thank'?(reduced.matches?BUILTIN_THANK_STATIC:BUILTIN_THANK_SRC):await asset(key);let img=await picture(src);const brandName={cover:'BUILTIN_COVER_SRC',guest:'BUILTIN_GUEST_SRC',event:'BUILTIN_EVENT_SRC',agenda:'BUILTIN_AGENDA_SRC',seating:'BUILTIN_SEATING_SRC',thank:reduced.matches?'BUILTIN_THANK_STATIC':'BUILTIN_THANK_SRC'}[id];try{img=await replaceBrands57(img,brandName);}catch(e){console.warn('Logo V57',e);}img.alt='Thiệp mời – '+key;const f=el('div','frame');f.style.aspectRatio=img.naturalWidth+'/'+img.naturalHeight;f.style.width='min(100vw, '+(100*img.naturalWidth/img.naturalHeight)+'dvh)';f.append(img);await mount(id,f,img);if(id==='thank'&&!reduced.matches){f.toastFinal=await replaceBrands57(await picture(BUILTIN_THANK_STATIC),'BUILTIN_THANK_STATIC');f.toastFinal.alt=img.alt;}try{decorateMotion(f,id)}catch(e){console.warn("Hiệu ứng",id,e)}sec.replaceChildren(f);scheduleMusicPosition59();installTilt53(f,sec);if(sec.classList.contains('motion-active'))enterMotion(f);ready[id]=true;return true;}catch(e){console.warn(key,e);status(sec,id==='thank'?'Chưa tải được ảnh lời cảm ơn. Vui lòng thử lại hoặc liên hệ Ban tổ chức.':'Chưa tải được thiết kế. Vui lòng thử lại.',()=>{if(id!=='cover'){delete jobs[key];delete a[key];}if(id==='guest'){delete jobs.AVATAR;delete a.AVATAR;}prepare(id);});return false;}finally{delete pageJobs[id];}})();return pageJobs[id];}
async function start(){// Bìa và thư mời tải đồng thời; không dựng thiệp dự phòng.
 main.scrollTop=0;const ok=await prepare('cover');if(!ok)return;main.scrollTop=0;for(const id of Object.keys(pages))pages[id].hidden=false;requestAnimationFrame(()=>{if(!navigating&&main.scrollTop<main.clientHeight*.5)main.scrollTop=0;});await prepare('guest');for(const [id] of order.slice(2))if(pages[id])await prepare(id);
}start().catch(e=>{console.error(e);if(pages.cover&&!ready.cover)status(pages.cover,'Chưa tải được thư mời. Vui lòng thử lại.',()=>location.reload());});
// V55: background music is independent of page rendering.
const music55 = {wanted:true, opened:false, loading:null, loaded:false, failed:false, blocked:false, ramp:0, attempt:0};
const audio55=$('audio'), button55=$('music');
const hasMusic55=available.has('BACKGROUND_MUSIC') || !!a.BACKGROUND_MUSIC;
// V59: one persistent music control, aligned to the visible invitation frame.
let musicPositionRaf59=0;
function positionMusic59(){
 musicPositionRaf59=0;
 if(!hasMusic55)return;
 const viewport=main.getBoundingClientRect();
 const center=viewport.top+viewport.height/2;
 const sections=Object.values(pages).filter(sec=>!sec.hidden);
 let current=null,best=Infinity;
 for(const sec of sections){const r=sec.getBoundingClientRect();const d=Math.abs((r.top+r.bottom)/2-center);if(d<best){best=d;current=sec;}}
 const f=current&&current.querySelector('.frame');
 if(!f){button55.style.visibility='hidden';return;}
 const r=current.getBoundingClientRect();
 const rightEdge=r.left+(r.width+f.offsetWidth)/2;
 const bottomEdge=viewport.top+(viewport.height+f.offsetHeight)/2;
 button55.style.right=Math.max(14,window.innerWidth-rightEdge+14)+'px';
 button55.style.bottom=Math.max(14,window.innerHeight-bottomEdge+14)+'px';
 button55.style.visibility='visible';
}
function scheduleMusicPosition59(){if(!hasMusic55||musicPositionRaf59)return;musicPositionRaf59=requestAnimationFrame(positionMusic59);}
if(hasMusic55){
 main.addEventListener('scroll',scheduleMusicPosition59,{passive:true});
 window.addEventListener('resize',scheduleMusicPosition59,{passive:true});
 if(window.visualViewport)window.visualViewport.addEventListener('resize',scheduleMusicPosition59,{passive:true});
 if(typeof ResizeObserver!=='undefined'){const ro=new ResizeObserver(scheduleMusicPosition59);ro.observe(main);}
 scheduleMusicPosition59();
}

function musicUi55(){
 if(!hasMusic55)return;
 button55.hidden=false;
 const playing=!audio55.paused && !audio55.ended;
 const label=playing?'Tắt nhạc':music55.loading?'Đang tải nhạc – nhấn để '+(music55.wanted?'tắt':'bật'):music55.failed?'Thử tải lại nhạc':music55.blocked?'Nhấn để phát nhạc':'Bật nhạc';
 button55.textContent=playing?'♫':music55.loading?'…':'♪';
 button55.title=label;button55.setAttribute('aria-label',label);button55.setAttribute('aria-pressed',String(playing));
}
function stopRamp55(){cancelAnimationFrame(music55.ramp);music55.ramp=0;}
function fade55(){stopRamp55();const start=performance.now();const tick=now=>{if(audio55.paused||!music55.wanted)return;audio55.volume=Math.max(0,Math.min(.4,.4*(now-start)/2000));if(now-start<2000)music55.ramp=requestAnimationFrame(tick);else music55.ramp=0;};music55.ramp=requestAnimationFrame(tick);}
function playMusic55(){
 if(!music55.wanted||!music55.loaded||!audio55.paused)return;
 const attempt=++music55.attempt;music55.blocked=false;audio55.volume=0;
 try{const result=audio55.play();Promise.resolve(result).then(()=>{if(attempt!==music55.attempt||!music55.wanted)return;musicUi55();}).catch(err=>{if(attempt!==music55.attempt||!music55.wanted)return;music55.blocked=true;console.warn('YEP music playback',err);musicUi55();});}catch(err){music55.blocked=true;console.warn('YEP music playback',err);musicUi55();}
}
function loadMusic55(){
 if(!hasMusic55||music55.loaded||music55.loading)return;
 music55.failed=false;
 // The generic asset loader caches rejected requests; clear only the audio entry on retry.
 delete jobs.BACKGROUND_MUSIC;
 music55.loading=Promise.resolve().then(()=>asset('BACKGROUND_MUSIC')).then(src=>{
 if(!src)throw Error('Chưa nhận được file nhạc');
 audio55.preload='auto';audio55.src=src;audio55.load();music55.loaded=true;
 }).catch(err=>{music55.failed=true;console.warn('YEP music load',err);}).finally(()=>{music55.loading=null;musicUi55();if(music55.loaded&&music55.wanted)playMusic55();});
 musicUi55();
}
function startMusic55(){if(!hasMusic55||!music55.wanted)return;music55.opened=true;if(music55.loaded)playMusic55();else loadMusic55();musicUi55();}
if(hasMusic55){
 audio55.loop=true;audio55.volume=.4;
 audio55.addEventListener('playing',()=>{if(!music55.wanted){audio55.pause();return;}if(audio55.volume<.4&&!music55.ramp)fade55();musicUi55();});
 audio55.addEventListener('pause',()=>{stopRamp55();musicUi55();});
 audio55.addEventListener('error',()=>{stopRamp55();music55.loaded=false;music55.failed=true;delete a.BACKGROUND_MUSIC;delete jobs.BACKGROUND_MUSIC;console.warn('YEP audio error',audio55.error);musicUi55();});
 button55.onclick=()=>{music55.opened=true;if(music55.failed||music55.blocked){music55.wanted=true;music55.blocked=false;if(music55.loaded)playMusic55();else loadMusic55();}else if(music55.wanted){music55.wanted=false;++music55.attempt;stopRamp55();audio55.pause();}else{music55.wanted=true;if(music55.loaded)playMusic55();else loadMusic55();}musicUi55();};
 // If autoplay permission expired during download, retry on the next genuine interaction.
 // V63: attempt audible autoplay on load; retry on trusted activation without overriding an explicit mute.
 const retryMusic63=e=>{if(!e.isTrusted||button55.contains(e.target)||!music55.wanted)return;if(music55.loaded&&audio55.paused)playMusic55();else if(music55.failed)loadMusic55();};
 document.addEventListener('click',retryMusic63);
 document.addEventListener('keydown',e=>{if(!e.repeat&&e.key!=='Escape')retryMusic63(e);});
 loadMusic55();
}

