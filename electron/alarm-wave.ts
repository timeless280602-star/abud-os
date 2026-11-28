// Local synthesized alarm: 8 seconds, 16-bit mono PCM. No provider or assets needed.
export function alarmWave():Buffer {
 const rate=22050,seconds=8,n=rate*seconds,bytes=n*2,b=Buffer.alloc(44+bytes);
 b.write('RIFF',0);b.writeUInt32LE(36+bytes,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(bytes,40);
 for(let i=0;i<n;i++){
   const t=i/rate,cycle=t%2.0,phase=cycle%0.45;
   const envelope=cycle<1.35&&phase<0.32?Math.max(0,Math.min(1,phase/0.025,(0.32-phase)/0.04)):0;
   const f=Math.floor(cycle/0.45)%2===0?784:1047;
   const sample=envelope*(0.34*Math.sin(2*Math.PI*f*t)+0.10*Math.sin(2*Math.PI*2*f*t));
   b.writeInt16LE(Math.round(sample*32767),44+i*2);
 }
 return b;
}
