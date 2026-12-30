// ai_assisted: true · human_reviewed: false
// Short mono contact sounds. Mix these with the existing stereo recordings.
// They also work on their own before the bank decodes and in local-only mode.
const durations = {
  split:.59, stave:.71, splash:.74, pour:1.08, wet:.33, crackle:.4,
  cloth:.31, flint:.46, latch:.29, scrape:.51, ember:.61, clink:.34
};

function render(name) {
  const rate=24000, data=new Float32Array(Math.ceil(rate*durations[name]));
  // A damped resonator driven by an impulse (wood, vessel) or a noise
  // burst (fibres, water). A rising pitch models a shrinking air pocket.
  function tap(at,hz,life,amp,noise=0,rise=0) {
    let phase=0, low=0;
    const first=Math.round(rate*at), stop=Math.min(data.length,first+Math.ceil(rate*life*6));
    const alpha=Math.min(.97,6.28*hz/rate);
    for(let i=first;i<stop;i++) {
      const t=(i-first)/rate;
      phase+=2*Math.PI*hz*(1+rise*t/life)/rate;
      low+=alpha*(Math.random()*2-1-low);
      const signal=(1-noise)*Math.sin(phase)+noise*low;
      data[i]+=amp*signal*Math.min(1,t*850)*Math.exp(-t/life);
    }
  }
  if(name==='split'||name==='stave') {
    const barrel=name==='stave';
    tap(0,barrel?102 : 161,.061,.31);
    tap(.003,barrel?208 : 342,.038,.2);
    for(const t of [0,.009,.024,.032,.057,.105]) {
      tap(t,3950,.012,.44,1);
      tap(t,570+Math.random()*520,.01,.16);
    }
    for(const t of [.17,.24,.32,.36,.455]) tap(t,270+Math.random()*480,.021,.24-t*.32,.37);
    if(barrel) tap(.083,1260,.1,.075);
  } else if(name==='pour'||name==='splash'||name==='wet') {
    const fill=name==='pour', small=name==='wet';
    tap(0,small?1050 : 480,small ? .049 : .124,.72,1);
    tap(.014,2950,small ? .034 : .094,.31,1);
    if(!fill) tap(0,small?180 : 92,.057,.19,.22,-.13);
    const n=fill?29:small?4 : 13;
    for(let j=0;j<n;j++) {
      const a=j/n, x=fill?a:.48*a;
      tap(.025+a*(fill ? .88:small ? .17 : .52),285+580*x+Math.random()*335,.013,.105,.08,.29);
      if(fill) tap(.03+a*.88,1240,.035,.17,1);
    }
    if(fill) {
      tap(0,1080,.087,.07);
      tap(.9,1480,.045,.058);
    }
  } else if(name==='crackle'||name==='cloth'||name==='scrape'||name==='ember') {
    const rub=name==='scrape', flame=name==='ember';
    for(let i=0;i<18;i++) {
      const a=i/18;
      tap(a*durations[name]*.72, name==='cloth'?870:rub?3350 : 4500,
        rub ? .017 : .008,.07+.19*Math.sin(Math.PI*a),1);
    }
    if(flame) tap(0,240,.13,.63,1);
    if(rub) tap(.016,2320,.087,.035,.3,.033);
  } else {
    const hz=name==='latch'?358:name==='clink'?1670 : 2560;
    tap(0,hz,.041,.13);
    tap(.005,hz*1.42,.032,.065);
    tap(.003,2950,.019,.24,1);
    tap(.073,hz*.76,.032,.095,.2);
  }
  // Keep the end of a short cut quiet even when pitched down.
  for(let i=1;i<=240;i++) data[data.length-i]*=i/240;
  // Random splinter transients may coincide. Keep the same headroom
  // even for an unusually loud first take, cached for the whole scene.
  let peak=.84;
  for(const x of data) peak=Math.max(peak,Math.abs(x));
  if(peak>.84) for(let i=0;i<data.length;i++) data[i]*=.84/peak;
  return data;
}

export function contactBuffer(mix,name) {
  const cache=mix.contactBuffers ??= new Map();
  if(!cache.has(name)) {
    const pcm=render(name);
    const b=mix.ctx.createBuffer(1,pcm.length,24000);
    b.getChannelData(0).set(pcm);
    cache.set(name,b);
  }
  return cache.get(name);
}
