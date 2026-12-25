/* The drawings inside the LED moments: how the wicket fell, wide, no ball and free hit. Flat SVG, no network and no state.
   Units: a wicket picture is 400 × 400 with the ground at y=370; styles/led-wicket.css moves the parts. The markup is the finished picture. */
const seam='<path class="s" d="M22 18Q62 100 22 182"/><path class="t" d="M22 18Q62 100 22 182"/><path class="s" d="M178 18Q138 100 178 182"/><path class="t" d="M178 18Q138 100 178 182"/>';
export const ball=c=>`<svg class="lm-ball ${c}" viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100"/>${seam}</svg>`;
/* a ball inside a drawing: the outer groups travel (x and y apart, so it can fly in an arc), the inner one spins */
const ballAt=(x,y,r=26)=>`<g class="a-bx"><g class="a-by"><g class="lm-ball a-bs" ><g transform="translate(${x-r} ${y-r}) scale(${r/100})"><circle cx="100" cy="100" r="100"/>${seam}</g></g></g></g>`;
/* pieces that fly out from a hit; gone when the picture is at rest */
const chips=(x,y,n=12)=>`<g transform="translate(${x} ${y})">${Array.from({length:n},(_,i)=>`<path class="a-sp" style="--r:${Math.round(i*360/n+(i*47)%19)}deg;--d:${110+(i*61)%120}px" d="M0-4h${18+(i*13)%16}v8h-${18+(i*13)%16}z"/>`).join('')}</g>`;
export const burst=(c,n=18)=>`<svg class="lm-burst ${c}" viewBox="-200 -200 400 400" aria-hidden="true"><circle class="a-ring" r="60"/>${chips(0,0,n)}</svg>`;
const stump=(x,i)=>`<g class="a-st a-s${i}"><rect x="${x-13}" y="100" width="26" height="270" rx="11"/><rect class="a-sh" x="${x+5}" y="104" width="8" height="266" rx="4"/><rect class="a-lit" x="${x-13}" y="100" width="26" height="270" rx="11"/></g>`;
const bail=(x,i)=>`<g class="a-bail a-b${i}"><rect x="${x}" y="88" width="56" height="12" rx="6"/><rect class="a-lit" x="${x}" y="88" width="56" height="12" rx="6"/></g>`;
const stumps=x=>[x-50,x,x+50].map((c,i)=>stump(c,i+1)).join('')+bail(x-54,1)+bail(x-2,2);
const ground='<path class="a-gr" d="M-3000 370H3000"/>';
const crease=x=>`<path class="a-cr" d="M${x} 374h18l-22 36h-18z"/>`;
const bat='<path class="a-hd" d="M-112 7H4"/><path class="a-bl" d="M0-2Q8-12 26-12H196Q214-12 214 7T196 26H26Q8 26 0 16Z"/><path class="a-rd" d="M26 18H198"/>';
export const boot='<path class="a-bt" d="M4 0H52Q54 34 70 42Q112 50 122 70V84H0Q-4 40 4 0Z"/><path class="a-so" d="M-2 84H124V94H112L108 100H96L92 94H30L26 100H8L4 94H-2Z"/><path class="a-la" d="M50 14 34 20M54 28 38 34M62 40 46 48"/>';
/* one open hand; the other is its mirror image */
const fingers=[[182,272,186,196],[160,272,152,178],[138,276,122,182],[118,288,92,206]];
const hand=`<path class="a-ar" d="M158 340 138 620"/><path class="a-cu" d="M157 356 153 392"/><path class="a-pa" d="M198 346Q132 352 112 300L106 272Q150 256 198 262Z"/>${fingers.map(([a,b,c,d])=>`<path class="a-fo" d="M${a} ${b}L${c} ${d}"/><path class="a-fi" d="M${a} ${b}L${c} ${d}"/>`).join('')}`;
const thumb='<path class="a-fo" d="M118 312 170 258"/><path class="a-fi" d="M118 312 170 258"/>';
const mir=(c,x)=>`<g class="${c} l">${x}</g><g transform="matrix(-1 0 0 1 400 0)"><g class="${c}">${x}</g></g>`;
const glove=y=>`<path class="a-fo" d="M372 ${y}H306"/><path class="a-fi" d="M372 ${y}H306"/>`;

const WICKET={
 bowled:()=>ground+chips(200,150)+stumps(200)+ballAt(172,216),
 run_out:()=>ground+crease(100)+chips(230,140)+stumps(280)+`<g class="a-bat"><g transform="translate(-140 336) rotate(4)">${bat}</g></g><path class="a-gap" d="M78 292V322M108 292V322M78 307H108"/>`+ballAt(204,132,22),
 stumped:()=>ground+crease(96)+`<g class="a-foot"><g transform="translate(-70 262) rotate(-9)">${boot}</g></g>`+chips(240,96)+stumps(220)
  +`<g class="a-kg"><path class="a-ar" d="M430 122 900 60"/><path class="a-cu" d="M428 122 466 117"/><rect class="a-pa" x="350" y="70" width="84" height="104" rx="26"/>${[86,110,134,158].map(glove).join('')}${ballAt(322,112,24)}<path class="a-fo" d="M384 84Q352 52 322 82"/><path class="a-fi" d="M384 84Q352 52 322 82"/></g>`,
 hit_wicket:()=>ground+chips(214,150)+stumps(270)+`<g class="a-swing"><g transform="translate(62 124) rotate(12) scale(.72)">${bat}</g></g>`,
 lbw:()=>ground+stumps(200)+`<path class="a-trail" d="M70 640 190 640 220 190 206 190Z"/><g class="a-pad"><path class="a-pd" d="M122 96Q196 30 272 96L262 338Q196 366 134 338Z"/><path class="a-rb" d="M160 190V346M196 196V352M232 190V346"/><path class="a-kr" d="M124 116Q196 78 270 116M126 146Q196 108 268 146M128 176Q196 138 266 176"/><path class="a-bt" d="M134 344Q196 372 262 344L282 384Q196 404 114 384Z"/></g>${chips(204,262,10)}${ballAt(212,196,22)}`,
 caught:()=>mir('a-hn',hand)+chips(200,218,14)+ballAt(200,216,40)+mir('a-th',thumb),
 other:()=>ground+chips(200,96,8)+stumps(200),
};
export const wicketArt=k=>`<svg class="lm-art" viewBox="0 0 400 400" aria-hidden="true">${(WICKET[k]||WICKET.other)()}</svg>`;

/* the strip for an extra: 320 × 180, ground at y=160 */
const post=x=>`<rect class="a-st" x="${x}" y="52" width="11" height="108" rx="5"/>`;
export const wideArt=()=>`<svg class="lm-xart" viewBox="0 0 320 180" aria-hidden="true"><path class="a-gr" d="M-20 160H340"/>${[60,80,100].map(post).join('')}<path class="a-ln" d="M190 30V160"/>${ballAt(256,92,20)}</svg>`;
export const noBallArt=()=>`<svg class="lm-xart" viewBox="0 0 320 180" aria-hidden="true"><path class="a-over" d="M150 150H262V160H150Z"/><path class="a-gr" d="M-20 160H340"/><path class="a-cr" d="M150 160h14l-14 24h-14z"/><g class="a-step"><g transform="translate(172 60)">${boot}</g></g></svg>`;
export const freeHitArt=()=>`<svg class="lm-xart" viewBox="0 0 320 180" aria-hidden="true"><g class="a-swing"><g transform="translate(60 176) rotate(-52)">${bat}</g></g>${ballAt(262,34,24)}</svg>`;
