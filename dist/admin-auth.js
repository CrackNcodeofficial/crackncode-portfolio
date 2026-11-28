(function(){
if(sessionStorage.getItem('cc_admin_ok')==='1')return;
var KEY='cc_admin_pw';
function sha(t){return crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)).then(function(b){return Array.prototype.map.call(new Uint8Array(b),function(x){return x.toString(16).padStart(2,'0')}).join('')});}
var hasPw=!!localStorage.getItem(KEY);
var overlay=document.createElement('div');
overlay.style.cssText='position:fixed;inset:0;z-index:9999;background:#f6f7f9;display:flex;align-items:center;justify-content:center;font-family:\'Plus Jakarta Sans\',system-ui,sans-serif';
overlay.innerHTML='<div style="background:#fff;border:1px solid #e6e8ee;border-radius:14px;padding:32px;width:320px;max-width:90vw">'
+'<h2 style="font-size:18px;margin:0 0 4px;letter-spacing:-.4px;color:#080d16">'+(hasPw?'Admin Login':'Create Admin Password')+'</h2>'
+'<p style="font-size:12px;color:#657085;margin:0 0 18px;line-height:1.5">'+(hasPw?'Enter the admin password to continue.':'This is the first visit — choose a password to protect the admin pages.')+'</p>'
+'<input type="password" id="cc-adm-pw" placeholder="'+(hasPw?'Password':'Choose a password (min 6 characters)')+'" style="width:100%;padding:11px 12px;border:1px solid #d9dce3;border-radius:8px;font-size:13px;box-sizing:border-box">'
+(hasPw?'':'<input type="password" id="cc-adm-pw2" placeholder="Repeat password" style="width:100%;padding:11px 12px;border:1px solid #d9dce3;border-radius:8px;font-size:13px;box-sizing:border-box;margin-top:10px">')
+'<div id="cc-adm-err" style="display:none;font-size:12px;color:#f00022;font-weight:700;margin-top:10px"></div>'
+'<button id="cc-adm-go" style="margin-top:16px;width:100%;font:inherit;font-size:13px;font-weight:700;border:0;border-radius:8px;padding:12px;background:#f00022;color:#fff;cursor:pointer">'+(hasPw?'Login':'Create Password')+'</button>'
+'<p style="font-size:10.5px;color:#9aa1af;margin:14px 0 0;line-height:1.5">Note: this protects the admin pages on this device/browser only. The password is stored locally, not on a server.</p></div>';
document.documentElement.appendChild(overlay);
function fail(m){var e=overlay.querySelector('#cc-adm-err');e.textContent=m;e.style.display='block';}
overlay.querySelector('#cc-adm-go').addEventListener('click',function(){
var pw=overlay.querySelector('#cc-adm-pw').value;
if(hasPw){
sha(pw).then(function(h){if(h===localStorage.getItem(KEY)){sessionStorage.setItem('cc_admin_ok','1');overlay.remove();}else fail('Wrong password.');});
}else{
var pw2=overlay.querySelector('#cc-adm-pw2').value;
if(pw.length<6)return fail('Password must be at least 6 characters.');
if(pw!==pw2)return fail('Passwords do not match.');
sha(pw).then(function(h){localStorage.setItem(KEY,h);sessionStorage.setItem('cc_admin_ok','1');overlay.remove();});
}
});
overlay.querySelector('#cc-adm-pw').addEventListener('keydown',function(e){if(e.key==='Enter')overlay.querySelector('#cc-adm-go').click();});
})();
