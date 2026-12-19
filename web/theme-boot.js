try{var p=localStorage.getItem('phccl-theme')||'auto',d=p==='auto'?matchMedia('(prefers-color-scheme: dark)').matches:p==='dark';document.documentElement.dataset.theme=d?'dark':'light'}catch(e){document.documentElement.dataset.theme='dark'}
try{var a=localStorage.getItem('phccl-accent');if(a&&/^[a-z]+$/.test(a)&&a!=='gold')document.documentElement.dataset.accent=a}catch(e){}
