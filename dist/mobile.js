/* Mobile menu cleanup, stable spacing around responsive paragraph line breaks. */
(()=>{
const media=matchMedia('(max-width:900px)');
const nav=()=>document.querySelector('header #navigation');
function sync(){document.documentElement.classList.toggle('phone-menu-open',media.matches&&!!nav()?.classList.contains('open'));}
function close(){const n=nav();if(n)n.classList.remove('open');const b=document.querySelector('header .menu-toggle');if(b){b.setAttribute('aria-expanded','false');b.setAttribute('aria-label',document.documentElement.lang==='bn'?'মেনু খুলুন':'Open navigation');}sync();}
document.addEventListener('click',event=>{if(event.target.closest('.menu-toggle')||event.target.closest('#navigation a'))requestAnimationFrame(sync);else if(media.matches&&nav()?.classList.contains('open')&&!event.target.closest('#navigation'))close();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});media.addEventListener('change',()=>{if(!media.matches)close();sync()});
function spaceParagraphs(){document.querySelectorAll('p br:not([data-phone-space])').forEach(br=>{br.setAttribute('data-phone-space','');if(br.previousSibling?.nodeType===3&&!/\s$/.test(br.previousSibling.textContent))br.before(document.createTextNode(' '));});}
spaceParagraphs();let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;spaceParagraphs()});}).observe(document.body,{childList:true,subtree:true});
})();
/* Keep account access inside the phone menu without removing it. */
(()=>{const account=document.querySelector('header .nav-login'),menu=document.querySelector('header #navigation');if(!account||!menu)return;const original=document.createComment('account position');account.before(original);const phone=matchMedia('(max-width:600px)');function place(){if(phone.matches){account.classList.add('mobile-menu-account');menu.append(account)}else{account.classList.remove('mobile-menu-account');original.after(account)}}place();phone.addEventListener('change',place)})();
