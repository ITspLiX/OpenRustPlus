import { THEMES as themes, themeColorScheme } from './theme-catalog.js';
const select=document.querySelector('#toolTheme');
if(select){
 for(const [value,label] of themes){const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);}
 const apply=value=>{if(!themes.some(([key])=>key===value))value='system';document.documentElement.dataset.theme=value;document.documentElement.style.colorScheme=themeColorScheme(value);select.value=value;};
 apply(document.documentElement.dataset.theme||'system');
 select.addEventListener('change',()=>{apply(select.value);try{localStorage.setItem('orp.theme',select.value);}catch{}});
 window.addEventListener('storage',event=>{if(event.key==='orp.theme')apply(event.newValue||'system');});
}
