'use strict';

// A folded sheet of sample points. The shader moves the sheet into its final pose once.
const welcomeMotion = (() => {
  const canvas = document.getElementById('particle-field');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const typed=document.querySelector('.typed');
  const title=typed.textContent;
  const finalTitle="数据星图 By 小笼 AI";
  const control=document.querySelector('.motion-control');
  const useRows=document.querySelectorAll('#use-directions > li');
  const metrics=document.createElement('canvas').getContext('2d');
  function alignCaret(){
    const style=getComputedStyle(typed);
    metrics.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    const glyph=metrics.measureText('新');
    const heading=typed.parentElement;
    heading.style.setProperty('--glyph-height',(glyph.actualBoundingBoxAscent+glyph.actualBoundingBoxDescent)+'px');
    heading.style.setProperty('--glyph-descent',glyph.actualBoundingBoxDescent+'px');
  }
  const caret=document.querySelector('.gold-caret');
  // One shared timeline keeps typing, folding, and particles in sync.
  const firstStart=650, eraseStart=1500, secondStart=2050, firstInterval=80, eraseInterval=70, secondInterval=95;
  const foldStart=600, foldStep=140, foldDuration=650;
  const foldEnd=foldStart+Math.max(0,useRows.length-1)*foldStep+foldDuration;
  const duration=4500;
  const progress=(time,start,length)=>Math.max(0,Math.min(1,(time-start)/length));
  const ease=value=>value*value*value*(value*(value*6-15)+10);
  typed.setAttribute('aria-hidden','true');
  typed.parentElement.setAttribute('aria-label',finalTitle);
  let paused=false, elapsed=0, last=0, lastFoldTime;
  function updateControl(){
    control.textContent=paused?'▷':'Ⅱ';
    control.title=paused?'播放粒子动画':'暂停粒子动画';
    control.setAttribute('aria-label',control.title);
  }
  control.onclick=()=>{
    paused=!paused;
    updateControl();
    last=performance.now();draw(last);
  };
  let frame, active = false, renderer;
  function makeRenderer() {
    const gl = canvas.getContext('webgl', {alpha:true, antialias:true});
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      attribute vec2 uv;
      uniform float phase, scale;
      varying float light, accent;
      void main() {
        float t=uv.x*.5+.5, a=t*6.8+.45+phase*.28, b=uv.y;
        float edge=b*(.08+.54*t);
        float x=uv.x*.98+edge*cos(a)*.23;
        float y=-.72+1.22*smoothstep(.24,.87,t)+.26*sin(7.4*t+phase*.12)+edge*sin(a);
        float z=cos(a)*b;
        gl_Position=vec4(x,y,0.,1.);
        gl_PointSize=scale*(1.5+.9*(.5+.5*z));
        light=.48+.32*(z*.5+.5);
        accent=smoothstep(.70,.99,uv.y)*smoothstep(-.5,.7,uv.x);
      }`);
    attach(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying float light,accent;
      uniform vec3 violet,lime;
      void main(){
        float disc=1.-smoothstep(.30,.50,length(gl_PointCoord-.5));
        gl_FragColor=vec4(mix(violet,lime,accent),disc*light);
      }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const points=[];
    for(let i=0;i<113;i++) for(let j=0;j<35;j++) points.push(i/56-1,j/17-1);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(points),gl.STATIC_DRAW);
    const uv=gl.getAttribLocation(program,'uv');
    gl.enableVertexAttribArray(uv);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0);
    gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const phase=gl.getUniformLocation(program,'phase'),scale=gl.getUniformLocation(program,'scale');
    function syncColors(){
      const style=getComputedStyle(document.documentElement);
      for(const name of ['violet','lime']){
        const hex=style.getPropertyValue('--'+name).trim();
        const channels=hex.slice(1).match(/../g).map(value=>parseInt(value,16)/255);
        gl.uniform3fv(gl.getUniformLocation(program,name),channels);
      }
    }
    syncColors();
    window.addEventListener('palettechange',()=>{syncColors();draw(performance.now())});
    return progress=>{
      const ratio=Math.min(devicePixelRatio,2);
      const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(phase,progress);gl.uniform1f(scale,ratio*Math.min(1,w/ratio/400));
      gl.drawArrays(gl.POINTS,0,points.length/2);
    };
  }
  function draw(now) {
    if(!active)return;
    cancelAnimationFrame(frame);
    if(!paused && !motion.matches && !document.hidden)elapsed+=Math.max(0,Math.min(now-last,80));
    last=now;
    if(motion.matches)elapsed=duration;
    let text;
    if(motion.matches) text=finalTitle;
    else if(elapsed<firstStart) text='';
    else if(elapsed<eraseStart) text=title.slice(0,Math.min(title.length,Math.floor((elapsed-firstStart)/firstInterval)+1));
    else if(elapsed<secondStart) text=title.slice(0,Math.max(0,title.length-Math.floor((elapsed-eraseStart)/eraseInterval)-1));
    else text=finalTitle.slice(0,Math.min(finalTitle.length,Math.floor((elapsed-secondStart)/secondInterval)+1));
    const finalStage=motion.matches || elapsed>=secondStart;
    if(typed.textContent!==text || (finalStage && text.length>4 && !typed.querySelector('.typed-credit'))) {
      if(finalStage && text.length>4){
        const credit=document.createElement('span');credit.className='typed-credit';credit.textContent=text.slice(4);
        typed.replaceChildren(document.createTextNode(text.slice(0,4)),credit);
      } else typed.textContent=text;
    }
    if(typed.parentElement.classList.contains('final-title')!==finalStage){typed.parentElement.classList.toggle('final-title',finalStage);alignCaret();}
    caret.style.opacity=!motion.matches && elapsed<firstStart && Math.floor(elapsed/160)%2===1?'0':'1';
    caret.classList.toggle('blinking',!motion.matches && elapsed>=secondStart+finalTitle.length*secondInterval);
    caret.style.animationPlayState=paused?'paused':'running';
    const phase=motion.matches?1:elapsed/1200;
    renderer?.(phase);
    const opacity=String(.32+.68*ease(progress(elapsed,500,2500)));
    if(canvas.style.opacity!==opacity)canvas.style.opacity=opacity;
    const foldTime=motion.matches?Infinity:Math.min(elapsed,foldEnd);
    if(foldTime!==lastFoldTime){
      useRows.forEach((row,index)=>{
        const amount=ease(progress(foldTime,foldStart+index*foldStep,foldDuration));
        row.style.transform='rotateX('+(-70*(1-amount))+'deg)';
        row.style.opacity=String(.6+.4*amount);
      });
      lastFoldTime=foldTime;
    }
    if(!paused && !motion.matches && !document.hidden)frame=requestAnimationFrame(draw);
  }
  document.addEventListener('visibilitychange',()=>{last=performance.now();draw(last)});
  new ResizeObserver(()=>{if(active){alignCaret();draw(performance.now())}}).observe(canvas);
  document.fonts.ready.then(()=>{if(active)alignCaret()});
  motion.addEventListener('change',()=>draw(performance.now()));
  return visible=>{
    if(active===visible)return;
    active=visible;cancelAnimationFrame(frame);
    if(!visible)return;
    renderer??=makeRenderer();
    canvas.classList.toggle('fallback-field',!renderer);
    alignCaret();last=performance.now();elapsed=0;paused=false;updateControl();draw(last);
  };
})();

(() => {
  const welcome = document.getElementById('welcome');
  const entry = welcome.querySelector('.enter-map');
  const loading = document.getElementById('atlas-entry-loading');
  const status = document.getElementById('atlas-entry-status');
  const message = loading.querySelector('p').textContent;
  const onWelcome = () => !location.hash || location.hash === '#welcome';
  let siteReady = false;
  let entryTimer;
  let welcomeScroll;

  if (onWelcome()) {
    document.body.classList.add('welcoming');
    welcome.hidden = false;
    welcomeMotion(true);
  }
  document.addEventListener('DOMContentLoaded', () => { siteReady = true; }, {once: true});

  function hideLoading() {
    clearTimeout(entryTimer);
    document.removeEventListener('DOMContentLoaded', enterMap);
    loading.hidden = true;
    status.textContent = '';
    welcome.inert = false;
  }

  function cancelEntry() {
    if (loading.hidden) return;
    hideLoading();
    if (onWelcome()) welcomeMotion(true);
  }

  function enterMap() {
    hideLoading();
    const oldURL = location.href;
    history.replaceState({...history.state, welcomeScroll}, '');
    history.pushState(null, '', entry.hash);
    window.dispatchEvent(new HashChangeEvent('hashchange', {oldURL, newURL: location.href}));
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    document.querySelector('.direction-links [aria-current]')?.focus({preventScroll: true});
  }

  entry.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!loading.hidden) return;
    welcomeScroll = scrollY;
    welcome.inert = true;
    welcomeMotion(false);
    loading.hidden = false;
    status.textContent = message;
    window.scrollTo({top: 0, left: 0, behavior: 'instant'});
    entryTimer = setTimeout(() => {
      if (siteReady) enterMap();
      else document.addEventListener('DOMContentLoaded', enterMap, {once: true});
    }, 2400);
  });

  window.addEventListener('hashchange', cancelEntry);
  window.addEventListener('popstate', event => {
    cancelEntry();
    const top = event.state?.welcomeScroll;
    if (!onWelcome() || !Number.isFinite(top)) return;
    requestAnimationFrame(() => {
      if (onWelcome()) window.scrollTo({top, left: 0, behavior: 'instant'});
    });
  });
  window.addEventListener('pagehide', cancelEntry);
  document.querySelector('.site-header .brand').addEventListener('click', cancelEntry);
})();
