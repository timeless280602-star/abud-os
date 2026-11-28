import {useEffect, useRef, useState} from 'react';

type Props = {src:string; onClose:()=>void; onSave:()=>Promise<boolean>};
export function ScreenshotViewer({src,onClose,onSave}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const viewport=useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number;x:number;y:number;left:number;top:number}|null>(null);
  const [size,setSize]=useState({w:0,h:0});
  const [natural,setNatural]=useState({w:0,h:0});
  const [zoom,setZoom]=useState(1);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    const d=dialog.current!,v=viewport.current!;
    d.showModal();
    const resize=()=>setSize({w:v.clientWidth,h:v.clientHeight});
    const ro=new ResizeObserver(resize);ro.observe(v);resize();
    const wheel=(e:WheelEvent)=>{if(!e.ctrlKey)return;e.preventDefault();setZoom(z=>Math.max(0.25,Math.min(8,z*(e.deltaY<0?1.2:1/1.2))));};
    v.addEventListener('wheel',wheel,{passive:false});
    return()=>{ro.disconnect();v.removeEventListener('wheel',wheel);if(d.open)d.close();};
  },[]);
  const fit=natural.w&&size.w?Math.min(1,Math.max(1,size.w-24)/natural.w,Math.max(1,size.h-24)/natural.h):1;
  const scale=fit*zoom;
  const change=(factor:number)=>setZoom(z=>Math.max(0.25,Math.min(8,z*factor)));
  const reset=()=>{setZoom(1);viewport.current?.scrollTo(0,0);};
  const save=async()=>{if(saving)return;setSaving(true);setNotice('');try{setNotice(await onSave()?'Screenshot berhasil disimpan.':'Penyimpanan dibatalkan.');}catch(e){setNotice(e instanceof Error?e.message:String(e));}finally{setSaving(false);}};
  return <dialog ref={dialog} className="screenshot-viewer" aria-label="Preview screenshot" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===dialog.current)onClose();}}>
    <section className="screenshot-viewer-body">
      <header className="screenshot-toolbar"><strong>SCREENSHOT PREVIEW</strong><div className="screenshot-tools">
        <button onClick={()=>change(1/1.25)} disabled={zoom<=0.25} aria-label="Perkecil">−</button><span aria-live="polite">{Math.round(scale*100)}%</span><button onClick={()=>change(1.25)} disabled={zoom>=8} aria-label="Perbesar">+</button>
        <button onClick={reset}>Fit</button><button onClick={()=>{if(fit)setZoom(Math.min(8,1/fit));}}>100%</button><button disabled={saving} onClick={()=>void save()}>{saving?'Menyimpan…':'Save / Download'}</button><button onClick={onClose} autoFocus aria-label="Tutup preview">✕</button>
      </div></header>
      <div className="screenshot-viewport" ref={viewport} tabIndex={0} aria-label="Geser gambar. Ctrl dan scroll untuk zoom." onPointerDown={e=>{if(e.button!==0)return;const v=e.currentTarget;drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:v.scrollLeft,top:v.scrollTop};v.setPointerCapture(e.pointerId);}}
       onPointerMove={e=>{const d=drag.current;if(!d||d.id!==e.pointerId)return;e.currentTarget.scrollLeft=d.left+d.x-e.clientX;e.currentTarget.scrollTop=d.top+d.y-e.clientY;}}
       onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}
       onKeyDown={e=>{if(e.key==='+'||e.key==='='){e.preventDefault();change(1.25);}else if(e.key==='-'){e.preventDefault();change(1/1.25);}else if(e.key==='0'){e.preventDefault();reset();}}}>
        <div className="screenshot-canvas"><img src={src} alt="Screenshot desktop" draggable={false} onLoad={e=>setNatural({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})} style={natural.w?{width:Math.round(natural.w*scale),height:Math.round(natural.h*scale)}:undefined}/></div>
      </div>
      <footer className="screenshot-hint"><span>Drag untuk geser · Ctrl + scroll untuk zoom · Esc untuk tutup</span><span role="status">{notice}</span><span>{natural.w>0?`${natural.w} × ${natural.h} px`:''}</span></footer>
    </section>
  </dialog>;
}
