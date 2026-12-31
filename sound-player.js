(function(root){
  'use strict';
  const shots = [
    './sounds/9mm-pistol-shoot-short-reverb-7152.mp3',
    './sounds/9mm-pistol-shot-6349.mp3',
    './sounds/gunshot-352466.mp3',
    './sounds/pistol-shot-233473.mp3',
    './sounds/heavy-breach-gunshot.mp3',
    './sounds/grand-hall-gunshot.mp3'
  ];
  const flyby = './sounds/bullet-flyby.mp3';
  const voicesPerSample = 3;
  const flybyIntervalMs = 300;

  function createPlayer(readSettings){
    const pools = new Map();
    let lastFlyby = -Infinity;

    function playSample(url, volume, rate, onFailure){
      try {
        let pool = pools.get(url);
        if(!pool){
          pool = {voices: [], next: 0};
          pools.set(url, pool);
        }
        const index = pool.next;
        pool.next = (index + 1) % voicesPerSample;
        const voice = pool.voices[index] ??= new Audio(url);
        voice.pause();
        voice.currentTime = 0;
        voice.volume = volume;
        voice.playbackRate = rate;
        voice.play()?.catch(error => {
          // Reusing a voice interrupts its previous play request.
          if(error.name !== 'AbortError') onFailure?.();
        });
      } catch {
        onFailure?.();
      }
    }

    function play(){
      const {enabled, volume, realism, reverb, pan} = readSettings();
      if(!enabled || volume <= 0) return;
      const level = volume * .25;
      const index = Math.floor(Math.random() * shots.length);
      playSample(shots[index], level, .97 + Math.random() * .06 * (.35 + .65 * realism), () => {
        const current = readSettings();
        if(current.enabled && current.volume > 0) playFallback(current.volume * .25, realism, reverb, pan);
      });
      const now = performance.now();
      if(now - lastFlyby >= flybyIntervalMs){
        lastFlyby = now;
        playSample(flyby, level * .55, 1);
      } else if(Math.random() < .52){
        const offset = 1 + Math.floor(Math.random() * (shots.length - 1));
        playSample(shots[(index + offset) % shots.length], level * (.28 + .12 * realism), .82 + Math.random() * .08);
      }
    }

    function mute(){
      for(const pool of pools.values()){
        for(const voice of pool.voices) voice.pause();
      }
    }

    let audioCtx=null, noiseBuf=null, irs=null;
    function buildAudioAssets(){
      const a=audioCtx; if(!a) return; const sr=a.sampleRate;
      noiseBuf=a.createBuffer(1, Math.floor(sr*1), sr);
      const ch=noiseBuf.getChannelData(0); for(let i=0;i<ch.length;i++){ ch[i]=Math.random()*2-1; }
      function makeIR(seconds,decay){
        const len=Math.max(1,Math.floor(sr*seconds)), buf=a.createBuffer(2,len,sr);
        for(let c=0;c<2;c++){ const d=buf.getChannelData(c); let lp=0;
          for(let i=0;i<len;i++){ const t=i/sr, amp=Math.exp(-t*decay); lp=0.98*lp+0.02*(Math.random()*2-1); d[i]=((Math.random()*2-1)*0.7+lp*0.3)*amp; } }
        return buf;
      }
      irs={room:makeIR(0.35,8), hall:makeIR(1.10,3.3), plate:makeIR(0.70,6)};
    }
    function ensureAudio(){ if(!audioCtx){ const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return; audioCtx=new AC(); buildAudioAssets(); } }
    function resumeAudio(){ try{ if(audioCtx && audioCtx.state==='suspended') audioCtx.resume(); }catch(_){} }
    const variants=[
      {name:'pistol_close', crackHz:2600, crackQ:0.9, crackDur:0.06, thumpHz:90, thumpDur:0.22, pingHz:0,    tail:'room',  tailMix:0.25},
      {name:'pistol_room',  crackHz:1900, crackQ:0.8, crackDur:0.08, thumpHz:85, thumpDur:0.28, pingHz:0,    tail:'hall',  tailMix:0.38},
      {name:'revolver_snap',crackHz:3200, crackQ:1.2, crackDur:0.05, thumpHz:110,thumpDur:0.20, pingHz:0,    tail:'plate', tailMix:0.28},
      {name:'distant_crack',crackHz:2400, crackQ:0.7, crackDur:0.07, thumpHz:70, thumpDur:0.18, pingHz:0,    tail:'hall',  tailMix:0.45, postLP:3500}
    ];
    let __sparkjoyKeyTimes=[]; const WPM_WINDOW_MS=2000;
    function markKeystroke(){ const now=performance.now(); __sparkjoyKeyTimes.push(now); const cutoff=now-WPM_WINDOW_MS; while(__sparkjoyKeyTimes.length && __sparkjoyKeyTimes[0]<cutoff){__sparkjoyKeyTimes.shift();} }
    function getWPM(){ const now=performance.now(), cutoff=now-WPM_WINDOW_MS; let count=0; for(let i=__sparkjoyKeyTimes.length-1;i>=0;i--){ if(__sparkjoyKeyTimes[i]>=cutoff) count++; else break; } const cps=count/(WPM_WINDOW_MS/1000); return (cps/5)*60 || 0; }
    function mapWPM(wpm){ const low=20, high=100, t=Math.max(0,Math.min(1,(wpm-low)/(high-low))); return {t, durMul:1-0.4*t, wetMul:1-0.5*t, pingMul:1-0.6*t}; }

    function prepare(){
      if(!readSettings().enabled) return;
      try { ensureAudio(); resumeAudio(); } catch(error){ console.warn('Web Audio unavailable', error); }
    }

    function playFallback(UIvol, R, RV, pan){
      prepare();
      if(!audioCtx || !noiseBuf) return;
      const a=audioCtx, now=a.currentTime;
      const v=variants[Math.floor(Math.random()*variants.length)];
      const m=mapWPM(getWPM());
      const crackDur=Math.max(0.03,Math.min(0.2, v.crackDur*(1.4-0.7*R))) * m.durMul;
      const crackQ=v.crackQ*(0.7+0.9*R);
      const thDur=v.thumpDur*(0.8+0.4*R) * m.durMul;
      const thAmp=0.8+0.4*R;
      const pingAmp=(v.pingHz?0.30*(1-0.85*R):0) * m.pingMul;
      const wetMix=(v.tailMix||0.3)*(0.25+0.75*R)*(0.2+1.8*RV) * m.wetMul;

      const panNode=a.createStereoPanner? a.createStereoPanner():null;
      if(panNode){ panNode.pan.setValueAtTime(Math.max(-1,Math.min(1,pan)), now); }

      const comp=a.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-20-8*R,now); comp.knee.setValueAtTime(18+8*R,now); comp.ratio.setValueAtTime(2.5+3*R,now); comp.attack.setValueAtTime(0.003-0.001*R,now); comp.release.setValueAtTime(0.18-0.05*R,now);
      const out=a.createGain(); out.gain.setValueAtTime(UIvol,now);

      const crackSrc=a.createBufferSource(); crackSrc.buffer=noiseBuf; crackSrc.playbackRate.setValueAtTime(1+(Math.random()*0.2-0.1),now);
      const crackBP=a.createBiquadFilter(); crackBP.type='bandpass'; crackBP.frequency.setValueAtTime(v.crackHz,now); crackBP.Q.setValueAtTime(crackQ,now);
      const crackGain=a.createGain(); crackGain.gain.setValueAtTime(0.0001,now); crackGain.gain.exponentialRampToValueAtTime(1.0+0.2*R,now+0.002); crackGain.gain.exponentialRampToValueAtTime(0.0001,now+crackDur);
      crackSrc.connect(crackBP).connect(crackGain);

      const thOsc=a.createOscillator(); thOsc.type='triangle'; thOsc.frequency.setValueAtTime(v.thumpHz,now);
      const thGain=a.createGain(); thGain.gain.setValueAtTime(thAmp,now); thGain.gain.exponentialRampToValueAtTime(0.0001,now+thDur); thOsc.connect(thGain);

      // 読込待ちの代替音も、電子音ではなく低い砲声風の二層構造にする。
      const subOsc=a.createOscillator(); subOsc.type='sine'; subOsc.frequency.setValueAtTime(62+Math.random()*10,now); subOsc.frequency.exponentialRampToValueAtTime(38,now+Math.max(.12,thDur));
      const subGain=a.createGain(); subGain.gain.setValueAtTime(.95+.35*R,now); subGain.gain.exponentialRampToValueAtTime(.0001,now+Math.max(.16,thDur*1.35)); subOsc.connect(subGain);

      const dry=a.createGain(), wet=a.createGain(); dry.gain.setValueAtTime(1,now); wet.gain.setValueAtTime(Math.min(1.0,wetMix*UIvol),now);
      const conv=a.createConvolver(); conv.buffer=irs? irs[v.tail]:null;
      const sum=a.createGain(); crackGain.connect(sum); thGain.connect(sum); subGain.connect(sum);
      let post=null; if(v.postLP){ post=a.createBiquadFilter(); post.type='lowpass'; post.frequency.setValueAtTime(v.postLP,now); }
      sum.connect(dry); sum.connect(conv); conv.connect(wet);
      const head=a.createGain(); head.gain.setValueAtTime(1,now);
      dry.connect(comp); wet.connect(comp); comp.connect(head);
      const last=post? (head.connect(post), post):head;
      if(panNode){ last.connect(panNode).connect(out).connect(a.destination); } else { last.connect(out).connect(a.destination); }
      crackSrc.start(now); crackSrc.stop(now+crackDur+0.02);
      thOsc.start(now);   thOsc.stop(now+thDur+0.05);
      subOsc.start(now); subOsc.stop(now+Math.max(.18,thDur*1.4));
    }
    return {play, prepare, mute, markKeystroke};
  }

  root.SparkJoyAudio = {createPlayer};
})(window);
