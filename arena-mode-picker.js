// Move only existing entry points; keep their IDs and event listeners intact.
(()=>{
 const actions=document.getElementById('arenaActions'),header=document.querySelector('#menu .arena-header');
 const campaign=document.getElementById('start'),online=document.getElementById('onlineMenuBtn');
 if(!actions||!header||!campaign||!online)return;
 const section=document.createElement('nav');section.className='arena-mode-picker';section.setAttribute('aria-label','Spielmodus auswählen');
 function card(button,title,detail,symbol,theme){
  button.classList.add('arena-mode-card',theme);button.type='button';
  const icon=document.createElement('span');icon.className='mode-icon';icon.setAttribute('aria-hidden','true');icon.textContent=symbol;
  const text=document.createElement('span');text.className='mode-copy';const b=document.createElement('strong');b.textContent=title;const caption=document.createElement('small');caption.textContent=detail;text.append(b,caption);button.replaceChildren(icon,text);section.append(button);
 }
 card(campaign,'KARRIERE','Boss-Kampagne','✦','campaign-mode');card(online,'ONLINE ARENA','1v1 & Koop','◎','online-mode');
 const free=document.createElement('button');free.id='freeArenaBtn';card(free,'PULSE ARENA','Freie 3D-Welt · CPU','ϟ','pulse-mode');
 free.onclick=()=>{const selected=document.querySelector('.pick.selected')?.dataset.pick||'backu';location.href='free-arena.html?hero='+encodeURIComponent(selected);};
 header.insertAdjacentElement('afterend',section);
})();
