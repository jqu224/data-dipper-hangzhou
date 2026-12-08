'use strict';
(() => {
  // Keep the stored IDs so existing theme preferences survive the palette update.
  const presets = [
    {
      id: 'ic', name: '琥珀', colors: ['#14456e', '#e19f00', '#18181b'],
      action: '#7a5600', wash: '#fffaf0',
      nodes: [
        ['#e19f00', '#9d6e00'], ['#7db3e0', '#14456e'],
        ['#a1a1aa', '#3f3f46'], ['#96b895', '#2f6b2e'],
        ['#e6b0ac', '#b3261e'], ['#d4c19b', '#6e4c00']
      ]
    },
    {
      id: 'forest', name: '呆蓝', colors: ['#3b4d5e', '#5e9dcf', '#18181b'],
      action: '#495e71', wash: '#f3f6f9',
      nodes: [
        ['#8bb2d0', '#406a8c'], ['#d4b486', '#896333'],
        ['#a39bba', '#635783'], ['#97b6a6', '#466e59'],
        ['#d2a097', '#8e5349'], ['#a1aab1', '#58636d']
      ]
    }
  ];
  const key='zj-discovery-palette';
  const root=document.documentElement;
  let panel;
  function apply(id){
    const p=presets.find(item=>item.id===id)||presets[0];
    root.dataset.palette=p.id;
    ['--violet','--lime','--ink'].forEach((role,i)=>root.style.setProperty(role,p.colors[i]));
    const arrow = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='m1 4 5 5 5-5' fill='none' stroke='${encodeURIComponent(p.colors[2])}' stroke-width='1.5'/%3E%3C/svg%3E")`;
    root.style.setProperty('--select-arrow', arrow);
    root.style.setProperty('--action-ink',p.action ?? p.colors[0]);
    root.style.setProperty('--selection-wash',p.wash);
    p.nodes.forEach(([fill,edge],i)=>{
      root.style.setProperty('--node-fill-'+i,fill);
      root.style.setProperty('--node-edge-'+i,edge);
    });
    if(panel) panel.querySelector('input[value="'+p.id+'"]').checked=true;
    window.dispatchEvent(new Event('palettechange'));
  }
  function restorePalette(){
    try {apply(localStorage.getItem(key))} catch {apply(root.dataset.palette)}
  }
  restorePalette();
  window.addEventListener('storage',e=>{if(e.key===key || e.key===null)restorePalette()});
  window.addEventListener('pageshow',restorePalette);
  document.addEventListener('DOMContentLoaded',()=>{
    panel=document.createElement('section');
    panel.id='palette-panel';panel.popover='auto';panel.setAttribute('aria-label','Palette 配色');
    panel.innerHTML='<fieldset><legend>Palette</legend></fieldset>';
    const samples=document.createElement('div');
    samples.className='graph-colors';
    samples.append('星图节点');
    for(let i=0;i<presets[0].nodes.length;i++){
      const dot=document.createElement('i');
      dot.style.backgroundColor='var(--node-fill-'+i+')';
      dot.style.borderColor='var(--node-edge-'+i+')';
      samples.append(dot);
    }
    panel.append(samples);
    for(const p of presets){
      const label=document.createElement('label'),radio=document.createElement('input'),swatches=document.createElement('span');
      radio.type='radio';radio.name='site-palette';radio.value=p.id;
      swatches.className='palette-swatches';swatches.setAttribute('aria-hidden','true');
      for(const color of p.colors){
        const swatch=document.createElement('i');swatch.style.background=color;swatches.append(swatch);
      }
      radio.onchange=()=>{
        apply(p.id);
        try {localStorage.setItem(key,p.id)} catch {}
      };
      label.append(radio,p.name,swatches);panel.querySelector('fieldset').append(label);
    }
    document.body.append(panel);
    apply(root.dataset.palette);
  });
})();
