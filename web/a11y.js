/* Accessibility helpers that run after every render. */

/* Heading levels may only go down one step at a time (h1 -> h2 -> h3). Cards were written with fixed levels (an h3 straight under the h1), which
   makes screen-reader heading navigation jump. The visual style stays tied to the tag; only the announced level (aria-level) is corrected. */
export function fixHeadings(root=document){
  let prev=0;
  for(const h of root.querySelectorAll('h1,h2,h3,h4,h5,h6')){
    if(h.offsetParent===null&&getComputedStyle(h).position!=='fixed')continue;      // hidden headings are ignored by assistive tech
    const natural=+h.tagName[1],want=prev?Math.min(natural,prev+1):natural;
    if(want!==natural)h.setAttribute('aria-level',String(want));else if(h.hasAttribute('aria-level'))h.removeAttribute('aria-level');
    prev=want;
  }
}
