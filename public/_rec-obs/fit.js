function fitBest(el, wide=true){
 const numeric=/^\s*[0-9,.]+\s*(?:F|층|점|%|초|분|시간)?\s*$/i.test(el.textContent);
 const height=wide?100:78;
 el.style.maxHeight=height+'px';
 for(let size=numeric?40:26;size>=15;size--){
   el.style.fontSize=size+'px';
   if(el.scrollHeight<=height+1 && el.scrollWidth<=el.clientWidth+1)break;
 }
 el.title=el.textContent;
}
