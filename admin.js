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
 selected=x?.id||null;$('editor').hidden=false;$('editorTitle').textContent=x?x.t:'Nouvel album';
 for(const [id,value] of Object.entries({artist:x?.a||'',title:x?.t||'',rating:x?.r||3,year:x?.year||'',genre:x?.genre||'',subgenre:x?.subgenre||'',cover:rows.find(r=>r.album_key===x?.id)?.patch?.cover||'',review:x?.review||''}))$(id).value=value;
 $('delete').hidden=!x;$('delete').textContent=x?.deleted?'Restaurer dans la collection':'Retirer de la collection';$('reviewCount').textContent=$('review').value.length+' / 15 000';renderList();
}
async function load(){rows=await api.list();albums=api.merge(rows,true);renderList()}
function remember(s){session={...s,expires:Date.now()+(s.expires_in||3600)*1000};if(s.user?.id!==api.ownerId){session=null;throw Error('Ce compte n’est pas autorisé à administrer le site.')}}
async function token(){if(!session)throw Error('Connecte-toi de nouveau.');if(session.expires<Date.now()+60000)remember(await api.refresh(session.refresh_token));return session.access_token}
$('login').addEventListener('submit',async e=>{e.preventDefault();if(working)return;working=true;$('loginButton').disabled=true;status('Connexion…');try{
 const email=$('email').value,password=$('password').value;$('password').value='';
 remember(await api.login(email,password));await load();$('login').hidden=true;$('workspace').hidden=false;$('logout').hidden=false;status('Connecté. Sélectionne un album.');
 const requested=new URLSearchParams(location.search).get('album');const x=albums.find(a=>a.id===requested);if(x)edit(x);
 }catch(e){session=null;status('Connexion impossible : '+e.message)}finally{working=false;$('loginButton').disabled=!api.configured}});
$('logout').onclick=async()=>{if(working)return;const t=session?.access_token;session=null;$('workspace').hidden=true;$('editor').hidden=true;$('logout').hidden=true;$('login').hidden=false;rows=[];albums=[];selected=null;$('albumList').replaceChildren();status('Déconnecté.');if(t)try{await api.logout(t)}catch{}};
$('query').oninput=renderList;$('unreviewed').onchange=renderList;$('newAlbum').onclick=()=>edit(null);
$('review').oninput=()=>{$('reviewCount').textContent=$('review').value.length+' / 15 000'};
function busy(v){working=v;$('save').disabled=v;$('delete').disabled=v;$('logout').disabled=v}
async function persist(row){
 if(working)return;busy(true);status('Enregistrement…');
 try{await api.save(row,await token());const i=rows.findIndex(x=>x.album_key===row.album_key);if(i<0)rows.push(row);else rows[i]=row;albums=api.merge(rows,true);edit(albums.find(x=>x.id===row.album_key));status('Enregistré ! La nouvelle version apparaît sur le site au prochain chargement.')}
 catch(e){status('Échec de l’enregistrement : '+e.message)}finally{busy(false)}
}
$('editor').addEventListener('submit',e=>{e.preventDefault();if(working||!session)return;
 const a=$('artist').value.trim(),t=$('title').value.trim(),raw=$('cover').value.trim(),cover=api.cleanURL(raw);
 if(!a||!t){status('Indique un artiste et un titre.');return}if(raw&&!cover){status('La pochette doit utiliser une URL HTTPS valide.');return}
 const x=albums.find(x=>x.id===selected),id=selected||'new-'+crypto.randomUUID();
 const patch={a,t,r:Number($('rating').value),year:$('year').value?Number($('year').value):null,genre:$('genre').value.trim(),subgenre:$('subgenre').value.trim(),cover};
 persist({album_key:id,patch,review:$('review').value.trim(),deleted:x?.deleted||false});
});
$('delete').onclick=()=>{const x=albums.find(a=>a.id===selected);if(!x||!session||working)return;if(!x.deleted&&!confirm('Retirer cet album du site public ? Tu pourras le restaurer.'))return;const old=rows.find(r=>r.album_key===x.id);persist({album_key:x.id,patch:old?.patch||{},review:old?.review||'',deleted:!x.deleted})};
if(!api.configured){$('loginButton').disabled=true;status('Configure d’abord le fichier config.js et le script SQL Supabase.')}
