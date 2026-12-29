'use strict';
const $=id=>document.getElementById(id);
const api=RotationAPI;
let session=null,rows=[],albums=[],selected=null,working=false;
const status=(msg)=>{$('status').textContent=msg};
const normalized=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
for(let n=.5;n<=5;n+=.5){let opt=document.createElement('option');opt.value=String(n);opt.textContent=String(n).replace('.',',')+' / 5';$('rating').append(opt)}
function renderList(){
 const q=normalized($('query').value.trim());
 const items=albums.filter(x=>normalized(x.a+' '+x.t).includes(q)&&(!$('unreviewed').checked||!x.review.trim())).sort((a,b)=>a.a.localeCompare(b.a,'fr')||a.t.localeCompare(b.t,'fr'));
 $('count').textContent=items.length+' albums · '+albums.filter(x=>!x.deleted&&x.review.trim()).length+' critiques publiées';
 $('albumList').replaceChildren();
 for(const x of items){const b=document.createElement('button');b.type='button';b.className='record';b.setAttribute('aria-current',String(selected===x.id));const title=document.createElement('strong');title.textContent=x.t;const meta=document.createElement('small');meta.textContent=x.a+' · '+x.r+'/5'+(x.deleted?' · retiré':'');b.append(title,meta);if(x.review.trim()){const r=document.createElement('small');r.className='reviewed';r.textContent='Critique publiée';b.append(r)}b.onclick=()=>edit(x);$('albumList').append(b)}
}
function edit(x){
 clearLookup();selected=x?.id||null;$('lookupPanel').hidden=!!x;$('editor').hidden=false;$('editorTitle').textContent=x?x.t:'Nouvel album';
 for(const [id,value] of Object.entries({artist:x?.a||'',title:x?.t||'',rating:x?.r||3,year:x?.year||'',genre:x?.genre||'',subgenre:x?.subgenre||'',cover:rows.find(r=>r.album_key===x?.id)?.patch?.cover||'',review:x?.review||''}))$(id).value=value;
 $('delete').hidden=!x;$('delete').textContent=x?.deleted?'Restaurer dans la collection':'Retirer de la collection';$('reviewCount').textContent=$('review').value.length+' / 15 000';renderList();
}
async function load(){rows=await api.list();albums=api.merge(rows,true);renderList()}
function remember(s){session={...s,expires:Date.now()+(s.expires_in||3600)*1000};if(s.user?.id!==api.ownerId){session=null;throw Error('Ce compte n’est pas autorisé à administrer le site.')}}
async function token(){if(!session)throw Error('Connecte-toi de nouveau.');if(session.expires<Date.now()+60000)remember(await api.refresh(session.refresh_token));return session.access_token}
const metadata=window.RotationMetadata;
let lookupController=null,lookupTimer=null,lookupSerial=0,chosen=null,lookupLoading=false,autoValues={};
const editIds=['year','genre','subgenre','cover'];
const lookupMessage=msg=>{$('lookupStatus').textContent=msg};
function cancelLookup(){clearTimeout(lookupTimer);lookupController?.abort();lookupController=null;lookupSerial++;lookupLoading=false;updateSaveButton()}
function updateSaveButton(){$('save').disabled=working||lookupLoading}
function clearLookup(){cancelLookup();chosen=null;autoValues={};$('lookupResults').replaceChildren();$('chosenAlbum').hidden=true;$('duplicateWarn').hidden=true;lookupMessage('Saisis le titre et, si possible, l’artiste.')}
function imageNode(url,holder){const im=document.createElement('img');im.alt='';im.loading='lazy';im.referrerPolicy='no-referrer';im.onerror=()=>{im.remove();holder.textContent='♫'};im.src=url;holder.append(im)}
function idOf(x){return rows.find(r=>r.album_key===x.id)?.patch?.mbid||''}
function duplicateFor(x){return albums.find(a=>a.id!==selected&&((x.id&&idOf(a)===x.id)||metadata.localMatch(a,x)))}
function exactDuplicate(x){return albums.find(a=>a.id!==selected&&normalized(a.a).replace(/[^\p{L}\p{N}]/gu,'')===normalized(x.a).replace(/[^\p{L}\p{N}]/gu,'')&&normalized(a.t).replace(/[^\p{L}\p{N}]/gu,'')===normalized(x.t).replace(/[^\p{L}\p{N}]/gu,''))}
function warnDuplicate(){
 const found=duplicateFor({a:$('artist').value,t:$('title').value,id:chosen?.id});
 $('duplicateWarn').hidden=!found;
 $('duplicateWarn').textContent=found?'Déjà dans ta collection : '+found.a+' — '+found.t+(found.deleted?' (retiré).':'')+'. Vérifie avant d’ajouter.':'';
 return found;
}
function makeLink(label,url){const a=document.createElement('a');a.textContent=label;a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function showChosen(x){
 $('chosenAlbum').hidden=false;$('chosenTitle').textContent=x.a+' — '+x.t;
 $('chosenMeta').textContent=[x.year,x.genre,x.subgenre,x.type,x.provider].filter(Boolean).join(' · ')||'Informations partielles';
 const links=$('chosenLinks');links.replaceChildren();const mbid=x.mbid||(/^[0-9a-f-]{36}$/i.test(x.id)?x.id:'');if(mbid)links.append(makeLink('Fiche MusicBrainz ↗','https://musicbrainz.org/release-group/'+mbid));
 for(const [key,label] of [['spotify','Spotify'],['deezer','Deezer'],['apple','Apple Music']])if(x.links?.[key])links.append(makeLink(label+' ↗',x.links[key]));
 for(const source of x.genreSources||[])if(/^https:\/\/(?:[a-z]+\.wikipedia\.org|www\.discogs\.com)\//.test(source.url||''))links.append(makeLink('Genres : '+source.name+' ↗',source.url));
}
function setAuto(id,value){$(''+id).value=value??'';autoValues[id]=String(value??'')}
function verifyCover(url,signal){
 return new Promise(resolve=>{if(!url||signal.aborted)return resolve(false);const im=new Image();im.referrerPolicy='no-referrer';let done=false;const finish=ok=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);im.onload=im.onerror=null;resolve(ok)};const abort=()=>finish(false),timer=setTimeout(()=>finish(false),8000);signal.addEventListener('abort',abort,{once:true});im.onload=()=>finish(im.naturalWidth>0);im.onerror=()=>finish(false);im.src=url});
}
async function selectResult(item){
 cancelLookup();const serial=lookupSerial,controller=new AbortController();lookupController=controller;lookupLoading=true;updateSaveButton();
 chosen={...item,links:item.links||{}};autoValues={};
 $('artist').value=item.a;$('title').value=item.t;$('lookupResults').replaceChildren();
 $('chosenCover').replaceChildren();$('chosenCover').textContent='♫';showChosen(chosen);warnDuplicate();lookupMessage('Récupération des genres et de la pochette…');
 setAuto('year',item.year||'');setAuto('genre','');setAuto('subgenre','');setAuto('cover','');
 try{
  const detail=await metadata.details(item,controller.signal,await token());
  const covers=[...new Set([detail.cover,...(detail.covers||[]),item.cover].filter(Boolean))].slice(0,5);
  const valid=await Promise.all(covers.map(url=>verifyCover(url,controller.signal)));
  detail.cover=covers[valid.indexOf(true)]||'';const coverOK=!!detail.cover;
  if(serial!==lookupSerial||controller.signal.aborted)return;
  chosen=detail;
  for(const [id,value] of [['year',detail.year||''],['genre',detail.genre||''],['subgenre',detail.subgenre||''],['cover',coverOK?detail.cover:'']])if($(''+id).value===autoValues[id])setAuto(id,value);
  if(coverOK){$('chosenCover').replaceChildren();imageNode(detail.cover,$('chosenCover'))}
  showChosen(detail);warnDuplicate();
  const missing=[];if(!coverOK)missing.push('pochette');if(!detail.year)missing.push('année');if(!detail.genre)missing.push('genre');
  lookupMessage(missing.length?'Complété. À renseigner si nécessaire : '+missing.join(', ')+'.':!detail.subgenre?'Genre renseigné. Aucun sous-genre suffisamment précis trouvé (champ facultatif).':'Genre et sous-genre de l’album renseignés. Vérifie-les avant de publier.');
 }catch(e){if(serial===lookupSerial&&!controller.signal.aborted)lookupMessage('Informations partielles. Tu peux compléter les champs à la main.')}
 finally{if(serial===lookupSerial){lookupLoading=false;updateSaveButton()}}
}
async function doLookup(){
 if(selected!==null||!session)return;
 const a=$('artist').value.trim(),t=$('title').value.trim();
 if(t.length<2){lookupMessage('Saisis au moins deux caractères du titre.');return}
 cancelLookup();const serial=lookupSerial,controller=new AbortController();lookupController=controller;
 $('lookupResults').replaceChildren();lookupMessage('Recherche dans les catalogues…');
 try{
  const list=await metadata.search(a,t,controller.signal,await token());
  if(serial!==lookupSerial||controller.signal.aborted)return;
  if(!list.length){lookupMessage('Aucun résultat. Vérifie le titre et l’artiste, ou complète les champs manuellement.');return}
  lookupMessage('Sélectionne le bon album pour compléter les informations.');
  for(const x of list){
   const b=document.createElement('button');b.type='button';b.className='lookup-result';
   const thumb=document.createElement('span');thumb.className='lookup-cover';if(x.cover)imageNode(x.cover.replace('front-500','front-250'),thumb);else thumb.textContent='♫';
   const info=document.createElement('span');info.className='lookup-result-info';const title=document.createElement('strong');title.textContent=x.t;const description=document.createElement('small');description.textContent=[x.a,x.year,x.secondary,x.note].filter(Boolean).join(' · ');info.append(title,description);
   const type=document.createElement('span');type.className='type';type.textContent=x.type;const found=duplicateFor(x);if(found){const mark=document.createElement('small');mark.textContent='Déjà dans ta collection';info.append(mark)}
   b.append(thumb,info,type);b.onclick=()=>selectResult(x);$('lookupResults').append(b);
  }
 }catch(e){if(serial===lookupSerial&&!controller.signal.aborted)lookupMessage(e.message||'Recherche impossible. Réessaie ou saisis les infos manuellement.')}
}
function searchInput(){
 if(selected!==null)return;
 cancelLookup();
 if(chosen){for(const id of editIds)if($(''+id).value===autoValues[id])$(''+id).value='';chosen=null;autoValues={};$('chosenAlbum').hidden=true}
 $('lookupResults').replaceChildren();warnDuplicate();
 if($('title').value.trim().length<2){lookupMessage('Saisis le titre et, si possible, l’artiste.');return}
 if($('artist').value.trim().length<2){lookupMessage('Ajoute l’artiste, ou clique sur Rechercher.');return}
 lookupMessage('Recherche prête…');lookupTimer=setTimeout(doLookup,1600);
}
$('lookupButton').onclick=doLookup;$('artist').addEventListener('input',searchInput);$('title').addEventListener('input',searchInput);

$('login').addEventListener('submit',async e=>{e.preventDefault();if(working)return;working=true;$('loginButton').disabled=true;status('Connexion…');try{
 const email=$('email').value,password=$('password').value;$('password').value='';
 remember(await api.login(email,password));await load();$('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;status('Connecté. Sélectionne un album.');
 const requested=new URLSearchParams(location.search).get('album');const x=albums.find(a=>a.id===requested);if(x)edit(x);
 }catch(e){session=null;status('Connexion impossible : '+e.message)}finally{working=false;$('loginButton').disabled=!api.configured}});
$('logout').onclick=async()=>{if(working)return;const t=session?.access_token;clearLookup();session=null;$('workspace').hidden=true;$('editor').hidden=true;$('logout').hidden=true;$('login').hidden=false;rows=[];albums=[];selected=null;$('albumList').replaceChildren();status('Déconnecté.');if(t)try{await api.logout(t)}catch{}};
$('query').oninput=renderList;$('unreviewed').onchange=renderList;$('newAlbum').onclick=()=>edit(null);
$('review').oninput=()=>{$('reviewCount').textContent=$('review').value.length+' / 15 000'};
function busy(v){working=v;updateSaveButton();$('delete').disabled=v;$('logout').disabled=v}
async function persist(row){
 if(working)return;busy(true);status('Enregistrement…');
 try{await api.save(row,await token());const i=rows.findIndex(x=>x.album_key===row.album_key);if(i<0)rows.push(row);else rows[i]=row;albums=api.merge(rows,true);edit(albums.find(x=>x.id===row.album_key));status('Enregistré ! La nouvelle version apparaît sur le site au prochain chargement.')}
 catch(e){status('Échec de l’enregistrement : '+e.message)}finally{busy(false)}
}
$('editor').addEventListener('submit',e=>{e.preventDefault();if(working||lookupLoading||!session)return;
 const a=$('artist').value.trim(),t=$('title').value.trim(),raw=$('cover').value.trim(),cover=api.cleanURL(raw);
 if(!a||!t){status('Indique un artiste et un titre.');return}if(raw&&!cover){status('La pochette doit utiliser une URL HTTPS valide.');return}
 const x=albums.find(x=>x.id===selected),id=selected||'new-'+crypto.randomUUID();
 if(!selected){const exact=exactDuplicate({a,t}),possible=duplicateFor({a,t,id:chosen?.id});if(exact){status('Cet album existe déjà. Sa fiche a été ouverte pour éviter un doublon.');edit(exact);return;}if(possible&&!confirm('Une édition similaire existe déjà : '+possible.t+'. Ajouter quand même une édition distincte ?'))return;}
 const oldPatch=rows.find(r=>r.album_key===id)?.patch||{};
 const patch={...oldPatch,a,t,r:Number($('rating').value),year:$('year').value?Number($('year').value):null,genre:$('genre').value.trim(),subgenre:$('subgenre').value.trim(),cover};
 if(chosen){patch.mbid=chosen.mbid||chosen.id;patch.links=chosen.links||{}}else if(x&&(normalized(a)!==normalized(x.a)||normalized(t)!==normalized(x.t))){delete patch.mbid;delete patch.links}
 persist({album_key:id,patch,review:$('review').value.trim(),deleted:x?.deleted||false});
});
$('delete').onclick=()=>{const x=albums.find(a=>a.id===selected);if(!x||!session||working)return;if(!x.deleted&&!confirm('Retirer cet album du site public ? Tu pourras le restaurer.'))return;const old=rows.find(r=>r.album_key===x.id);persist({album_key:x.id,patch:old?.patch||{},review:old?.review||'',deleted:!x.deleted})};
if(!api.configured){$('loginButton').disabled=true;status('Configure d’abord le fichier config.js et le script SQL Supabase.')}
