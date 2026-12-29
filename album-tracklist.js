/* Catalogue de titres et liens officiels uniquement. Aucun fichier audio chargé. */
(() => {
 'use strict';
 const cache=new Map(),ttl=7*86400000;
 let active=null;
 const key=x=>'rotation-tracklist-meta-v1:'+JSON.stringify([x.id,x.a,x.t,x.year]);
 const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a};
 const duration=ms=>Number.isFinite(ms)&&ms>0?Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0'):'—';
 function official(url){
  try{const u=new URL(url);if(u.protocol!=='https:')return '';if(u.hostname==='music.apple.com'&&(/^\/[a-z]{2}\/(?:album|song)\//i.test(u.pathname)||/^\/\w+\/search/.test(u.pathname)))return u.href;
   if(['www.deezer.com','deezer.com'].includes(u.hostname)&&/^\/(?:[a-z]{2}\/)?(?:track|album)\/\d+\/?$/.test(u.pathname))return u.href;
   if(u.hostname==='open.spotify.com'&&/^\/(?:track|album|search)\//.test(u.pathname))return u.href;
   if(u.hostname==='musicbrainz.org'&&/^\/release\/[0-9a-f-]{36}$/i.test(u.pathname))return u.href;
  }catch{}return '';
 }
 function link(label,url,cls){const u=official(url);if(!u)return null;const a=el('a',cls,label);a.href=u;a.target='_blank';a.rel='noopener noreferrer';return a}
 function read(x){const k=key(x);const item=cache.get(k);if(item&&Date.now()-item.at<ttl)return item.value;try{const c=JSON.parse(localStorage.getItem(k)||'null');if(c&&Date.now()-c.at<ttl&&Array.isArray(c.value?.tracks)){cache.set(k,c);return c.value}}catch{}return null}
 function write(x,value){const c={at:Date.now(),value};cache.set(key(x),c);try{localStorage.setItem(key(x),JSON.stringify(c))}catch{}}
 function valid(result,x){return result&&Array.isArray(result.tracks)&&result.tracks.length>0&&result.tracks.length<=300&&result.tracks.every(t=>typeof t.title==='string'&&t.title.length>0&&t.title.length<=500&&Number.isInteger(t.number)&&Number.isInteger(t.disc))}
 async function request(x,signal){
  const c=window.ROTATION_CONFIG||{};
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(c.url||'')||!/^sb_publishable_/.test(c.publicKey||''))throw Error('La recherche de titres n’est pas encore configurée.');
  const r=await fetch(c.url.replace(/\/$/,'')+'/functions/v1/album-tracks',{method:'POST',headers:{apikey:c.publicKey,'Content-Type':'application/json'},body:JSON.stringify({artist:x.a,title:x.t,year:x.year,apple:x.links?.apple||'',deezer:x.links?.deezer||''}),signal:AbortSignal.any([signal,AbortSignal.timeout(35000)]),credentials:'omit'});
  let v={};try{v=await r.json()}catch{}
  if(!r.ok)throw Error(typeof v.error==='string'?v.error:r.status===404?'La fonction Supabase album-tracks n’est pas encore déployée.':r.status===429?'Trop de recherches. Réessaie dans quelques instants.':'Le catalogue est momentanément indisponible.');
  if(!valid(v,x))throw Error('Aucune liste correspondant exactement à cet album n’a été trouvée.');
  write(x,v);return v;
 }
 function state(panel,msg,loading,retry){
  panel.replaceChildren();
  const box=el('div','rotation-titles-state'),p=el('p');
  if(loading)p.append(el('span','rotation-titles-loader'));p.append(document.createTextNode(msg));box.append(p);
  if(retry){const b=el('button','rotation-titles-retry','Réessayer');b.type='button';b.onclick=retry;box.append(b)}
  panel.append(box);
 }
 function render(panel,data,x,count){
  panel.replaceChildren();const head=el('div','rotation-titles-head'),heading=el('div');
  heading.append(el('h4','','Titres de l’album'));
  const ms=data.tracks.reduce((t,y)=>t+(Number(y.duration)||0),0),meta=[data.complete===false?data.tracks.length+' / '+data.expected+' titres · liste partielle':data.tracks.length+' titres',ms?Math.round(ms/60000)+' min':null,data.edition&&data.edition!==x.t?data.edition:null].filter(Boolean).join(' · ');
  heading.append(el('p','',meta));head.append(heading,el('span','rotation-titles-badge',data.source||'Catalogue'));panel.append(head);
  const list=el('ol','rotation-titles-list');let previous=0;const multiple=data.tracks.some(t=>t.disc>1);
  for(const t of data.tracks){
   if(multiple&&t.disc!==previous){list.append(el('li','rotation-title-disc','Disque '+t.disc));previous=t.disc}
   const row=el('li','rotation-title-row');row.append(el('span','rotation-title-num',String(t.number).padStart(2,'0')));
   const name=el('div','rotation-title-name');name.append(el('strong','',t.title));if(t.artist&&t.artist!==x.a)name.append(el('small','',t.artist));row.append(name,el('span','rotation-title-duration',duration(t.duration)));
   const a=link(t.link?'Écouter ↗':'Rechercher ↗',t.link||'https://open.spotify.com/search/'+encodeURIComponent(x.a+' '+t.title),'rotation-title-action');
   if(a){a.setAttribute('aria-label',(t.link?'Ouvrir sur le service officiel : ':'Rechercher le morceau : ')+t.title);row.append(a)}else row.append(el('span','','—'));
   list.append(row)
  }
  panel.append(list);const foot=el('div','rotation-titles-foot','Liste de titres fournie par '+(data.source||'le catalogue')+'. Les boutons ouvrent le service officiel ; les extraits dépendent du service et de sa disponibilité. ');
  const a=link('Voir la fiche source ↗',data.albumLink,'');if(a)foot.append(a);panel.append(foot);
  count.textContent=data.complete===false?data.tracks.length+' / '+data.expected+' titres':data.tracks.length+' titres';
 }
 function mount(dialog,x){
  active?.controller?.abort();if(active?.onClose)dialog.removeEventListener('close',active.onClose);
  const info=dialog.querySelector('.albumDetails'),layout=dialog.querySelector('.albumLayout');if(!info||!layout)return;
  const panel=el('div','rotation-titles-panel');panel.id='rotation-title-panel';panel.hidden=true;panel.setAttribute('aria-live','polite');
  const btn=el('button','rotation-titles-trigger');btn.type='button';btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls',panel.id);
  const icon=el('span','rotation-titles-icon','♫');icon.setAttribute('aria-hidden','true');
  const label=el('span','rotation-titles-label','Titres de l’album'),count=el('span','rotation-titles-count',''),chevron=el('span','rotation-titles-chevron','⌄');chevron.setAttribute('aria-hidden','true');
  btn.append(icon,label,count,chevron);info.insertBefore(btn,info.querySelector('.detail-admin'));layout.after(panel);
  const record={x,panel,btn,controller:null,loaded:false};active=record;
  const load=async()=>{if(active!==record||record.loaded||panel.hidden)return;record.controller?.abort();const controller=new AbortController();record.controller=controller;
   const hit=read(x);if(hit&&valid(hit,x)){render(panel,hit,x,count);record.loaded=true;return}
   state(panel,'Recherche des titres de la bonne édition…',true);
   try{const value=await request(x,controller.signal);if(active!==record||controller.signal.aborted)return;render(panel,value,x,count);record.loaded=true;}
   catch(e){if(active!==record||controller.signal.aborted)return;state(panel,e.message||'Recherche indisponible.',false,load)}
  };
  btn.onclick=()=>{const open=panel.hidden;panel.hidden=!open;btn.setAttribute('aria-expanded',String(open));if(open)load();else if(!record.loaded)record.controller?.abort()};
  const onClose=()=>{if(active===record){record.controller?.abort();active=null}};
  record.onClose=onClose;dialog.addEventListener('close',onClose,{once:true});
 }
 window.RotationTrackList={mount};
})();
