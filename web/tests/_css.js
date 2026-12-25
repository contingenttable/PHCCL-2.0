/* The stylesheets as one string, for tests that check a rule exists without caring which file holds it. */
import {readFileSync,readdirSync} from 'node:fs';
const root=new URL('../',import.meta.url);
export const read=f=>readFileSync(new URL(f,root),'utf8');
export const styleFiles=()=>readdirSync(new URL('styles/',root)).filter(f=>f.endsWith('.css')).map(f=>'styles/'+f);
export const linked=()=>[...read('index.html').matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map(m=>m[1]);
export const allCss=()=>linked().map(read).join('\n');
/** Compact form: "a: b" and "a:b" compare equal. */
export const flatCss=()=>allCss().replace(/\/\*[^]*?\*\//g,'').replace(/\s*([{};,>])\s*/g,'$1').replace(/:\s+/g,':');
