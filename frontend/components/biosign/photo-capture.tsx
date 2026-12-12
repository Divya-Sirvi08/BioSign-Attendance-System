'use client'
import { useEffect, useRef, useState } from 'react'

export function PhotoCapture({value,onChange}:{value:File|null;onChange:(file:File|null)=>void}) {
  const video=useRef<HTMLVideoElement>(null)
  const stream=useRef<MediaStream|null>(null)
  const generation=useRef(0)
  const [open,setOpen]=useState(false)
  const [error,setError]=useState('')
  const [preview,setPreview]=useState('')
  const [facing,setFacing]=useState<'user'|'environment'>('user')
  function stop(){generation.current++;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setOpen(false)}
  useEffect(()=>()=>{generation.current++;stream.current?.getTracks().forEach(t=>t.stop())},[])
  useEffect(()=>{if(!value){setPreview('');return}const url=URL.createObjectURL(value);setPreview(url);return()=>URL.revokeObjectURL(url)},[value])
  useEffect(()=>{if(open&&video.current&&stream.current){video.current.srcObject=stream.current;void video.current.play().catch(()=>setError('Camera preview could not start.'))}},[open])
  async function start(direction=facing){stop();setError('');const id=generation.current;try{const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:direction}},audio:false});if(id!==generation.current){media.getTracks().forEach(t=>t.stop());return}stream.current=media;setFacing(direction);setOpen(true)}catch(e){if(id===generation.current)setError(e instanceof Error?e.message:'Camera unavailable')}}
  function capture(){const v=video.current;if(!v||!v.videoWidth)return;const canvas=document.createElement('canvas');canvas.width=v.videoWidth;canvas.height=v.videoHeight;canvas.getContext('2d')?.drawImage(v,0,0);const id=generation.current;canvas.toBlob(blob=>{if(blob&&id===generation.current){onChange(new File([blob],'capture.jpg',{type:'image/jpeg'}));stop()}},'image/jpeg',0.9)}
  const button='rounded-lg border border-border bg-card px-3 py-2 text-xs font-medium'
  return <div className="flex flex-col gap-2" onClick={e=>e.stopPropagation()}>
    <input type="file" accept="image/*" className="w-full rounded-xl border border-input bg-background p-2 text-xs" onChange={e=>{stop();onChange(e.target.files?.[0]||null);e.target.value=''}} />
    {preview&&!open&&<img src={preview} alt="Selected photograph" className="max-h-48 w-full rounded-lg object-contain"/>}
    {open&&<video ref={video} autoPlay playsInline muted className="max-h-64 w-full rounded-lg bg-black object-contain"/>}
    <div className="flex flex-wrap gap-2">
      {!open?<button type="button" className={button} onClick={()=>void start()}>{value?'Retake / Open Camera':'Open Camera'}</button>:<><button type="button" className={button} onClick={capture}>Capture</button><button type="button" className={button} onClick={()=>void start(facing==='user'?'environment':'user')}>Switch camera</button><button type="button" className={button} onClick={stop}>Cancel</button></>}
      {value&&<button type="button" className={button} onClick={()=>{stop();onChange(null)}}>Remove</button>}
    </div>{error&&<p role="alert" className="text-destructive">{error}</p>}
  </div>
}
