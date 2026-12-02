import {wrap,filmPhase,shortestTurn,reelTime,turnSpeed} from './experiment-wheel-timing.js';

// Display film and turn reels use identical geometry, optics and framing.
const host=document.querySelector('#dataLoop');
const film=host?.querySelector('#experimentCycleFilm');
if(host&&film){
  const steps=[
    ['研发设计','确定目标、配方与实验条件，为每一轮研究明确方向。',['把研究问题，','变成可执行的方案。']],
    ['自动化执行','依托优美特智能实验室，按方案自动加料与反应，并记录实验条件和过程。',['让实验方案，','进入真实的反应过程。']],
    ['后处理','按工艺需要完成脱溶剂等处理与制样，为检测做好准备。',['从反应产物，','到可测试的样品。']],
    ['检测验证','围绕目标性能安排测试，将样品表现与配方、实验条件相互核对。',['让材料表现，','有可比较的依据。']],
    ['数据采集','DataCore 关联实验设计、过程、样品与检测数据，让研究记录可追溯、可复用。',['让每一次实验，','成为可复用的积累。']],
    ['模型训练','用实验数据训练与验证模型，分析条件与结果的关联，形成下一轮研究建议。',['从实验中学习，','回到下一轮设计。']],
  ];
  const world=host.querySelector('.ex-world'),nav=[...host.querySelectorAll('.ex-step')];
  const copy=host.querySelector('.ex-current'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const stageFilmLink=host.querySelector('#exDataCoreLink');
  const stageFilms={
    1:{href:'#labFilm',label:'观看智能实验室影片',ariaLabel:'观看智能实验室介绍视频'},
    4:{href:'#datacoreFilm',label:'观看 DataCore 介绍',ariaLabel:'观看 DataCore 介绍视频'},
  };
  const slot=Number(film.dataset.stageSeconds)||10,hold=Number(film.dataset.turnStart)||6;
  let mode='automatic',active=film,phase=0,stage=-1,visible=false,loaded=false;
  let vfc=0,raf=0,frameOwner=null,serial=0,trip=null,requestAt=0,landingReady=null;
  let departureUntil=0;
  let loops=0,previousTime=0,failed=false,retryCount=0,retryTimer=0,resumeTime=0;
  let readingStageFilm=false;
  let copyStage=-1,copyAnimations=[];
  const status=document.createElement('p');
  status.className='ex-film-status';status.setAttribute('role','status');status.hidden=true;world.append(status);
  const reels=new Map([1,-1].map(direction=>{
    const video=document.createElement('video');
    video.className='ex-rapid-film';video.muted=true;video.loop=true;video.playsInline=true;
    video.preload='auto';video.width=1280;video.height=720;video.disablePictureInPicture=true;
    video.setAttribute('aria-hidden','true');
    video.dataset.src=direction===1?film.dataset.navigationForward:film.dataset.navigationReverse;
    video.dataset.direction=String(direction);world.insertBefore(video,status);return [direction,video];
  }));
  function setMode(value){
    mode=value;host.dataset.navigation=value;
    copy.classList.toggle('is-travelling',['preparing','rotating','landing'].includes(value));
  }
  function paintCopy(index){
    if(index===copyStage)return;
    const first=copyStage<0;copyStage=index;
    copyAnimations.forEach(animation=>animation.cancel());copyAnimations=[];
    host.querySelector('#exTitle').textContent=steps[index][0];
    const lead=host.querySelector('#exLead');
    lead.replaceChildren(document.createTextNode(steps[index][2][0]),document.createElement('br'),document.createTextNode(steps[index][2][1]));
    const text=host.querySelector('#exText');
    if(index===4){const brand=document.createElement('strong');brand.textContent='DataCore';text.replaceChildren(brand,document.createTextNode(steps[index][1].slice(8)));}
    else text.textContent=steps[index][1];
    const stageFilm=stageFilms[index];
    stageFilmLink.hidden=!stageFilm;
    if(stageFilm){
      stageFilmLink.setAttribute('href',stageFilm.href);
      stageFilmLink.setAttribute('aria-label',stageFilm.ariaLabel);
      stageFilmLink.querySelector('span').textContent=stageFilm.label;
    }
    if(!reduce.matches&&!first){
      for(const [i,element] of [...copy.querySelectorAll('.ex-current-heading,.ex-current-body')].entries()){
        copyAnimations.push(element.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:420,delay:i*65,easing:'cubic-bezier(.2,.7,.2,1)',fill:'backwards'}));
      }
    }
  }
  function pending(target){
    if(target===null)delete host.dataset.requestedStage;else host.dataset.requestedStage=String(target);
    nav.forEach((button,index)=>button.classList.toggle('is-requested',index===target));
  }
  function paint(angle,time=0){
    phase=wrap(angle);const index=wrap(Math.round(phase));
    if(index!==stage){
      stage=index;host.dataset.stage=String(index);
      nav.forEach((n,i)=>i===index?n.setAttribute('aria-current','step'):n.removeAttribute('aria-current'));
      host.dataset.stageHistory=[...(host.dataset.stageHistory||'').split(',').filter(Boolean),String(index)].slice(-24).join(',');
    }
    // During a rapid turn, keep the old caption quiet; reveal only the arrival.
    if(mode==='automatic')paintCopy(index);
    host.style.setProperty('--ex-progress',String(mode==='automatic'?Math.min(1,(time%slot)/hold):1));
    host.dataset.wheelPhase=phase.toFixed(5);
    film.dataset.mediaTime=film.currentTime.toFixed(3);
    film.dataset.phase=mode==='automatic'?(time%slot<hold?'working':'transferring'):'transferring';
    film.dataset.completedLoops=String(loops);
    const quality=active.getVideoPlaybackQuality?.();
    host.dataset.activeFrames=String(quality?.totalVideoFrames||0);host.dataset.activeDroppedFrames=String(quality?.droppedVideoFrames||0);
    film.dataset.actualFrames=String(film.getVideoPlaybackQuality?.().totalVideoFrames||0);
    film.dataset.droppedFrames=String(film.getVideoPlaybackQuality?.().droppedVideoFrames||0);
  }
  function cancelFrames(){
    if(vfc)frameOwner?.cancelVideoFrameCallback?.(vfc);if(raf)cancelAnimationFrame(raf);
    vfc=0;raf=0;frameOwner=null;
  }
  function tick(time){
    if(mode==='automatic'&&active===film){
      if(previousTime>slot*5.5&&time<slot*.5)loops++;
      previousTime=time;paint(filmPhase(time,slot,hold),time);
    }else if(mode==='rotating'&&trip){
      let advance=time-trip.lastTime;if(advance < -active.duration/2)advance+=active.duration;
      trip.travelled+=Math.max(0,advance);trip.lastTime=time;trip.frames++;
      const travelled=trip.travelled/trip.unit;paint(trip.from+trip.direction*travelled,time);
      if(!trip.motionAt&&travelled>.015){trip.motionAt=performance.now();host.dataset.responseMs=String(Math.round(trip.motionAt-requestAt));}
      const progress=Math.min(1,travelled/trip.distance);
      active.playbackRate=turnSpeed(trip.distance,progress,trip.unit);
      if(trip.distance-travelled<=.006){void land(trip.target,trip.id);return;}
    }
  }
  function onFrame(_now,metadata){
    vfc=0;tick(metadata.mediaTime);
    if(['automatic','rotating'].includes(mode)&&!active.paused&&!document.hidden){frameOwner=active;vfc=active.requestVideoFrameCallback(onFrame);}
  }
  function fallbackFrame(){
    raf=0;tick(active.currentTime);
    if(['automatic','rotating'].includes(mode)&&!active.paused&&!document.hidden)raf=requestAnimationFrame(fallbackFrame);
  }
  function startFrames(){
    cancelFrames();frameOwner=active;
    if('requestVideoFrameCallback' in active)vfc=active.requestVideoFrameCallback(onFrame);else raf=requestAnimationFrame(fallbackFrame);
  }
  function load(){
    if(loaded)return;loaded=true;film.preload='auto';film.src=film.dataset.src;film.load();
    for(const video of reels.values())if(video.dataset.src&&video.dataset.src!=='undefined'){video.src=video.dataset.src;video.load();}
  }
  function mayPlay(){return visible&&!document.hidden&&!failed;}
  function sync(){
    if(mayPlay()&&(mode==='rotating'||mode==='automatic'&&!reduce.matches&&!readingStageFilm)){
      load();active.play().catch(error=>{
        if(error.name!=='NotAllowedError'||!visible||document.hidden)return;
        host.dataset.playback='autoplay-pending';status.hidden=false;status.textContent='轻触画面播放';
      });
    }else if(!mayPlay()||mode==='automatic'&&(reduce.matches||readingStageFilm)){active.pause();cancelFrames();}
  }
  const stale=id=>id!==serial;
  async function waitForDeparture(id){
    const remaining=departureUntil-performance.now();
    if(remaining>0)await new Promise(resolve=>setTimeout(resolve,remaining));
    if(stale(id))throw new DOMException('Superseded','AbortError');
  }
  function waitFor(video,event,condition,id){
    if(stale(id))return Promise.reject(new DOMException('Superseded','AbortError'));
    if(condition())return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const events=new Set([event,'loadeddata','canplay','progress','seeked']);
      const label=video===film?'main':video.dataset.direction==='1'?'forward':'reverse';
      let timer=0,poll=0;
      const clear=()=>{clearTimeout(timer);clearTimeout(poll);for(const name of events)video.removeEventListener(name,done);video.removeEventListener('error',error);};
      const fail=reason=>{clear();reject(reason);};
      const done=()=>{
        clearTimeout(poll);
        if(stale(id)){fail(new DOMException('Superseded','AbortError'));return;}
        if(video.error){error();return;}
        if(condition()){clear();resolve();return;}
        // A nearby seek can be coalesced without another seeked/loadeddata
        // event.  Verify readiness too, rather than timing out a decoded frame.
        poll=setTimeout(done,80);
      };
      const error=()=>fail(new Error(`${label} ${event}: media error ${video.error?.code||'unknown'}`));
      timer=setTimeout(()=>{
        if(stale(id)){fail(new DOMException('Superseded','AbortError'));return;}
        if(condition()){clear();resolve();return;}
        fail(new Error(`${label} ${event}: media readiness timed out`));
      },5000);
      for(const name of events)video.addEventListener(name,done);video.addEventListener('error',error);done();
    });
  }
  async function prepare(video,time,id){
    await waitFor(video,'loadedmetadata',()=>video.readyState>=1,id);
    if(stale(id))throw new DOMException('Superseded','AbortError');
    const destination=Math.max(0,Math.min(video.duration-1/120,time));
    if(video.seeking||Math.abs(video.currentTime-destination)>1/120||video.readyState<2){
      if(!video.seeking||Math.abs(video.currentTime-destination)>1/120)video.currentTime=destination;
      await waitFor(video,'seeked',()=>!video.seeking&&video.readyState>=2&&Math.abs(video.currentTime-destination)<=1/60,id);
    }
    await waitFor(video,'loadeddata',()=>video.readyState>=2,id);
  }
  function display(player){active=player;for(const reel of reels.values())reel.classList.toggle('is-active',reel===player);host.classList.add('film-ready');}
  async function land(target,id){
    if(stale(id))return;
    const frames=trip?.frames||0;setMode('landing');active.pause();cancelFrames();
    try{
      await waitForDeparture(id);
      if(landingReady)await landingReady;else await prepare(film,target*slot,id);
      if(stale(id))return;
      display(film);film.playbackRate=1;trip=null;landingReady=null;departureUntil=0;setMode('automatic');pending(null);status.hidden=true;
      paint(target,film.currentTime);previousTime=film.currentTime;
      host.dataset.arrivalMs=String(Math.round(performance.now()-requestAt));host.dataset.travelFrames=String(frames);sync();
    }catch(error){navigationError(error,id);}
  }
  function navigationError(error,id){
    if(stale(id)||error.name==='AbortError')return;
    host.dataset.navigationError=error.message;host.dataset.navigationErrorMode=mode;
    host.dataset.navigationMediaState=JSON.stringify([film,...reels.values()].map(player=>({
      media:player===film?'main':player.dataset.direction,time:player.currentTime,
      ready:player.readyState,seeking:player.seeking,error:player.error?.code||0,
    })));
    active.pause();cancelFrames();setMode('navigation-error');pending(null);
    status.hidden=false;status.textContent='转动动画暂时未加载完成，请再点一次环节。';
  }
  async function navigate(target){
    readingStageFilm=false;load();const id=++serial;requestAt=performance.now();
    for(const key of ['arrivalMs','preparationMs','responseMs','travelFrames','navigationError','navigationErrorMode','navigationMediaState'])delete host.dataset[key];
    const from=phase,delta=shortestTurn(from,target),distance=Math.abs(delta);
    const old=active;setMode('preparing');old.pause();cancelFrames();pending(target);trip=null;landingReady=null;status.hidden=true;
    host.dataset.turnDistance=distance.toFixed(4);host.dataset.turnDirection=delta>=0?'forward':'reverse';
    if(distance<.012&&old===film){setMode('automatic');pending(null);host.dataset.arrivalMs='0';sync();return;}
    if(distance<.012){await land(target,id);return;}
    const direction=delta>=0?1:-1,player=reels.get(direction);
    try{
      if(player.error)player.load();
      await waitFor(player,'loadedmetadata',()=>player.readyState>=1,id);const unit=player.duration/6;
      await prepare(player,reelTime(from,direction,unit),id);if(stale(id))return;
      display(player);
      // Dissolve the current mechanism into the reel's quiet pose at the same
      // wheel angle.  Retargets share this deadline instead of adding a delay.
      if(old===film)departureUntil=performance.now()+190;
      const departureReady=waitForDeparture(id);
      // The main film can seek only once the stationary reel is fully opaque.
      landingReady=departureReady.then(()=>prepare(film,target*slot,id));landingReady.catch(()=>{});
      await departureReady;if(stale(id))return;
      setMode('rotating');
      trip={id,target,from,direction,distance,unit,travelled:0,lastTime:player.currentTime,frames:0,motionAt:0};
      player.playbackRate=turnSpeed(distance,0,unit);host.dataset.preparationMs=String(Math.round(performance.now()-requestAt));sync();
    }catch(error){navigationError(error,id);}
  }
  for(const player of [film,...reels.values()]){
    player.addEventListener('playing',()=>{
      if(player!==active||!['automatic','rotating'].includes(mode))return;
      status.hidden=true;host.dataset.playback='playing';host.classList.add('film-ready');startFrames();
    });
    player.addEventListener('pause',()=>{if(player===active){host.dataset.playback='paused';cancelFrames();}});
    player.addEventListener('waiting',()=>{if(player===active)host.dataset.playback='buffering';});
    player.addEventListener('error',()=>{
      if(player!==film&&player===active&&['rotating','landing'].includes(mode))navigationError(new Error('Rotation playback failed'),serial);
    });
    player.addEventListener('seeked',()=>{
      if(player===film&&mode==='automatic'&&player.readyState>=2){if(player.paused)paint(filmPhase(player.currentTime,slot,hold),player.currentTime);else startFrames();}
    });
  }
  film.addEventListener('loadeddata',()=>{if(mode==='automatic'){host.classList.add('film-ready');paint(filmPhase(film.currentTime,slot,hold),film.currentTime);}});
  film.addEventListener('loadedmetadata',()=>{if(resumeTime>0){film.currentTime=resumeTime;resumeTime=0;}});
  film.addEventListener('error',()=>{
    if(mode!=='automatic')return;failed=true;host.dataset.playback='error';cancelFrames();status.hidden=false;
    status.textContent=retryCount<3?'动画正在重新加载…':'动画未能加载，请检查网络后刷新页面。';
    if(retryCount>=3)return;resumeTime=previousTime;retryCount++;clearTimeout(retryTimer);
    retryTimer=setTimeout(()=>{failed=false;loaded=false;load();sync();},1000*retryCount);
  });
  new IntersectionObserver(([e],observer)=>{if(e.isIntersecting){load();observer.disconnect();}},{rootMargin:'800px'}).observe(host);
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync();},{rootMargin:'-73px 0px -20px 0px'}).observe(world);
  document.addEventListener('visibilitychange',sync);
  host.addEventListener('pointerdown',()=>{if(host.dataset.playback==='autoplay-pending')sync();},{passive:true});
  reduce.addEventListener('change',()=>{if(reduce.matches){copyAnimations.forEach(animation=>animation.cancel());copyAnimations=[];}sync();});addEventListener('pagehide',()=>{visible=false;sync();});
  stageFilmLink.addEventListener('mouseenter',()=>{readingStageFilm=true;sync();});
  stageFilmLink.addEventListener('mouseleave',()=>{readingStageFilm=document.activeElement===stageFilmLink;sync();});
  stageFilmLink.addEventListener('focus',()=>{readingStageFilm=true;sync();});
  stageFilmLink.addEventListener('blur',()=>{readingStageFilm=stageFilmLink.matches(':hover');sync();});
  stageFilmLink.addEventListener('click',()=>{readingStageFilm=false;});
  addEventListener('pageshow',()=>{const r=world.getBoundingClientRect();visible=r.bottom>73&&r.top<innerHeight;sync();});
  nav.forEach((button,index)=>{
    button.addEventListener('click',()=>void navigate(index));
    button.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();
      const next=wrap(index+(event.key==='ArrowRight'?1:-1));nav[next].focus({preventScroll:true});void navigate(next);
    });
  });
  setMode('automatic');paint(0);
}
